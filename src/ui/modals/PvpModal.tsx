import { duelStats } from '../../data/duelStats';
import { useState } from 'react';
import { ARENA_LIST } from '../../data/arenas';
import { CHAMPIONS, PLAYABLE_HERO_IDS, GALLERY_IDS } from '../../data/champions';
import { gameController } from '../../engine/GameController';
import type { PlayableHeroId, PvpLobbySnapshot, PvpTab } from '../../types/game';
import { PortraitCanvas } from '../components/PortraitCanvas';
import { SkillPreviewStage } from '../components/SkillPreviewStage';
import { ModalShell } from './ModalShell';

interface PvpModalProps {
  lobby: PvpLobbySnapshot;
  qi: number;
}


function HeroThumbRow({
  selected,
  onPick,
}: {
  selected: PlayableHeroId;
  onPick: (id: PlayableHeroId) => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {PLAYABLE_HERO_IDS.map((id) => {
        const c = CHAMPIONS[id];
        const active = selected === id;
        const isNew = GALLERY_IDS.includes(id);
        return (
          <button
            key={id}
            type="button"
            onClick={() => onPick(id)}
            className={`p-2 text-left border cursor-pointer flex items-center gap-2 transition relative ${
              active ? 'border-[#ffe28a] bg-[#d6a84c]/25' : 'border-white/15 bg-black/50 hover:border-[#d6ad5e]/45'
            }`}
          >
            {isNew && (
              <span className="absolute top-1 right-1 px-1 text-[8px] font-bold bg-[#c73424] border border-[#ffe28a] text-[#fff8e0]">
                MỚI
              </span>
            )}
            <PortraitCanvas
              charId={id}
              width={48}
              height={48}
              className="w-10 h-10 rounded border border-[#d6ad5e]/55 bg-black/60 shrink-0"
            />
            <div className="min-w-0 pr-5">
              <div className="font-bold text-xs text-[#fff2d6] truncate">{c.name}</div>
              <div className="text-[10px] text-[#7ce3ff] truncate">{c.role?.split('•')[0].trim()}</div>
              <div className="text-[10px] font-mono text-[#8ef7c0] truncate">
                ♥ {duelStats(c).hp} • ⚔ {duelStats(c).atk}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function PvpModal({ lobby, qi }: PvpModalProps) {
  const [copiedMsg, setCopiedMsg] = useState('');
  const [localPreviewSlot, setLocalPreviewSlot] = useState<1 | 2>(1);
  const pvp = gameController.pvp;

  const statusColors = {
    info: 'border-[#d6ad5e]/40 bg-black/50 text-[#e8dcc4]',
    wait: 'border-[#ffcf54]/60 bg-[#3a280a]/55 text-[#ffe899]',
    ok: 'border-[#54e0a8]/70 bg-[#0d3324]/60 text-[#9cffd6]',
    err: 'border-[#ff6b57]/70 bg-[#3d110e]/65 text-[#ffb4a8]',
  };

  const copyText = async (txt: string, label: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedMsg(label);
      window.setTimeout(() => setCopiedMsg(''), 2000);
    } catch {
      setCopiedMsg(txt);
    }
  };

  const inviteUrl = lobby.roomCode
    ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(lobby.roomCode)}`
    : '';

  const tabs: Array<{ id: PvpTab; label: string }> = [
    { id: 'host', label: '🏯 Tạo Phòng Online' },
    { id: 'join', label: '🔗 Vào Phòng Bạn' },
    { id: 'ai', label: '🤖 Solo Đấu Máy' },
    { id: 'local', label: '⌨ Đấu 2P Chung Máy' },
  ];

  const isLocalPick = lobby.tab === 'local' || lobby.tab === 'ai';
  const p1Hero = isLocalPick ? lobby.localP1Hero : lobby.tab === 'host' ? lobby.myHero : lobby.peerHero;
  const p2Hero = isLocalPick ? lobby.localP2Hero : lobby.tab === 'host' ? lobby.peerHero : lobby.myHero;
  const p1Label = lobby.tab === 'ai' ? 'Đại Hiệp (Bạn)' : lobby.tab === 'local' ? 'Kỳ Sĩ 1 (P1)' : lobby.tab === 'host' ? lobby.myName : lobby.peerName;
  const p2Label = lobby.tab === 'ai' ? 'AI Cao Thủ' : lobby.tab === 'local' ? 'Kỳ Sĩ 2 (P2)' : lobby.tab === 'host' ? lobby.peerName : lobby.myName;
  const previewHeroId: PlayableHeroId =
    isLocalPick ? (localPreviewSlot === 1 ? lobby.localP1Hero : lobby.localP2Hero) : lobby.myHero;

  return (
    <ModalShell seal="SOLO PVP 1V1" title="Luận Kiếm So Trình — Cân Bằng 10 Cao Thủ v6.2 PRO" qi={qi}>
      {/* Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => pvp.setTab(t.id)}
            className={`wx-btn !py-2 text-xs sm:text-sm ${
              lobby.tab === t.id ? 'wx-btn-primary' : 'border-white/20'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* VS Preview Banner */}
      <div className="p-3 bg-black/55 border border-[#d6ad5e]/40 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <PortraitCanvas
            charId={p1Hero}
            width={72}
            height={72}
            className="w-14 h-14 rounded-full border-2 border-[#7ce3ff] bg-black/70 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[10px] font-mono text-[#7ce3ff] uppercase">P1 • CHỦ ĐÀI</div>
            <div className="font-bold text-sm text-[#fff2d6] truncate">{p1Label}</div>
            <div className="text-xs text-[#ffe28a]">
              {CHAMPIONS[p1Hero].name}{' '}
              <span className="text-[10px] font-mono text-[#8ef7c0]">
                ({duelStats(CHAMPIONS[p1Hero]).hp} HP)
              </span>
            </div>
          </div>
        </div>

        <div className="text-center shrink-0 px-2">
          <div className="text-xl font-bold text-[#ffcf5c] tracking-widest">VS</div>
          <div className="text-[10px] font-mono text-[#9eb4cc]">
            BO{lobby.bestOf}
            {lobby.connected && lobby.pingMs > 0 ? ` • ${lobby.pingMs}ms` : ''}
          </div>
          <div className="text-[9px] text-[#7cf5c4] font-bold">⚖ Chuẩn Solo v6.1</div>
        </div>

        <div className="flex items-center gap-2.5 min-w-0 text-right">
          <div className="min-w-0">
            <div className="text-[10px] font-mono text-[#ff9d80] uppercase">P2 • THÁCH ĐẤU</div>
            <div className="font-bold text-sm text-[#fff2d6] truncate">{p2Label}</div>
            <div className="text-xs text-[#ffbe85]">
              <span className="text-[10px] font-mono text-[#8ef7c0]">
                ({duelStats(CHAMPIONS[p2Hero]).hp} HP){' '}
              </span>
              {CHAMPIONS[p2Hero].name}
            </div>
          </div>
          <PortraitCanvas
            charId={p2Hero}
            mood="right"
            width={72}
            height={72}
            className="w-14 h-14 rounded-full border-2 border-[#ff8a6b] bg-black/70 shrink-0"
          />
        </div>
      </div>

      {/* TAB 1: HOST ONLINE */}
      {lobby.tab === 'host' && (
        <div className="space-y-3">
          <div className={`px-3 py-2 text-xs border ${statusColors[lobby.statusKind]}`}>
            {lobby.status}
            {copiedMsg && <span className="ml-2 font-bold text-[#ffe28a]">({copiedMsg})</span>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#f0c464]">Danh Hiệu Của Bạn</label>
              <input
                type="text"
                value={lobby.myName}
                onChange={(e) => pvp.setMyName(e.target.value)}
                maxLength={16}
                className="w-full px-3 py-1.5 bg-black/70 border border-[#d6ad5e]/45 text-sm text-[#fff4dd] outline-none focus:border-[#ffe28a]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#f0c464]">Mã Phòng & Link Mời</label>
              {lobby.roomCode ? (
                <div className="flex items-center gap-1.5">
                  <span className="px-3 py-1.5 bg-[#12263a] border border-[#6be8ff] font-mono font-bold text-sm text-[#a8f0ff] tracking-widest">
                    {lobby.roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(lobby.roomCode, 'Đã sao chép Mã Phòng!')}
                    className="wx-btn wx-btn-gold !py-1.5 !px-2.5 text-xs"
                  >
                    Copy Mã
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(inviteUrl, 'Đã sao chép Link Mời!')}
                    className="wx-btn !py-1.5 !px-2.5 text-xs !border-[#6be8ff] !text-[#b4f2ff]"
                  >
                    Copy Link
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => pvp.hostCreateOnlineRoom()}
                  className="wx-btn wx-btn-primary !py-1.5 text-xs w-full"
                >
                  🚀 Mở Phòng Online (Tạo Mã TL-XXXX)
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#f0c464] uppercase">Chọn Đại Cao Thủ Của Bạn</div>
            <HeroThumbRow selected={lobby.myHero} onPick={(id) => pvp.setMyHero(id)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-bold text-[#f0c464] uppercase mb-1">Thể Thức Tỷ Thí</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[1, 3, 5].map((bo) => (
                  <button
                    key={bo}
                    type="button"
                    onClick={() => pvp.setBestOf(bo)}
                    className={`py-1.5 text-xs font-bold border cursor-pointer ${
                      lobby.bestOf === bo
                        ? 'border-[#ffe28a] bg-[#b53020]/35 text-[#fff2d6]'
                        : 'border-white/15 bg-black/50 text-[#cfc2aa]'
                    }`}
                  >
                    BO{bo}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-[#f0c464] uppercase mb-1">Chọn Võ Đài</div>
              <div className="grid grid-cols-3 gap-1">
                {ARENA_LIST.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => pvp.setArena(a.id)}
                    className={`px-2 py-1 text-[11px] font-bold border truncate cursor-pointer ${
                      lobby.arena === a.id
                        ? 'border-[#7ee8ff] bg-[#1c5c94]/40 text-[#fff4dd]'
                        : 'border-white/15 bg-black/50 text-[#b8ab92]'
                    }`}
                  >
                    {a.name.split('•')[0].trim()}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {lobby.roomCode && (
              <button type="button" onClick={() => pvp.destroyPeer(true)} className="wx-btn !py-1.5 text-xs">
                Đóng Phòng
              </button>
            )}
            <button
              type="button"
              disabled={!lobby.connected}
              onClick={() =>
                pvp.startMatch('online', true, {
                  arena: lobby.arena,
                  bestOf: lobby.bestOf,
                  p1Name: lobby.myName || 'Chủ Phòng',
                  p2Name: lobby.peerName,
                  p1Hero: lobby.myHero,
                  p2Hero: lobby.peerHero,
                })
              }
              className="wx-btn wx-btn-primary text-sm !px-6 !py-2 ml-auto"
            >
              ⚔ BẮT ĐẦU SO TRÌNH!
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: JOIN ONLINE */}
      {lobby.tab === 'join' && (
        <div className="space-y-3">
          <div className={`px-3 py-2 text-xs border ${statusColors[lobby.statusKind]}`}>{lobby.status}</div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#f0c464]">Danh Hiệu Của Bạn</label>
              <input
                type="text"
                value={lobby.myName}
                onChange={(e) => pvp.setMyName(e.target.value)}
                maxLength={16}
                className="w-full px-3 py-1.5 bg-black/70 border border-[#d6ad5e]/45 text-sm text-[#fff4dd] outline-none focus:border-[#ffe28a]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#f0c464]">Nhập Mã Phòng Hoặc Dán Link Mời</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={lobby.joinInput}
                  onChange={(e) => pvp.setJoinInput(e.target.value)}
                  placeholder="TL-7K4M"
                  className="flex-1 px-3 py-1.5 bg-black/70 border border-[#6be8ff]/55 font-mono text-sm text-[#e8f8ff] outline-none uppercase"
                />
                <button
                  type="button"
                  onClick={() => pvp.guestJoinOnlineRoom(lobby.joinInput)}
                  className="wx-btn wx-btn-primary !py-1.5 !px-4 text-xs shrink-0"
                >
                  Kết Nối
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#f0c464] uppercase">Chọn Đại Cao Thủ Của Bạn</div>
            <HeroThumbRow selected={lobby.myHero} onPick={(id) => pvp.setMyHero(id)} />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {lobby.connected && (
              <button type="button" onClick={() => pvp.destroyPeer(true)} className="wx-btn !py-1.5 text-xs">
                Rời Phòng
              </button>
            )}
            <button
              type="button"
              disabled={!lobby.connected}
              onClick={() => pvp.toggleGuestReady()}
              className={`wx-btn ${lobby.guestReady ? 'wx-btn-gold' : 'wx-btn-primary'} text-sm !px-6 !py-2 ml-auto`}
            >
              {lobby.guestReady ? '✓ ĐÃ SẴN SÀNG (Chờ Chủ Phòng)' : '⚡ Xác Nhận Sẵn Sàng'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3 & 4: SOLO AI DUEL OR LOCAL 2P SAME KEYBOARD */}
      {isLocalPick && (
        <div className="space-y-3">
          <div className="px-3 py-2 text-xs border border-[#7ce3ff]/40 bg-[#0d1c2b]/60 text-[#d4f4ff]">
            {lobby.tab === 'ai' ? (
              <>
                <strong>Solo 1v1 Đấu Máy Cao Thủ (Offline • Cân Bằng v6.2 PRO):</strong> Đấu tay đôi công bằng chỉ số
                Solo chuẩn với AI thông minh (biết né Chiêu Cuối bằng Tốc Biến, giải khống chế &amp; nối combo 10 tướng)!
              </>
            ) : (
              <>
                <strong>Chế Độ 2 Người Chung Máy (Không Cần Mạng):</strong> P1 điều khiển bằng{' '}
                <strong>Chuột Phải + Q/W/E/R + D/F</strong> • P2 điều khiển bằng{' '}
                <strong>Mũi Tên + J/K/L/U + I/P + Tự Đánh Thường</strong>!
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#7ce3ff] uppercase">
              {lobby.tab === 'ai' ? '1. Chọn Cao Thủ Của Bạn' : '1. Tướng Kỳ Sĩ 1 (P1)'}
            </div>
            <HeroThumbRow
              selected={lobby.localP1Hero}
              onPick={(id) => {
                pvp.setLocalHero(1, id);
                setLocalPreviewSlot(1);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#ff9d80] uppercase">
              {lobby.tab === 'ai' ? '2. Chọn Đối Thủ AI Cao Thủ' : '2. Tướng Kỳ Sĩ 2 (P2)'}
            </div>
            <HeroThumbRow
              selected={lobby.localP2Hero}
              onPick={(id) => {
                pvp.setLocalHero(2, id);
                setLocalPreviewSlot(2);
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-bold text-[#f0c464] uppercase mb-1">Thể Thức</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[1, 3, 5].map((bo) => (
                  <button
                    key={bo}
                    type="button"
                    onClick={() => pvp.setBestOf(bo)}
                    className={`py-1.5 text-xs font-bold border cursor-pointer ${
                      lobby.bestOf === bo
                        ? 'border-[#ffe28a] bg-[#b53020]/35 text-[#fff2d6]'
                        : 'border-white/15 bg-black/50 text-[#cfc2aa]'
                    }`}
                  >
                    BO{bo}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-[#f0c464] uppercase mb-1">Chọn Võ Đài</div>
              <div className="grid grid-cols-3 gap-1">
                {ARENA_LIST.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => pvp.setArena(a.id)}
                    className={`px-2 py-1 text-[11px] font-bold border truncate cursor-pointer ${
                      lobby.arena === a.id
                        ? 'border-[#7ee8ff] bg-[#1c5c94]/40 text-[#fff4dd]'
                        : 'border-white/15 bg-black/50 text-[#b8ab92]'
                    }`}
                  >
                    {a.name.split('•')[0].trim()}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() =>
                pvp.startMatch(lobby.tab === 'ai' ? 'ai' : 'local', true, {
                  arena: lobby.arena,
                  bestOf: lobby.bestOf,
                  p1Name: lobby.tab === 'ai' ? lobby.myName || 'Đại Hiệp' : 'Kỳ Sĩ 1',
                  p2Name: lobby.tab === 'ai' ? `${CHAMPIONS[lobby.localP2Hero].name} (AI)` : 'Kỳ Sĩ 2',
                  p1Hero: lobby.localP1Hero,
                  p2Hero: lobby.localP2Hero,
                })
              }
              className="wx-btn wx-btn-primary text-sm !px-7 !py-2"
            >
              {lobby.tab === 'ai' ? '⚔ KHAI CHIẾN SOLO AI!' : '⚔ KHAI CHIẾN 2P NGAY!'}
            </button>
          </div>
        </div>
      )}

      {/* LIVE COMPACT SKILL & COMBO PREVIEW FOR PVP CHAMPION PICK */}
      <div className="space-y-1.5 pt-1 border-t border-white/10">
        {isLocalPick && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#cfc2aa]">Đang xem thử chiêu của:</span>
            <button
              type="button"
              onClick={() => setLocalPreviewSlot(1)}
              className={`px-2 py-0.5 border cursor-pointer font-bold ${
                localPreviewSlot === 1
                  ? 'border-[#7ce3ff] bg-[#164b7a]/55 text-[#e8f8ff]'
                  : 'border-white/15 bg-black/50 text-[#cfc2aa]'
              }`}
            >
              P1: {CHAMPIONS[lobby.localP1Hero].name}
            </button>
            <button
              type="button"
              onClick={() => setLocalPreviewSlot(2)}
              className={`px-2 py-0.5 border cursor-pointer font-bold ${
                localPreviewSlot === 2
                  ? 'border-[#ff9d80] bg-[#7a2416]/55 text-[#fff0ea]'
                  : 'border-white/15 bg-black/50 text-[#cfc2aa]'
              }`}
            >
              P2: {CHAMPIONS[lobby.localP2Hero].name}
            </button>
          </div>
        )}
        <SkillPreviewStage heroId={previewHeroId} compact />
      </div>
    </ModalShell>
  );
}
