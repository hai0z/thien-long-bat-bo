import Peer, { type DataConnection } from 'peerjs';
import { AudioFX } from '../audio/AudioFX';
import { ARENAS } from '../data/arenas';
import { CHAMPIONS } from '../data/champions';
import type {
  ArenaId,
  ChampionId,
  PlayableHeroId,
  PvpLobbySnapshot,
  PvpTab,
  SaveData,
  Unit,
  Vec2,
  VisualEffect,
  WorldState,
} from '../types/game';
import { type CombatCallbacks, performBasicAttack } from './combat';
import { angleTo, clamp, dist2D, lerp } from './math';
import { type SkillContext, castFlash, castHeal, castSkill } from './skills';
import { findEnemyAt, updateEffectsAndParticles } from './simulation';
import { addScreenJuice, clearArenaEntities, createUnit, initAmbientWeather, spawnEffect, spawnFloater } from './world';

export interface PvpMatchConfig {
  arena: ArenaId;
  bestOf: number;
  p1Name: string;
  p2Name: string;
  p1Hero: PlayableHeroId;
  p2Hero: PlayableHeroId;
}

export interface PvpHooks {
  world: WorldState;
  save: SaveData;
  skillCtx: SkillContext;
  combatCb: CombatCallbacks;
  getViewSize: () => { w: number; h: number };
  screenToWorld: (sx: number, sy: number) => Vec2;
  onUiChange: () => void;
  onStartHud: () => void;
  onFinishPvp: (p1Won: boolean) => void;
  onReturnDemoAndOpenPvp: (tab: PvpTab) => void;
}

export function genRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'TL-';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function normalizeRoomCode(raw: string): string {
  const s = String(raw || '').trim();
  const m = s.match(/room=([A-Za-z0-9-]+)/i);
  const picked = m ? m[1] : s;
  return picked.toUpperCase().replace(/^TL-?/, '').replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

function pvpPeerIdFromCode(code4: string): string {
  return 'tlbb-v4-room-' + code4.toLowerCase();
}

export class PvpManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private snapTimer = 0;
  private inTimer = 0;
  private pingTimer = 0;

  public lobby: PvpLobbySnapshot = {
    tab: 'host',
    status: 'Bấm “Mở Phòng Online” để lấy Mã Phòng & Link Mời gửi cho bạn!',
    statusKind: 'info',
    roomCode: '',
    joinInput: '',
    connected: false,
    guestReady: false,
    pingMs: 0,
    myName: 'Đại Hiệp ' + Math.floor(10 + Math.random() * 89),
    peerName: 'Đang chờ đối thủ...',
    myHero: 'tieu_phong',
    peerHero: 'cuu_ma_tri',
    localP1Hero: 'tieu_phong',
    localP2Hero: 'cuu_ma_tri',
    arena: 'shaolin',
    bestOf: 3,
  };

  constructor(private hooks: PvpHooks) {}

  get connected(): boolean {
    return this.lobby.connected;
  }

  send(msg: Record<string, unknown>) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // ignore transient disconnect send errors
      }
    }
  }

  destroyPeer(resetStatus = true) {
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.lobby.connected = false;
    this.lobby.guestReady = false;
    this.lobby.roomCode = '';
    this.lobby.pingMs = 0;
    this.hooks.world.pvp.ping = 0;
    if (resetStatus) {
      this.lobby.statusKind = 'info';
      this.lobby.status =
        this.lobby.tab === 'join'
          ? 'Nhập Mã Phòng TL-XXXX từ bạn bè rồi bấm Kết Nối!'
          : 'Bấm “Mở Phòng Online” để lấy Mã Phòng & Link Mời gửi cho bạn!';
    }
    this.hooks.onUiChange();
  }

  setTab(tab: PvpTab) {
    this.lobby.tab = tab;
    if (!this.lobby.connected && !this.lobby.roomCode) {
      this.lobby.statusKind = 'info';
      this.lobby.status =
        tab === 'join'
          ? 'Nhập Mã Phòng TL-XXXX từ bạn bè rồi bấm Kết Nối!'
          : 'Bấm “Mở Phòng Online” để lấy Mã Phòng & Link Mời gửi cho bạn!';
    }
    this.hooks.onUiChange();
  }

  setMyName(name: string) {
    this.lobby.myName = name.slice(0, 16);
    if (this.lobby.tab === 'host') this.syncLobbyToGuest();
    else this.syncJoinInfoToHost();
    this.hooks.onUiChange();
  }

  setJoinInput(val: string) {
    this.lobby.joinInput = val.slice(0, 48);
    this.hooks.onUiChange();
  }

  setMyHero(hero: PlayableHeroId) {
    this.lobby.myHero = hero;
    if (this.lobby.tab === 'host') this.syncLobbyToGuest();
    else this.syncJoinInfoToHost();
    this.hooks.onUiChange();
  }

  setLocalHero(slot: 1 | 2, hero: PlayableHeroId) {
    if (slot === 1) this.lobby.localP1Hero = hero;
    else this.lobby.localP2Hero = hero;
    this.hooks.onUiChange();
  }

  setArena(arena: ArenaId) {
    this.lobby.arena = arena;
    this.syncLobbyToGuest();
    this.hooks.onUiChange();
  }

  setBestOf(bestOf: number) {
    this.lobby.bestOf = bestOf;
    this.syncLobbyToGuest();
    this.hooks.onUiChange();
  }

  toggleGuestReady() {
    this.lobby.guestReady = !this.lobby.guestReady;
    this.syncJoinInfoToHost();
    this.hooks.onUiChange();
  }

  syncLobbyToGuest() {
    if (this.hooks.world.pvp.role !== 'host' || !this.lobby.connected) return;
    this.send({
      type: 'lobby',
      p1Name: this.lobby.myName || 'Chủ Phòng',
      p1Hero: this.lobby.myHero,
      arena: this.lobby.arena,
      bestOf: this.lobby.bestOf,
      ping: this.hooks.world.pvp.ping,
    });
  }

  syncJoinInfoToHost() {
    if (this.hooks.world.pvp.role !== 'guest' || !this.lobby.connected) return;
    this.send({
      type: 'join_info',
      p2Name: this.lobby.myName || 'Khách Thách Đấu',
      p2Hero: this.lobby.myHero,
      ready: this.lobby.guestReady,
    });
  }

  private setupDataHandlers(conn: DataConnection, isHost: boolean) {
    const { world, save, skillCtx, combatCb } = this.hooks;
    this.conn = conn;
    world.pvp.role = isHost ? 'host' : 'guest';

    conn.on('open', () => {
      this.lobby.connected = true;
      this.lobby.statusKind = 'ok';
      AudioFX.play('heal');
      if (isHost) {
        this.lobby.status = 'Đối thủ đã vào phòng! Chọn tướng và bấm BẮT ĐẦU SO TRÌNH!';
        this.syncLobbyToGuest();
      } else {
        this.lobby.status = 'Đã vào phòng thành công! Chọn tướng & bấm Sẵn Sàng chờ Chủ Phòng khai chiến!';
        this.syncJoinInfoToHost();
      }
      this.hooks.onUiChange();
    });

    conn.on('data', (raw: unknown) => {
      if (!raw || typeof raw !== 'object') return;
      const msg = raw as Record<string, unknown>;

      if (msg.type === 'ping') {
        this.send({ type: 'pong', ts: msg.ts });
        return;
      }
      if (msg.type === 'pong') {
        const rtt = Math.max(1, Date.now() - (Number(msg.ts) || Date.now()));
        world.pvp.ping = Math.round(rtt);
        this.lobby.pingMs = world.pvp.ping;
        if (!isHost) this.send({ type: 'ping_report', ping: world.pvp.ping });
        this.hooks.onUiChange();
        return;
      }
      if (msg.type === 'ping_report' && isHost) {
        world.pvp.ping = Number(msg.ping) || 0;
        this.lobby.pingMs = world.pvp.ping;
        this.hooks.onUiChange();
        return;
      }

      if (msg.type === 'lobby' && !isHost) {
        this.lobby.peerName = String(msg.p1Name || 'Chủ Phòng');
        const h = String(msg.p1Hero || 'tieu_phong') as PlayableHeroId;
        this.lobby.peerHero = CHAMPIONS[h]?.playable ? h : 'tieu_phong';
        const a = String(msg.arena || 'shaolin') as ArenaId;
        this.lobby.arena = ARENAS[a] ? a : 'shaolin';
        this.lobby.bestOf = Number(msg.bestOf) || 3;
        this.hooks.onUiChange();
        return;
      }
      if (msg.type === 'join_info' && isHost) {
        this.lobby.peerName = String(msg.p2Name || 'Khách Thách Đấu');
        const h = String(msg.p2Hero || 'cuu_ma_tri') as PlayableHeroId;
        this.lobby.peerHero = CHAMPIONS[h]?.playable ? h : 'cuu_ma_tri';
        this.lobby.guestReady = !!msg.ready;
        this.lobby.status = this.lobby.guestReady
          ? `✓ ${this.lobby.peerName} ĐÃ SẴN SÀNG! Bấm BẮT ĐẦU SO TRÌNH ngay!`
          : `✓ ${this.lobby.peerName} đã vào phòng (đang chọn tướng)...`;
        this.hooks.onUiChange();
        return;
      }
      if (msg.type === 'start_match' && !isHost) {
        this.startMatch('online', false, {
          arena: (ARENAS[msg.arena as ArenaId] ? msg.arena : 'shaolin') as ArenaId,
          bestOf: Number(msg.bestOf) || 3,
          p1Name: String(msg.p1Name || 'Kỳ Sĩ 1'),
          p2Name: String(msg.p2Name || 'Kỳ Sĩ 2'),
          p1Hero: (CHAMPIONS[msg.p1Hero as PlayableHeroId]?.playable ? msg.p1Hero : 'tieu_phong') as PlayableHeroId,
          p2Hero: (CHAMPIONS[msg.p2Hero as PlayableHeroId]?.playable ? msg.p2Hero : 'cuu_ma_tri') as PlayableHeroId,
        });
        return;
      }
      if (msg.type === 'rematch_req' && isHost) {
        if (world.mode === 'result') {
          this.startMatch('online', true, {
            arena: this.lobby.arena,
            bestOf: this.lobby.bestOf,
            p1Name: this.lobby.myName || 'Chủ Phòng',
            p2Name: this.lobby.peerName,
            p1Hero: this.lobby.myHero,
            p2Hero: this.lobby.peerHero,
          });
        }
        return;
      }

      // Host-Side Gameplay Input from Guest
      if (isHost && world.pvp.active && world.mode === 'play') {
        const p2 = world.pvp.p2Unit;
        const p1 = world.pvp.p1Unit;
        if (!p2 || p2.dead) return;
        if (msg.type === 'in') {
          world.pvp.guestInput.kx = clamp(Number(msg.kx) || 0, -1, 1);
          world.pvp.guestInput.ky = clamp(Number(msg.ky) || 0, -1, 1);
          if (typeof msg.mx === 'number') world.pvp.guestInput.mx = msg.mx;
          if (typeof msg.my === 'number') world.pvp.guestInput.my = msg.my;
          world.pvp.guestInput.rightDown = !!msg.rd;
          if (msg.rd) {
            world.pvp.guestInput.attackTarget = false;
            world.pvp.guestInput.moveTarget = {
              x: clamp(Number(msg.mx) || p2.x, 95, world.arena.w - 95),
              y: clamp(Number(msg.my) || p2.y, 95, world.arena.h - 95),
            };
          }
        } else if (msg.type === 'click') {
          const wx = clamp(Number(msg.wx) || p2.x, 95, world.arena.w - 95);
          const wy = clamp(Number(msg.wy) || p2.y, 95, world.arena.h - 95);
          const hitP1 = !!p1 && !p1.dead && dist2D(wx, wy, p1.x, p1.y) <= p1.radius + 54;
          if (msg.btn === 2) {
            if (hitP1) {
              world.pvp.guestInput.attackTarget = true;
              world.pvp.guestInput.moveTarget = null;
            } else {
              world.pvp.guestInput.attackTarget = false;
              world.pvp.guestInput.moveTarget = { x: wx, y: wy };
            }
          } else if (msg.btn === 0) {
            if (hitP1 && p1) {
              world.pvp.guestInput.attackTarget = true;
              world.pvp.guestInput.moveTarget = null;
              if (dist2D(p2.x, p2.y, p1.x, p1.y) <= p2.range + p1.radius + 20 && p2.aaTimer <= 0) {
                performBasicAttack(world, save, combatCb, p2, p1);
              }
            } else {
              world.pvp.guestInput.attackTarget = false;
              world.pvp.guestInput.moveTarget = { x: wx, y: wy };
            }
          }
        } else if (msg.type === 'act' && p1) {
          const aim = { x: Number(msg.wx) || p1.x, y: Number(msg.wy) || p1.y };
          if (msg.action === 'skill') castSkill(skillCtx, p2, Number(msg.idx) || 0, false, aim);
          else if (msg.action === 'flash') castFlash(skillCtx, p2, aim);
          else if (msg.action === 'heal') castHeal(skillCtx, p2);
        }
        return;
      }

      // Guest-Side Snapshot & Round Events from Host
      if (!isHost && world.pvp.active) {
        if (msg.type === 'snap') this.applySnapshotOnGuest(msg);
        else if (msg.type === 'round_ko') {
          world.pvp.p1Score = Number(msg.s1) || 0;
          world.pvp.p2Score = Number(msg.s2) || 0;
          AudioFX.play('kill');
          AudioFX.play('pvp_gong');
          combatCb.onAnnounce(
            'K.O. — HẾT HIỆP!',
            `${String(msg.winnerName || '').toUpperCase()} THẮNG HIỆP ${msg.round}!`,
            `Tỷ số hiện tại: ${msg.s1} - ${msg.s2}`,
            2.1
          );
          this.hooks.onUiChange();
        } else if (msg.type === 'next_round') {
          world.pvp.round = Number(msg.round) || world.pvp.round + 1;
          world.pvp.p1Score = Number(msg.s1) || 0;
          world.pvp.p2Score = Number(msg.s2) || 0;
          this.spawnRound();
        } else if (msg.type === 'match_end') {
          world.pvp.p1Score = Number(msg.s1) || 0;
          world.pvp.p2Score = Number(msg.s2) || 0;
          this.hooks.onFinishPvp(!!msg.p1Won);
        }
      }
    });

    conn.on('close', () => {
      this.lobby.connected = false;
      this.lobby.guestReady = false;
      this.conn = null;
      this.lobby.statusKind = 'err';
      this.lobby.status = 'Đối thủ đã ngắt kết nối khỏi phòng!';
      if (world.pvp.active && world.mode === 'play') {
        combatCb.onAnnounce('MẤT KẾT NỐI', 'ĐỐI THỦ ĐÃ RỜI PHÒNG!', 'Đang trở về Phòng Chờ PvP...', 2.2);
        window.setTimeout(() => {
          if (world.pvp.active && !this.lobby.connected) {
            world.pvp.active = false;
            this.hooks.onReturnDemoAndOpenPvp(isHost ? 'host' : 'join');
          }
        }, 1800);
      } else {
        this.hooks.onUiChange();
      }
    });

    conn.on('error', (err) => {
      this.lobby.statusKind = 'err';
      this.lobby.status = 'Lỗi kết nối P2P: ' + (err?.message || 'Không thể kết nối');
      this.hooks.onUiChange();
    });
  }

  hostCreateOnlineRoom(retryCount = 0) {
    this.destroyPeer(false);
    this.lobby.statusKind = 'wait';
    this.lobby.status = 'Đang khởi tạo phòng Online WebRTC...';
    this.hooks.onUiChange();

    try {
      const codeFull = genRoomCode();
      const code4 = normalizeRoomCode(codeFull);
      const peer = new Peer(pvpPeerIdFromCode(code4), {
        debug: 1,
        config: {
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
        },
      });
      this.peer = peer;
      this.hooks.world.pvp.role = 'host';

      peer.on('open', () => {
        this.lobby.roomCode = codeFull;
        this.lobby.statusKind = 'wait';
        this.lobby.status = `Phòng ${codeFull} đã sẵn sàng! Gửi Mã Phòng hoặc Link Mời cho bạn để vào solo!`;
        AudioFX.play('bell');
        this.hooks.onUiChange();
      });

      peer.on('connection', (conn) => {
        if (this.conn && this.conn.open) {
          conn.on('open', () => conn.close());
          return;
        }
        this.setupDataHandlers(conn, true);
      });

      peer.on('error', (err: { type?: string }) => {
        if (err?.type === 'unavailable-id' && retryCount < 3) {
          this.hostCreateOnlineRoom(retryCount + 1);
          return;
        }
        this.lobby.statusKind = 'err';
        this.lobby.status =
          'Không mở được phòng Online (' + (err?.type || 'mạng bị chặn') + '). Thử lại hoặc chơi 2 Người Chung Máy!';
        this.hooks.onUiChange();
      });
    } catch (err) {
      this.lobby.statusKind = 'err';
      this.lobby.status = err instanceof Error ? err.message : 'Lỗi khởi tạo WebRTC';
      this.hooks.onUiChange();
    }
  }

  guestJoinOnlineRoom(rawCode: string) {
    const code4 = normalizeRoomCode(rawCode);
    if (code4.length < 4) {
      this.lobby.statusKind = 'err';
      this.lobby.status = 'Vui lòng nhập đủ 4 ký tự Mã Phòng (ví dụ: TL-7K4M)!';
      this.hooks.onUiChange();
      return;
    }
    this.destroyPeer(false);
    this.lobby.roomCode = 'TL-' + code4;
    this.lobby.statusKind = 'wait';
    this.lobby.status = `Đang tìm & kết nối tới phòng ${this.lobby.roomCode}...`;
    this.hooks.onUiChange();

    try {
      const peer = new Peer({
        debug: 1,
        config: {
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
        },
      });
      this.peer = peer;
      this.hooks.world.pvp.role = 'guest';

      peer.on('open', () => {
        const conn = peer.connect(pvpPeerIdFromCode(code4), { reliable: true });
        this.setupDataHandlers(conn, false);
        window.setTimeout(() => {
          if (!this.lobby.connected && this.peer === peer) {
            this.lobby.statusKind = 'err';
            this.lobby.status = `Không tìm thấy phòng ${this.lobby.roomCode} (hoặc Chủ Phòng đã đóng). Hãy kiểm tra lại mã!`;
            this.hooks.onUiChange();
          }
        }, 9000);
      });

      peer.on('error', (err: { type?: string }) => {
        this.lobby.statusKind = 'err';
        this.lobby.status =
          err?.type === 'peer-unavailable'
            ? `Phòng ${this.lobby.roomCode} không tồn tại hoặc đã đóng!`
            : 'Lỗi kết nối Online (' + (err?.type || 'mạng') + ').';
        this.hooks.onUiChange();
      });
    } catch (err) {
      this.lobby.statusKind = 'err';
      this.lobby.status = err instanceof Error ? err.message : 'Lỗi kết nối Online';
      this.hooks.onUiChange();
    }
  }

  startMatch(mode: 'online' | 'local' | 'ai', isHost: boolean, cfg: PvpMatchConfig) {
    const { world } = this.hooks;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    world.pvp.active = true;
    world.pvp.mode = mode;
    world.pvp.role = isHost ? 'host' : 'guest';
    world.pvp.p1Name = cfg.p1Name || 'Kỳ Sĩ 1';
    world.pvp.p2Name = cfg.p2Name || (mode === 'ai' ? 'AI Cao Thủ' : 'Kỳ Sĩ 2');
    world.pvp.p1Hero = CHAMPIONS[cfg.p1Hero]?.playable ? cfg.p1Hero : 'tieu_phong';
    world.pvp.p2Hero = CHAMPIONS[cfg.p2Hero]?.playable ? cfg.p2Hero : 'cuu_ma_tri';
    world.pvp.bestOf = cfg.bestOf || 3;
    world.pvp.round = 1;
    world.pvp.p1Score = 0;
    world.pvp.p2Score = 0;
    world.pvp.roundOverTimer = 0;
    world.pvp.guestInput = { kx: 0, ky: 0, mx: 1100, my: 560, rightDown: false, moveTarget: null, attackTarget: false };

    world.matchType = mode === 'online' ? 'pvp_online' : 'pvp_local';
    world.chapter = null;
    world.arena = ARENAS[cfg.arena] || ARENAS.shaolin;
    world.inputBuffer = null;

    if (mode === 'online' && isHost) {
      this.send({
        type: 'start_match',
        arena: world.arena.id,
        bestOf: world.pvp.bestOf,
        p1Name: world.pvp.p1Name,
        p2Name: world.pvp.p2Name,
        p1Hero: world.pvp.p1Hero,
        p2Hero: world.pvp.p2Hero,
      });
    }

    this.hooks.onStartHud();
    this.spawnRound();
  }

  spawnRound() {
    const { world, save, combatCb } = this.hooks;
    const vs = this.hooks.getViewSize();
    clearArenaEntities(world);
    initAmbientWeather(world, vs.w, vs.h);
    const cx = world.arena.w * 0.5;
    const cy = world.arena.h * 0.5;
    const isGuest = world.pvp.mode === 'online' && world.pvp.role === 'guest';

    const p1 = createUnit(world, save, world.pvp.p1Hero, isGuest ? 'enemy' : 'player', cx - 250, cy, {
      isPvp: true,
      name: world.pvp.p1Name,
      uid: 'pvp_p1',
    });
    const p2 = createUnit(world, save, world.pvp.p2Hero, isGuest ? 'player' : 'enemy', cx + 250, cy, {
      isPvp: true,
      name: world.pvp.p2Name,
      uid: 'pvp_p2',
    });
    p1.facing = 0;
    p2.facing = Math.PI;
    p1.cds[3] = 6.0;
    p2.cds[3] = 6.0;

    world.pvp.p1Unit = p1;
    world.pvp.p2Unit = p2;
    world.pvp.guestInput = { kx: 0, ky: 0, mx: p2.x, my: p2.y, rightDown: false, moveTarget: null, attackTarget: false };

    if (isGuest) {
      world.party = [p2];
      world.partyIdx = 0;
      world.player = p2;
      world.enemies = [p1];
    } else {
      world.party = [p1];
      world.partyIdx = 0;
      world.player = p1;
      world.enemies = [p2];
    }
    world.boss = null;
    world.mode = 'play';
    world.cam.x = world.player.x;
    world.cam.y = world.player.y;
    world.cam.targetZoom = 1.0;

    AudioFX.play('pvp_gong');
    combatCb.onAnnounce(
      `SOLO 1V1 • HIỆP ${world.pvp.round} / BO${world.pvp.bestOf}`,
      `${world.pvp.p1Name.toUpperCase()} VS ${world.pvp.p2Name.toUpperCase()}`,
      world.pvp.mode === 'local'
        ? 'P1: Chuột + QWER / D / F  •  P2: Mũi Tên + JKLU / I / P (Tự Đánh Bật sẵn)'
        : world.pvp.mode === 'ai'
          ? 'Solo 1v1 Đấu Máy Cao Thủ (Cân bằng 10 tướng v6.2 PRO) — Tập combo thực chiến!'
          : 'So trình thực chiến — canh [Tốc Biến] Hoàn Hảo & [Hồi Máu]!',
      2.1
    );
    this.hooks.onUiChange();
  }

  handleRoundKO(deadUnit: Unit) {
    const { world, combatCb } = this.hooks;
    if (!world.pvp.active || world.pvp.roundOverTimer > 0) return;
    world.pvp.roundOverTimer = 2.4;
    const p1WonRound = deadUnit === world.pvp.p2Unit;
    if (p1WonRound) world.pvp.p1Score++;
    else world.pvp.p2Score++;

    const winnerName = p1WonRound ? world.pvp.p1Name : world.pvp.p2Name;
    AudioFX.play('kill');
    AudioFX.play('pvp_gong');
    addScreenJuice(world, 0.65, 0.09, '#ffe89c', 0.35);

    if (world.pvp.mode === 'online' && world.pvp.role === 'host') {
      this.send({ type: 'round_ko', round: world.pvp.round, s1: world.pvp.p1Score, s2: world.pvp.p2Score, winnerName });
    }

    combatCb.onAnnounce(
      'K.O. — HẾT HIỆP!',
      `${winnerName.toUpperCase()} THẮNG HIỆP ${world.pvp.round}!`,
      `Tỷ số: ${world.pvp.p1Score} - ${world.pvp.p2Score}`,
      2.1
    );

    const needWins = Math.ceil(world.pvp.bestOf / 2);
    const matchDone = world.pvp.p1Score >= needWins || world.pvp.p2Score >= needWins;

    world.delayedActions.push({
      t: 2.25,
      fn: () => {
        world.pvp.roundOverTimer = 0;
        if (!world.pvp.active) return;
        if (matchDone) {
          const p1WonMatch = world.pvp.p1Score > world.pvp.p2Score;
          if (world.pvp.mode === 'online' && world.pvp.role === 'host') {
            this.send({ type: 'match_end', s1: world.pvp.p1Score, s2: world.pvp.p2Score, p1Won: p1WonMatch });
          }
          this.hooks.onFinishPvp(p1WonMatch);
        } else {
          world.pvp.round++;
          if (world.pvp.mode === 'online' && world.pvp.role === 'host') {
            this.send({ type: 'next_round', round: world.pvp.round, s1: world.pvp.p1Score, s2: world.pvp.p2Score });
          }
          this.spawnRound();
        }
      },
    });
    this.hooks.onUiChange();
  }

  updateOpponentControl(p2: Unit) {
    const { world, save, combatCb, skillCtx } = this.hooks;
    const p1 = world.pvp.p1Unit;

    if (world.pvp.mode === 'ai') {
      if (p2.dead || !p1 || p1.dead || p2.jumpT > 0 || p2.dashT > 0) {
        p2.vx = 0;
        p2.vy = 0;
        p2.moving = false;
        return;
      }
      if (p2.pullT > 0 || p2.stunTimer > 0 || p2.freezeTimer > 0) {
        // Gallery / Du Thản Chi cleanse reaction
        if (p2.cds[1] <= 0 && ['mo_dung_bac', 'tieu_vien_son', 'thien_son_dong_lao', 'ly_thu_thuy'].includes(p2.def.id)) {
          castSkill(skillCtx, p2, 1, false, { x: p1.x, y: p1.y });
        } else if (p2.cds[2] <= 0 && p2.def.id === 'du_than_chi') {
          castSkill(skillCtx, p2, 2, false, { x: p1.x, y: p1.y });
        }
        p2.vx = 0;
        p2.vy = 0;
        p2.moving = false;
        return;
      }
    }

    if (p2.stunTimer > 0 || p2.freezeTimer > 0 || p2.jumpT > 0 || p2.dashT > 0 || p2.pullT > 0) {
      p2.vx = 0;
      p2.vy = 0;
      p2.moving = false;
      return;
    }
    const spd =
      p2.speed *
      (p2.speedBoostTimer > 0 || (p2.berserkTimer && p2.berserkTimer > 0) || (p2.stealthTimer && p2.stealthTimer > 0) ? 1.35 : 1) *
      (p2.dharmaFormTimer && p2.dharmaFormTimer > 0 ? 1.28 : 1) *
      (p2.dragonRageTimer && p2.dragonRageTimer > 0 ? 1.25 : 1) *
      (p2.slowTimer > 0 && !(p2.unstoppableTimer && p2.unstoppableTimer > 0) ? 0.72 : 1);

    if (world.pvp.mode === 'ai' && p1 && !p1.dead) {
      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      const d = Math.hypot(dx, dy) || 1;
      const blind = !!(p1.stealthTimer && p1.stealthTimer > 0 && d > 120);
      const ideal = p2.range * 0.92;
      const walk = blind ? 0 : d > ideal + 16 ? 1 : d < ideal - 28 ? -0.8 : 0;
      const strafe = Math.sin(world.time * 2.3 + p2.seed) * 0.76;
      const scale = spd / d / Math.max(1, Math.hypot(walk, strafe));
      p2.vx = (dx * walk - dy * strafe) * scale;
      p2.vy = (dy * walk + dx * strafe) * scale;
      p2.facing = blind ? p2.facing : Math.atan2(dy, dx);
      p2.moving = Math.hypot(p2.vx, p2.vy) > 5;

      if (!blind && !(p2.stealthTimer && p2.stealthTimer > 0) && p2.aaTimer <= 0 && d <= p2.range + p1.radius + 22) {
        performBasicAttack(world, save, combatCb, p2, p1);
      }

      // Tactical AI decision cadence (~3.5 decisions/sec)
      if (Math.floor(world.time * 60) % 16 === 0) {
        if (p2.hp < p2.maxHp * 0.48 && p2.healCd <= 0) {
          castHeal(skillCtx, p2);
          return;
        }
        if (p1.castSkill === 'R' && p1.castPose > 0.16 && p2.flashCd <= 0) {
          castFlash(skillCtx, p2, { x: p2.x - (dy / d) * 265, y: p2.y + (dx / d) * 265 });
          return;
        }
        if (blind) return;
        if (p2.range > 220 && d < 145 && p2.flashCd <= 0) {
          castFlash(skillCtx, p2, { x: p2.x - (dx / d) * 285, y: p2.y - (dy / d) * 285 });
          return;
        }
        const planByHero: Record<string, number[]> = {
          tieu_phong: [2, 1, 3, 0],
          doan_du: [2, 3, 0, 1],
          hu_truc: [2, 1, 0, 3],
          cuu_ma_tri: [3, 2, 0, 1],
          mo_dung_phuc: [2, 3, 1, 0],
          du_than_chi: [2, 1, 3, 0],
          mo_dung_bac: [1, 2, 0, 3],
          tieu_vien_son: [1, 2, 0, 3],
          thien_son_dong_lao: [2, 0, 1, 3],
          ly_thu_thuy: [1, 0, 2, 3],
        };
        const order = planByHero[p2.def.id] || [3, 2, 0, 1];
        for (const idx of order) {
          if (p2.cds[idx] > 0) continue;
          const sk = p2.def.skills?.[idx];
          if (!sk) continue;
          let reach = sk.range || 300;
          if (sk.aim === 'self') reach = Math.max(reach, 310);
          if (idx === 1 && p2.def.id === 'doan_du') reach = 185;
          if (idx === 1 && p2.def.id === 'mo_dung_bac') reach = 260;
          if (idx === 1 && p2.def.id === 'tieu_vien_son') reach = 350;
          if (d > reach + 18) continue;
          let aim = { x: p1.x, y: p1.y };
          if (p2.def.id === 'doan_du' && idx === 1) {
            aim = { x: p2.x - (dx / d) * 270, y: p2.y - (dy / d) * 270 };
          } else if (p2.def.id === 'mo_dung_bac' && idx === 1) {
            // Blink flanking/behind to spatially swap P1 into the Spatial Rift!
            aim = { x: p1.x + (dx / d) * 75, y: p1.y + (dy / d) * 75 };
          } else if (p2.def.id === 'ly_thu_thuy' && idx === 1) {
            // Strafe sideways/slightly forward so Crystal Prism Wall erects squarely between her and P1!
            aim = { x: p2.x + (dx / d) * 115 - (dy / d) * 145, y: p2.y + (dy / d) * 115 + (dx / d) * 145 };
          }
          if (castSkill(skillCtx, p2, idx, false, aim)) return;
        }
      }
      return;
    }

    if (world.pvp.mode === 'local') {
      let kx = 0;
      let ky = 0;
      if (world.keys['ArrowUp']) ky -= 1;
      if (world.keys['ArrowDown']) ky += 1;
      if (world.keys['ArrowLeft']) kx -= 1;
      if (world.keys['ArrowRight']) kx += 1;
      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky);
        p2.vx = (kx / len) * spd;
        p2.vy = (ky / len) * spd;
        p2.facing = Math.atan2(p2.vy, p2.vx);
        p2.moving = true;
      } else {
        p2.vx = 0;
        p2.vy = 0;
        p2.moving = false;
        if (p1 && !p1.dead && !(p1.stealthTimer && p1.stealthTimer > 0 && dist2D(p2.x, p2.y, p1.x, p1.y) > 120)) {
          p2.facing = angleTo(p2.x, p2.y, p1.x, p1.y);
        }
      }
      if (
        world.autoAttackOn &&
        p1 &&
        !p1.dead &&
        !(p2.stealthTimer && p2.stealthTimer > 0) &&
        !(p1.stealthTimer && p1.stealthTimer > 0 && dist2D(p2.x, p2.y, p1.x, p1.y) > 120) &&
        p2.aaTimer <= 0 &&
        dist2D(p2.x, p2.y, p1.x, p1.y) - p1.radius <= p2.range + 46
      ) {
        performBasicAttack(world, save, combatCb, p2, p1);
      }
      return;
    }

    const gi = world.pvp.guestInput;
    if (gi.kx !== 0 || gi.ky !== 0) {
      const len = Math.hypot(gi.kx, gi.ky);
      p2.vx = (gi.kx / len) * spd;
      p2.vy = (gi.ky / len) * spd;
      p2.facing = Math.atan2(p2.vy, p2.vx);
      p2.moving = true;
      gi.moveTarget = null;
      gi.attackTarget = false;
    } else if (gi.attackTarget && p1 && !p1.dead) {
      const d = dist2D(p2.x, p2.y, p1.x, p1.y);
      if (d <= p2.range + p1.radius) {
        p2.vx = 0;
        p2.vy = 0;
        p2.moving = false;
        if (p2.aaTimer <= 0) performBasicAttack(world, save, combatCb, p2, p1);
      } else {
        const a = angleTo(p2.x, p2.y, p1.x, p1.y);
        p2.vx = Math.cos(a) * spd;
        p2.vy = Math.sin(a) * spd;
        p2.facing = a;
        p2.moving = true;
      }
    } else if (gi.moveTarget) {
      const dx = gi.moveTarget.x - p2.x;
      const dy = gi.moveTarget.y - p2.y;
      const d = Math.hypot(dx, dy);
      if (d > 10) {
        p2.vx = (dx / d) * spd;
        p2.vy = (dy / d) * spd;
        p2.facing = Math.atan2(dy, dx);
        p2.moving = true;
      } else {
        p2.vx = 0;
        p2.vy = 0;
        p2.moving = false;
        gi.moveTarget = null;
      }
    } else {
      p2.vx = 0;
      p2.vy = 0;
      p2.moving = false;
    }

    if (
      p1 &&
      !p1.dead &&
      !(p2.stealthTimer && p2.stealthTimer > 0) &&
      !(p1.stealthTimer && p1.stealthTimer > 0 && dist2D(p2.x, p2.y, p1.x, p1.y) > 120) &&
      p2.aaTimer <= 0 &&
      dist2D(p2.x, p2.y, p1.x, p1.y) - p1.radius <= p2.range + 46
    ) {
      performBasicAttack(world, save, combatCb, p2, p1);
    }
  }

  private packUnit(u: Unit | null) {
    if (!u) return null;
    return {
      x: Math.round(u.x),
      y: Math.round(u.y),
      z: Math.round(u.jumpZ || 0),
      f: +u.facing.toFixed(2),
      m: u.moving ? 1 : 0,
      hp: Math.ceil(u.hp),
      mhp: u.maxHp,
      sh: Math.ceil(u.shield || 0),
      qi: Math.floor(u.qi),
      mqi: u.maxQi,
      cds: u.cds.map((v) => +v.toFixed(2)),
      pcd: +u.parryCd.toFixed(2),
      pt: +u.parryTimer.toFixed(2),
      fcd: +u.flashCd.toFixed(2),
      hcd: +u.healCd.toFixed(2),
      cb: +u.counterBuffTimer.toFixed(2),
      rf: +u.reflectTimer.toFixed(2),
      st: +u.stunTimer.toFixed(2),
      fr: +u.freezeTimer.toFixed(2),
      sl: +u.slowTimer.toFixed(2),
      iv: +u.invulnTimer.toFixed(2),
      hf: +u.hitFlash.toFixed(2),
      aa: +u.attackAnim.toFixed(2),
      cp: +u.castPose.toFixed(2),
      pose: u.castPose > 0 ? u.castSkill : undefined,
      fault: (u.faultUntil??0)>this.hooks.world.time ? 1 : undefined,
      rift: u.spatialRift && u.spatialRift.until > this.hooks.world.time
        ? [Math.round(u.spatialRift.x), Math.round(u.spatialRift.y), +(u.spatialRift.until - this.hooks.world.time).toFixed(2)] : undefined,
      grove: u.orchard && u.orchard.until > this.hooks.world.time
        ? [u.orchard.x, u.orchard.y, u.orchard.until - this.hooks.world.time] : undefined,
      moon: u.moonUntil && u.moonUntil > this.hooks.world.time ? u.moonUntil - this.hooks.world.time : undefined,
      punches: u.ironHits || undefined,
      sw: u.swallow && u.swallow.until > this.hooks.world.time ? u.swallow.count : undefined,
      fl: u.petals && u.petals.until > this.hooks.world.time ? u.petals.count : undefined,
      pw: u.prismWall && u.prismWall.until > this.hooks.world.time
        ? [
            Math.round(u.prismWall.x), Math.round(u.prismWall.y),
            Math.round(u.prismWall.ax), Math.round(u.prismWall.ay),
            Math.round(u.prismWall.bx), Math.round(u.prismWall.by),
            +(u.prismWall.angle).toFixed(2), u.prismWall.halfLen,
            +(u.prismWall.until - this.hooks.world.time).toFixed(2),
            u.prismWall.blockCd && u.prismWall.blockCd > this.hooks.world.time ? +(u.prismWall.blockCd - this.hooks.world.time).toFixed(2) : 0,
          ]
        : undefined,
      vt: u.votuongStacks || undefined,
      ds: u.dragonStacks || 0,
      is: u.iceStacks || 0,
      sc: u.shaolinCount || 0,
      ea: u.empNextAA ? 1 : 0,
      stlt: +(u.stealthTimer || 0).toFixed(2),
      drt: +(u.dragonRageTimer || 0).toFixed(2),
      oot: +(u.orbitOrbsTimer || 0).toFixed(2),
      dft: +(u.dharmaFormTimer || 0).toFixed(2),
      bzt: +(u.berserkTimer || 0).toFixed(2),
      gt: +(u.giantTimer || 0).toFixed(2),
      tqs: u.tpQStage || 0,
      tqw: +(u.tpQWindow || 0).toFixed(2),
      dqf: u.ddQForm || 0,
      dead: u.dead ? 1 : 0,
    };
  }

  updateHostTick(dt: number) {
    const { world } = this.hooks;
    if (world.pvp.mode !== 'online' || world.pvp.role !== 'host' || !this.lobby.connected) return;
    this.snapTimer += dt;
    if (this.snapTimer < 0.036) return;
    this.snapTimer = 0;

    const newEffects: Record<string, unknown>[] = [];
    for (let i = 0; i < world.effects.length && newEffects.length < 14; i++) {
      const ef = world.effects[i];
      if (!ef._netSent) {
        ef._netSent = true;
        newEffects.push({
          kind: ef.kind,
          x: Math.round(ef.x || 0),
          y: Math.round(ef.y || 0),
          x1: Math.round(ef.x1 || 0),
          y1: Math.round(ef.y1 || 0),
          x2: Math.round(ef.x2 || 0),
          y2: Math.round(ef.y2 || 0),
          angle: +(ef.angle || 0).toFixed(2),
          sweep: +(ef.sweep || 1.4).toFixed(2),
          radius: Math.round(ef.radius || 0),
          r0: Math.round(ef.r0 || 0),
          r1: Math.round(ef.r1 || 0),
          color: ef.color || '#ffe28a',
          width: ef.width || 10,
          dur: +(ef.dur || 0.3).toFixed(2),
          text: ef.text || '',
          charId: ef.charId || '',
          facing: +(ef.facing || 0).toFixed(2),
        });
      }
    }

    const newFloaters: Record<string, unknown>[] = [];
    for (let i = 0; i < world.floaters.length && newFloaters.length < 10; i++) {
      const f = world.floaters[i];
      if (!f._netSent) {
        f._netSent = true;
        newFloaters.push({ x: Math.round(f.x), y: Math.round(f.y), text: f.text, color: f.color, size: f.size, crit: f.crit });
      }
    }

    const projs = world.projectiles.slice(0, 24).map((p) => ({
      k: p.kind,
      tm: p.team === 'player' ? 1 : 2,
      x: Math.round(p.x),
      y: Math.round(p.y),
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
      r: Math.round(p.radius || 12),
      w: p.width ? Math.round(p.width) : undefined,
      sm: p.scaleMult && p.scaleMult !== 1 ? +p.scaleMult.toFixed(2) : undefined,
      pr: p.prismRefracted ? 1 : undefined,
      age: p.segs ? +p.t.toFixed(3) : undefined,
      c: p.color || '#ffe28a',
      h: p.hanzi || '',
      segs: p.segs ? p.segs.map((s) => [Math.round(s.x), Math.round(s.y)]) : null,
    }));

    const decals = world.decals.slice(0, 12).map((d) => ({
      k: d.kind,
      x: Math.round(d.x),
      y: Math.round(d.y),
      r: Math.round(d.radius),
      t: +d.t.toFixed(2),
      dur: +d.dur.toFixed(2),
      f: d.facing !== undefined ? +d.facing.toFixed(2) : undefined,
    }));

    this.send({
      type: 'snap',
      s1: world.pvp.p1Score,
      s2: world.pvp.p2Score,
      rnd: world.pvp.round,
      p1: this.packUnit(world.pvp.p1Unit),
      p2: this.packUnit(world.pvp.p2Unit),
      projs,
      decals,
      fx: newEffects,
      fl: newFloaters,
    });
  }

  private applyUnitState(u: Unit | null, s: Record<string, unknown> | null) {
    if (!u || !s) return;
    u.netTx = Number(s.x);
    u.netTy = Number(s.y);
    u.netTz = Number(s.z);
    u.facing = Number(s.f);
    u.moving = !!s.m;
    u.hp = Number(s.hp);
    u.maxHp = Number(s.mhp);
    u.shield = Number(s.sh);
    u.qi = Number(s.qi);
    u.maxQi = Number(s.mqi);
    if (Array.isArray(s.cds) && s.cds.length === 4) {
      u.cds = [Number(s.cds[0]), Number(s.cds[1]), Number(s.cds[2]), Number(s.cds[3])];
    }
    u.parryCd = Number(s.pcd);
    u.parryTimer = Number(s.pt);
    u.flashCd = Number(s.fcd);
    u.healCd = Number(s.hcd);
    u.counterBuffTimer = Number(s.cb);
    u.reflectTimer = Number(s.rf);
    u.stunTimer = Number(s.st);
    u.freezeTimer = Number(s.fr);
    u.slowTimer = Number(s.sl);
    u.invulnTimer = Number(s.iv);
    u.hitFlash = Number(s.hf);
    u.attackAnim = Number(s.aa);
    u.castPose = Number(s.cp);
    u.castSkill = s.pose === 'Q' || s.pose === 'W' || s.pose === 'E' || s.pose === 'R' ? s.pose : undefined;
    const until = this.hooks.world.time + 0.4;
    u.faultUntil = s.fault ? until : 0;
    const now = this.hooks.world.time;
    u.spatialRift = Array.isArray(s.rift) ? { x: Number(s.rift[0]), y: Number(s.rift[1]), until: now + Number(s.rift[2]) } : undefined;
    u.orchard = Array.isArray(s.grove) ? {x: Number(s.grove[0]), y: Number(s.grove[1]), until: now + Number(s.grove[2])} : undefined;
    u.moonUntil = s.moon ? now + Number(s.moon) : undefined;
    u.ironHits = Number(s.punches || 0);
    u.swallow = s.sw ? {count: Math.min(3, Number(s.sw)), until} : undefined;
    u.petals = s.fl ? {count: Math.min(3, Number(s.fl)), until} : undefined;
    u.prismWall = Array.isArray(s.pw)
      ? {
          x: Number(s.pw[0]),
          y: Number(s.pw[1]),
          ax: Number(s.pw[2]),
          ay: Number(s.pw[3]),
          bx: Number(s.pw[4]),
          by: Number(s.pw[5]),
          angle: Number(s.pw[6]),
          halfLen: Number(s.pw[7]),
          until: now + Number(s.pw[8]),
          blockCd: Number(s.pw[9]) > 0 ? now + Number(s.pw[9]) : 0,
        }
      : undefined;
    u.votuongStacks = Number(s.vt || 0);
    u.dragonStacks = Number(s.ds);
    u.iceStacks = Number(s.is);
    u.shaolinCount = Number(s.sc);
    u.empNextAA = !!s.ea;
    u.stealthTimer = Number(s.stlt) || 0;
    u.dragonRageTimer = Number(s.drt) || 0;
    u.orbitOrbsTimer = Number(s.oot) || 0;
    u.dharmaFormTimer = Number(s.dft) || 0;
    u.berserkTimer = Number(s.bzt) || 0;
    u.giantTimer = Number(s.gt) || 0;
    u.tpQStage = Number(s.tqs) || 0;
    u.tpQWindow = Number(s.tqw) || 0;
    u.ddQForm = Number(s.dqf) || 0;
    u.dead = !!s.dead;
  }

  private applySnapshotOnGuest(msg: Record<string, unknown>) {
    const { world } = this.hooks;
    world.pvp.p1Score = Number(msg.s1) || 0;
    world.pvp.p2Score = Number(msg.s2) || 0;
    world.pvp.round = Number(msg.rnd) || world.pvp.round;
    this.applyUnitState(world.pvp.p1Unit, msg.p1 as Record<string, unknown> | null);
    this.applyUnitState(world.pvp.p2Unit, msg.p2 as Record<string, unknown> | null);

    if (Array.isArray(msg.projs)) {
      world.projectiles = (msg.projs as Array<Record<string, unknown>>).map((p) => ({
        kind: String(p.k),
        team: p.tm === 2 ? 'player' : 'enemy',
        owner: null,
        x: Number(p.x),
        y: Number(p.y),
        vx: Number(p.vx),
        vy: Number(p.vy),
        radius: Number(p.r),
        width: p.w ? Number(p.w) : undefined,
        scaleMult: p.sm ? Number(p.sm) : undefined,
        prismRefracted: !!p.pr,
        dmg: 0,
        color: String(p.c),
        hanzi: String(p.h || ''),
        t: typeof p.age === 'number' ? p.age : 0.1,
        life: 2,
        hitSet: new Set(),
        segs: Array.isArray(p.segs) ? (p.segs as number[][]).map((s) => ({ x: s[0], y: s[1] })) : null,
        trail: [
          { x: Number(p.x), y: Number(p.y) },
          { x: Number(p.x) - Number(p.vx) * 0.025, y: Number(p.y) - Number(p.vy) * 0.025 },
        ],
      }));
    }
    if (Array.isArray(msg.decals)) {
      world.decals = (msg.decals as Array<Record<string, unknown>>).map((d) => ({
        kind: d.k as WorldState['decals'][number]['kind'],
        x: Number(d.x),
        y: Number(d.y),
        radius: Number(d.r),
        t: Number(d.t),
        dur: Number(d.dur),
        facing: d.f !== undefined ? Number(d.f) : 0,
        tickTimer: 0,
        seed: 0.5,
      }));
    }
    if (Array.isArray(msg.fx)) {
      (msg.fx as Array<Record<string, unknown>>).forEach((ef) => {
        const localEf: Omit<VisualEffect, 't' | 'dur'> & { dur?: number } = {
          kind: ef.kind as VisualEffect['kind'],
          x: Number(ef.x),
          y: Number(ef.y),
          x1: Number(ef.x1),
          y1: Number(ef.y1),
          x2: Number(ef.x2),
          y2: Number(ef.y2),
          angle: Number(ef.angle),
          sweep: Number(ef.sweep),
          radius: Number(ef.radius),
          r0: Number(ef.r0),
          r1: Number(ef.r1),
          color: String(ef.color),
          width: Number(ef.width),
          dur: Number(ef.dur) || 0.3,
          text: String(ef.text || ''),
          charId: (ef.charId as ChampionId) || undefined,
          facing: Number(ef.facing) || 0,
        };
        spawnEffect(world, localEf);
        if (ef.kind === 'slash_arc') AudioFX.play('aa');
        else if (ef.kind === 'beam_laser') AudioFX.play('dd_q');
        else if (ef.kind === 'pull_tether') AudioFX.play('tp_w');
        else if (ef.kind === 'seal_stamp') AudioFX.play('cmt_r');
        else if (ef.kind === 'afterimage') AudioFX.play('flash');
        else if (ef.kind === 'shockwave' && Number(ef.r1) >= 140) AudioFX.play('hit');
      });
    }
    if (Array.isArray(msg.fl)) {
      (msg.fl as Array<Record<string, unknown>>).forEach((f) => {
        spawnFloater(world, Number(f.x), Number(f.y), String(f.text), String(f.color), Number(f.size), !!f.crit);
        if (String(f.text).includes('HÓA GIẢI')) AudioFX.play('parry_clang');
        else if (String(f.text).includes('TỐC BIẾN')) AudioFX.play('perfect_dodge');
      });
    }
  }

  sendGuestAction(action: string, idx: number, wx: number, wy: number) {
    this.send({ type: 'act', action, idx, wx: Math.round(wx), wy: Math.round(wy) });
  }

  sendGuestClick(btn: number, wx: number, wy: number) {
    this.send({ type: 'click', btn, wx: Math.round(wx), wy: Math.round(wy) });
  }

  updateGuestClient(rawDt: number) {
    const { world } = this.hooks;
    const mw = this.hooks.screenToWorld(world.mouse.sx, world.mouse.sy);
    world.mouse.wx = mw.x;
    world.mouse.wy = mw.y;
    world.mouse.hoverTarget = findEnemyAt(world, mw.x, mw.y, 44);

    this.inTimer += rawDt;
    if (this.inTimer >= 0.042 && this.lobby.connected) {
      this.inTimer = 0;
      let kx = 0;
      let ky = 0;
      if (world.touchJoy && world.touchJoy.active && Math.hypot(world.touchJoy.x, world.touchJoy.y) > 0.08) {
        kx = +world.touchJoy.x.toFixed(3);
        ky = +world.touchJoy.y.toFixed(3);
      } else {
        if (world.keys['ArrowUp']) ky -= 1;
        if (world.keys['ArrowDown']) ky += 1;
        if (world.keys['ArrowLeft']) kx -= 1;
        if (world.keys['ArrowRight']) kx += 1;
      }
      this.send({ type: 'in', kx, ky, mx: Math.round(mw.x), my: Math.round(mw.y), rd: world.mouse.rightDown ? 1 : 0 });
    }

    this.pingTimer += rawDt;
    if (this.pingTimer >= 1.2 && this.lobby.connected) {
      this.pingTimer = 0;
      this.send({ type: 'ping', ts: Date.now() });
    }

    [world.pvp.p1Unit, world.pvp.p2Unit].forEach((u) => {
      if (!u) return;
      if (typeof u.netTx === 'number' && typeof u.netTy === 'number') {
        const d = dist2D(u.x, u.y, u.netTx, u.netTy);
        if (d > 240) {
          u.x = u.netTx;
          u.y = u.netTy;
        } else {
          u.x = lerp(u.x, u.netTx, Math.min(1, rawDt * 20));
          u.y = lerp(u.y, u.netTy, Math.min(1, rawDt * 20));
        }
        u.jumpZ = lerp(u.jumpZ || 0, u.netTz || 0, Math.min(1, rawDt * 22));
      }
      if (u.ribbon && u.ribbon.length > 0) {
        u.ribbon[0].x = u.x - Math.cos(u.facing) * 10;
        u.ribbon[0].y = u.y - Math.sin(u.facing) * 10;
        const segLen = 9 * u.scale;
        for (let i = 1; i < u.ribbon.length; i++) {
          const prev = u.ribbon[i - 1];
          const cur = u.ribbon[i];
          const dx = cur.x - prev.x;
          const dy = cur.y - prev.y;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d > segLen) {
            cur.x = prev.x + (dx / d) * segLen;
            cur.y = prev.y + (dy / d) * segLen;
          }
        }
      }
    });

    if (world.movePing) {
      world.movePing.t += rawDt;
      if (world.movePing.t >= world.movePing.maxT) world.movePing = null;
    }
    updateEffectsAndParticles(world, rawDt);
  }
}
