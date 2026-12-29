import { useEffect, useRef, useState } from 'react';
import { gameController } from '../../engine/GameController';
import { triggerHaptic } from '../../engine/nativeBridge';
import type { SkillDef, TouchAimState, UiSnapshot } from '../../types/game';
import { BanterToast } from '../components/AnnouncerBanner';
import { PortraitCanvas } from '../components/PortraitCanvas';
import { SkillIcon } from '../components/SkillIcon';

interface WildRiftTouchHudProps {
  snap: UiSnapshot;
  onBindMinimap: (el: HTMLCanvasElement | null) => void;
}

interface JoyVisual {
  active: boolean;
  baseX: number;
  baseY: number;
  knobX: number;
  knobY: number;
}

interface ActiveAimVisual {
  skillIdx: number; // 0..3 or -2 for Flash
  isFlash: boolean;
  dx: number; // pixel offset clamped to MAX_AIM_DRAG
  dy: number;
  rawDist: number;
  cancelling: boolean;
  skill: SkillDef | null;
}

const JOY_MAX_R = 54;
const MAX_AIM_DRAG = 58;
const SMART_TAP_PX = 14;

// Ergonomic Wild Rift curved fan positions (right/bottom offsets inside 316x264 cluster, zero overlap)
const SKILL_ARC_LAYOUT: Array<{ right: number; bottom: number; size: number }> = [
  { right: 138, bottom: 6, size: 66 }, // Q
  { right: 128, bottom: 84, size: 66 }, // W
  { right: 76, bottom: 146, size: 66 }, // E
  { right: 0, bottom: 182, size: 74 }, // R (Ultimate)
];

export function WildRiftTouchHud({ snap, onBindMinimap }: WildRiftTouchHudProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const cancelZoneRef = useRef<HTMLDivElement | null>(null);

  const joyTouchRef = useRef<{ id: number; baseX: number; baseY: number } | null>(null);
  const attackTouchIdRef = useRef<number | null>(null);
  const aimTouchRef = useRef<{
    id: number;
    skillIdx: number;
    isFlash: boolean;
    originClientX: number;
    originClientY: number;
    rawDist: number;
    lastAim: TouchAimState;
    skill: SkillDef | null;
  } | null>(null);

  const [joyVis, setJoyVis] = useState<JoyVisual | null>(null);
  const [attackHeld, setAttackHeld] = useState(false);
  const [aimVis, setAimVis] = useState<ActiveAimVisual | null>(null);

  useEffect(() => {
    onBindMinimap(minimapRef.current);
    return () => onBindMinimap(null);
  }, [onBindMinimap]);

  // Global window touchmove/touchend/touchcancel tracking so drags never drop even outside button bounds
  useEffect(() => {
    const isInsideCancelZone = (clientX: number, clientY: number): boolean => {
      const el = cancelZoneRef.current;
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      return Math.hypot(clientX - cx, clientY - cy) <= Math.max(48, r.width * 0.72);
    };

    const onMove = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];

        // 1. Left Analog Virtual Joystick
        if (joyTouchRef.current && t.identifier === joyTouchRef.current.id) {
          const zone = joyZoneRef.current;
          if (zone) {
            const zr = zone.getBoundingClientRect();
            const lx = t.clientX - zr.left;
            const ly = t.clientY - zr.top;
            const dx = lx - joyTouchRef.current.baseX;
            const dy = ly - joyTouchRef.current.baseY;
            const dist = Math.hypot(dx, dy);
            const clamped = Math.min(JOY_MAX_R, dist);
            const nx = dist > 0.5 ? dx / dist : 0;
            const ny = dist > 0.5 ? dy / dist : 0;
            const mag = clamped / JOY_MAX_R;
            gameController.setTouchJoystick(nx * mag, ny * mag, mag > 0.06);
            setJoyVis({
              active: true,
              baseX: joyTouchRef.current.baseX,
              baseY: joyTouchRef.current.baseY,
              knobX: nx * clamped,
              knobY: ny * clamped,
            });
          }
        }

        // 2. Right Thumb Skill / Flash Drag-to-Aim
        if (aimTouchRef.current && t.identifier === aimTouchRef.current.id) {
          const cur = aimTouchRef.current;
          const rawDx = t.clientX - cur.originClientX;
          const rawDy = t.clientY - cur.originClientY;
          const dist = Math.hypot(rawDx, rawDy);
          const clamped = Math.min(MAX_AIM_DRAG, dist);
          const nx = dist > 0.5 ? rawDx / dist : 0;
          const ny = dist > 0.5 ? rawDy / dist : 0;
          const mag = Math.min(1, dist / MAX_AIM_DRAG);
          const cancelling = isInsideCancelZone(t.clientX, t.clientY);

          if (cancelling !== !!cur.lastAim.cancelling) {
            triggerHaptic('tap');
          }

          const nextAim: TouchAimState = {
            active: true,
            skillIdx: cur.skillIdx,
            isFlash: cur.isFlash,
            cancelling,
            dx: dist >= SMART_TAP_PX ? nx : 0,
            dy: dist >= SMART_TAP_PX ? ny : 0,
            mag: dist >= SMART_TAP_PX ? mag : 0,
          };
          cur.rawDist = Math.max(cur.rawDist, dist);
          cur.lastAim = nextAim;
          gameController.updateTouchAim(nextAim);
          setAimVis({
            skillIdx: cur.skillIdx,
            isFlash: cur.isFlash,
            dx: nx * clamped,
            dy: ny * clamped,
            rawDist: cur.rawDist,
            cancelling,
            skill: cur.skill,
          });
        }
      }
    };

    const onEndOrCancel = (e: TouchEvent, isCancel: boolean) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];

        if (joyTouchRef.current && t.identifier === joyTouchRef.current.id) {
          joyTouchRef.current = null;
          gameController.setTouchJoystick(0, 0, false);
          setJoyVis(null);
        }

        if (attackTouchIdRef.current !== null && t.identifier === attackTouchIdRef.current) {
          attackTouchIdRef.current = null;
          gameController.setTouchAttackHeld(false);
          setAttackHeld(false);
        }

        if (aimTouchRef.current && t.identifier === aimTouchRef.current.id) {
          const cur = aimTouchRef.current;
          aimTouchRef.current = null;
          setAimVis(null);
          if (isCancel) {
            gameController.updateTouchAim(null);
          } else {
            const finalCancelling = isInsideCancelZone(t.clientX, t.clientY) || !!cur.lastAim.cancelling;
            const finalAim: TouchAimState = { ...cur.lastAim, cancelling: finalCancelling };
            const smartTap = cur.rawDist < SMART_TAP_PX && !finalCancelling;
            if (cur.isFlash) {
              gameController.releaseTouchFlash(finalAim, smartTap);
            } else {
              gameController.releaseTouchSkill(cur.skillIdx, finalAim, smartTap);
            }
          }
        }
      }
    };

    const handleEnd = (e: TouchEvent) => onEndOrCancel(e, false);
    const handleCancel = (e: TouchEvent) => onEndOrCancel(e, true);

    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', handleEnd, { passive: true });
    window.addEventListener('touchcancel', handleCancel, { passive: true });

    return () => {
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleCancel);
      gameController.setTouchJoystick(0, 0, false);
      gameController.setTouchAttackHeld(false);
      gameController.updateTouchAim(null);
    };
  }, []);

  const hero = snap.player;
  const boss = snap.boss;
  const pvp = snap.pvpHud;

  const hpPct = hero ? Math.max(0, Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100)) : 0;
  const shPct = hero ? Math.min(100, (hero.shield / Math.max(1, hero.maxHp)) * 100) : 0;
  const qiPct = hero ? Math.max(0, Math.min(100, (hero.qi / Math.max(1, hero.maxQi)) * 100)) : 0;

  const beginSkillOrFlashTouch = (
    e: React.TouchEvent<HTMLElement>,
    skillIdx: number,
    isFlash: boolean,
    skill: SkillDef | null
  ) => {
    e.stopPropagation();
    if (aimTouchRef.current || !hero || hero.dead) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const initialAim: TouchAimState = {
      active: true,
      skillIdx,
      isFlash,
      cancelling: false,
      dx: 0,
      dy: 0,
      mag: 0,
    };
    aimTouchRef.current = {
      id: t.identifier,
      skillIdx,
      isFlash,
      originClientX: cx,
      originClientY: cy,
      rawDist: 0,
      lastAim: initialAim,
      skill,
    };
    triggerHaptic('tap');
    gameController.updateTouchAim(initialAim);
    setAimVis({
      skillIdx,
      isFlash,
      dx: 0,
      dy: 0,
      rawDist: 0,
      cancelling: false,
      skill,
    });
  };

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col justify-between pointer-events-none select-none"
      style={{
        paddingTop: 'max(8px, env(safe-area-inset-top))',
        paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(12px, env(safe-area-inset-left))',
        paddingRight: 'max(12px, env(safe-area-inset-right))',
      }}
    >
      {/* ==================== TOP BAR: HERO STATUS + BOSS/PVP + MINIMAP/MENU ==================== */}
      <div className="flex items-start justify-between gap-2 w-full">
        {/* Top-Left: Wild Rift Compact Hero Medallion + HP/Qi + Tag-Team Switcher */}
        {hero ? (
          <div className="flex flex-col gap-1 pointer-events-auto max-w-[330px]">
            <div className="moba-panel px-2.5 py-1.5 flex items-center gap-2.5">
              <div
                className={`relative w-12 h-12 rounded-full border-2 shrink-0 flex items-center justify-center bg-gradient-to-b from-[#2b2218] to-[#110e0c] overflow-hidden ${
                  hero.stealthTimer && hero.stealthTimer > 0
                    ? 'border-[#64ebff] shadow-[0_0_12px_rgba(100,235,255,0.65)]'
                    : hero.dragonRageTimer && hero.dragonRageTimer > 0
                      ? 'border-[#ff9d2e] shadow-[0_0_12px_rgba(255,157,46,0.7)]'
                      : 'border-[#f0c464]'
                }`}
              >
                <PortraitCanvas charId={hero.id} width={56} height={56} className="w-full h-full block" />
                {hero.id === 'cuu_ma_tri' && (
                  <span className="absolute bottom-0 right-0 px-1 bg-[#0d1016] border border-[#f0c464] text-[9px] font-mono font-bold text-[#ffe28a] rounded-full">
                    {hero.shaolinCount % 3}/3
                  </span>
                )}
                {hero.id === 'mo_dung_phuc' && (
                  <span className="absolute bottom-0 right-0 px-1 bg-[#0d1016] border border-[#8ea8ff] text-[9px] font-mono font-bold text-[#dce8ff] rounded-full">
                    ✦{hero.starStacks}/3
                  </span>
                )}
                {hero.id === 'doan_du' && (
                  <span
                    className={`absolute bottom-0 right-0 px-1 bg-[#0d1016] border text-[9px] font-mono font-bold rounded-full ${
                      hero.stealthTimer && hero.stealthTimer > 0
                        ? 'border-[#64ebff] text-[#8cf8ff]'
                        : 'border-[#52d4ff]/70 text-[#b4f2ff]'
                    }`}
                  >
                    {hero.stealthTimer && hero.stealthTimer > 0 ? '☯ẨN' : `Q${((hero.ddQForm || 0) % 3) + 1}`}
                  </span>
                )}
                {hero.id === 'tieu_phong' &&
                ((hero.tpQWindow && hero.tpQWindow > 0 && hero.tpQStage) ||
                  (hero.dragonRageTimer && hero.dragonRageTimer > 0)) ? (
                  <span className="absolute bottom-0 right-0 px-1 bg-[#291208] border border-[#ffbe3b] text-[9px] font-mono font-bold text-[#ffe578] rounded-full">
                    {hero.tpQWindow && hero.tpQWindow > 0 && hero.tpQStage ? `Q${hero.tpQStage + 1}` : '🔥'}
                  </span>
                ) : null}
              </div>

              <div className="min-w-[168px] flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-[#ffeaad] truncate">{hero.name}</span>
                  <span className="text-[10px] font-mono text-[#7cf5c4] shrink-0">{snap.fps} FPS</span>
                </div>
                <div className="moba-bar !h-3.5">
                  <div
                    className="moba-bar-fill"
                    style={{
                      width: `${hpPct}%`,
                      background: 'linear-gradient(90deg,#1d8556,#39c782,#6bf2ad)',
                    }}
                  />
                  <div
                    className="absolute top-0 bottom-0 right-0 bg-white/75 transition-all duration-100"
                    style={{ width: `${shPct}%` }}
                  />
                  <div
                    className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-bold text-white"
                    style={{ textShadow: '0 1px 2px #000' }}
                  >
                    {hero.hp}/{hero.maxHp}
                    {hero.shield > 0 ? ` +${hero.shield}` : ''}
                  </div>
                </div>
                <div className="moba-bar !h-2.5">
                  <div
                    className="moba-bar-fill"
                    style={{
                      width: `${qiPct}%`,
                      background: 'linear-gradient(90deg,#1c5c94,#3d9ee6,#7ce0ff)',
                    }}
                  />
                  <div
                    className="absolute inset-0 flex items-center justify-center text-[9px] font-mono font-bold text-white"
                    style={{ textShadow: '0 1px 2px #000' }}
                  >
                    Nội Lực {hero.qi}/{hero.maxQi}
                  </div>
                </div>
              </div>
            </div>

            {/* Tag-Team 1/2/3 Hero Switcher + Passive Status */}
            {snap.party.length > 1 && (
              <div className="flex items-center gap-1.5">
                {snap.party.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={m.dead}
                    onClick={() => gameController.switchHero(idx)}
                    className={`px-2 py-1 text-[11px] font-bold border rounded ${
                      m.active
                        ? 'border-[#ffe28a] bg-[#b53020] text-white shadow'
                        : m.dead
                          ? 'border-white/10 bg-black/40 text-white/30'
                          : 'border-[#d6ad5e]/45 bg-black/75 text-[#f0e4cc]'
                    }`}
                  >
                    {idx + 1}. {m.name}
                  </button>
                ))}
              </div>
            )}
            {hero.passiveText && (
              <div className="px-2 py-0.5 bg-black/70 border border-[#d6ad5e]/35 text-[10px] text-[#ffe8ad] truncate">
                {hero.passiveText}
              </div>
            )}
          </div>
        ) : (
          <div />
        )}

        {/* Top-Center: Giant 3-Phase Boss Health Bar OR Live 1v1 PvP Scoreboard */}
        {pvp ? (
          <div className="moba-panel px-3.5 py-1.5 w-[42%] max-w-[490px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#184f82] border border-[#7ce3ff] text-white">
                  P1
                </span>
                <span className="font-bold text-xs text-[#a8ecff] truncate">{pvp.p1Name}</span>
              </div>
              <div className="flex flex-col items-center shrink-0 px-2">
                <span className="text-base font-mono font-bold text-[#ffe28a] leading-none">
                  {pvp.p1Score} - {pvp.p2Score}
                </span>
                <span className="text-[10px] font-mono text-[#c8bba4]">
                  HIỆP {pvp.round}/BO{pvp.bestOf} •{' '}
                  {pvp.mode === 'local' ? 'CHUNG MÁY' : pvp.mode === 'ai' ? 'ĐẤU MÁY' : `${pvp.pingMs}ms`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-xs text-[#ffaa94] truncate">{pvp.p2Name}</span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#8c2018] border border-[#ff9d80] text-white">
                  P2
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`moba-panel px-3.5 py-1.5 w-[42%] max-w-[500px] transition-opacity duration-300 ${
              boss ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {boss && (
              <>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                    <span className="seal px-1.5 py-0.5 text-[11px] shrink-0">{boss.seal}</span>
                    <span className="font-bold text-xs text-[#fff1d4] whitespace-nowrap">{boss.name}</span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0 border ${
                        boss.phase === 3
                          ? 'bg-[#6b1210] border-[#ffcf54] text-[#fff2a8]'
                          : boss.phase === 2
                            ? 'bg-[#4f1c10] border-[#ff9d3b] text-[#ffe18c]'
                            : 'bg-[#331a14] border-[#ff8a5c]/60 text-[#ffd28a]'
                      }`}
                    >
                      P{boss.phase}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-[#ffad66] truncate">{boss.artTag}</span>
                  <span className="text-[11px] font-mono font-bold text-[#ff8674] shrink-0">
                    {boss.hp.toLocaleString()}/{boss.maxHp.toLocaleString()}
                  </span>
                </div>
                <div className="moba-bar !h-3">
                  <div
                    className="moba-bar-fill"
                    style={{
                      width: `${Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100))}%`,
                      background: 'linear-gradient(90deg,#941a10,#d93c28,#ff724f)',
                    }}
                  />
                  <div
                    className="absolute top-0 bottom-0 right-0 bg-white/80 transition-all duration-100"
                    style={{ width: `${Math.min(100, (boss.shield / Math.max(1, boss.maxHp)) * 100)}%` }}
                  />
                  <div className="absolute top-0 bottom-0 w-[1.5px] bg-black/75 pointer-events-none left-[35%]" />
                  <div className="absolute top-0 bottom-0 w-[1.5px] bg-black/75 pointer-events-none left-[70%]" />
                </div>
              </>
            )}
          </div>
        )}

        {/* Top-Right: Quick Settings + Compact Live Minimap */}
        <div className="flex items-start gap-2 pointer-events-auto">
          <div className="moba-panel px-2 py-1.5 flex flex-col gap-1">
            <div className="text-[10px] font-bold text-[#ffeaad] truncate max-w-[148px]">
              {snap.arenaShortName} • {snap.waveText}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => gameController.togglePerfMode()}
                className={`wx-btn ${snap.perfMode === 'smooth' ? 'wx-btn-gold' : ''} !py-1 !px-1.5 text-[10px]`}
              >
                {snap.perfMode === 'high' ? '⚡Cao' : '⚡Mượt'}
              </button>
              <button
                type="button"
                onClick={() => gameController.toggleAudio()}
                className="wx-btn wx-btn-gold !py-1 !px-1.5 text-[10px]"
              >
                {snap.audioHigh ? '♫To' : '♫Vừa'}
              </button>
              <button
                type="button"
                onClick={() => gameController.leaveMatchToMenu()}
                className="wx-btn !py-1 !px-2 text-[10px]"
              >
                Menu
              </button>
            </div>
          </div>

          <div className="moba-panel p-1">
            <canvas ref={minimapRef} width={108} height={72} className="block bg-[#0a0d12]" />
          </div>
        </div>
      </div>

      {/* Mid-battle Story Banter */}
      <BanterToast banter={snap.banter} />

      {/* Active Skill Aiming Info Pill (shown while holding/dragging a skill) */}
      {aimVis && aimVis.skill && (
        <div className="fixed top-[78px] left-1/2 -translate-x-1/2 z-30 w-[330px] max-w-[82vw] pointer-events-none moba-panel px-3 py-2 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-xs text-[#ffeaad]">
              [{aimVis.skill.key}] {aimVis.skill.name}
            </span>
            <span className="text-[11px] font-mono text-[#7ce3ff]">
              {aimVis.skill.qi} Nội Lực • {aimVis.skill.cd}s
            </span>
          </div>
          <p className="text-[11px] text-[#ddd2bc] m-0 leading-snug line-clamp-2">{aimVis.skill.desc}</p>
        </div>
      )}

      {/* Wild Rift Upper-Right Red Cancel Cast Zone (✕ HỦY CHIÊU) */}
      <div
        ref={cancelZoneRef}
        className={`fixed z-30 flex flex-col items-center justify-center rounded-full border-2 transition-all duration-150 pointer-events-none ${
          aimVis
            ? aimVis.cancelling
              ? 'opacity-100 scale-115 bg-[#9e1616]/90 border-[#ff8585] shadow-[0_0_26px_rgba(255,70,70,0.85)]'
              : 'opacity-95 scale-100 bg-[#2b0c0c]/80 border-[#ff6b6b]/70 shadow-[0_4px_16px_rgba(0,0,0,0.65)]'
            : 'opacity-0 scale-75'
        }`}
        style={{
          width: 68,
          height: 68,
          top: 102,
          right: 'max(30px, calc(env(safe-area-inset-right) + 22px))',
        }}
      >
        <span className="text-lg font-bold leading-none text-[#ffd2d2]">✕</span>
        <span className="text-[9px] font-bold tracking-wider text-[#ffb8b8] mt-0.5">HỦY</span>
      </div>

      {/* ==================== LEFT THUMB: FLOATING ANALOG VIRTUAL JOYSTICK ==================== */}
      <div
        ref={joyZoneRef}
        className="fixed left-0 bottom-0 z-20 pointer-events-auto"
        style={{
          width: '43%',
          height: '72%',
          touchAction: 'none',
          WebkitUserSelect: 'none',
        }}
        onTouchStart={(e) => {
          if (joyTouchRef.current) return;
          const t = e.changedTouches[0];
          const zone = joyZoneRef.current;
          if (!t || !zone) return;
          const zr = zone.getBoundingClientRect();
          const pad = 74;
          const bx = Math.max(pad, Math.min(zr.width - pad, t.clientX - zr.left));
          const by = Math.max(pad, Math.min(zr.height - pad, t.clientY - zr.top));
          joyTouchRef.current = { id: t.identifier, baseX: bx, baseY: by };
          gameController.setTouchJoystick(0, 0, false);
          setJoyVis({ active: true, baseX: bx, baseY: by, knobX: 0, knobY: 0 });
        }}
      >
        {/* Resting or Floating Wuxia Bagua Analog Ring */}
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none transition-opacity duration-150"
          style={{
            width: JOY_MAX_R * 2 + 22,
            height: JOY_MAX_R * 2 + 22,
            left: joyVis ? joyVis.baseX : 'max(96px, calc(env(safe-area-inset-left) + 76px))',
            top: joyVis ? joyVis.baseY : undefined,
            bottom: joyVis ? undefined : 'max(22px, calc(env(safe-area-inset-bottom) + 12px))',
            transform: joyVis ? 'translate(-50%, -50%)' : 'translate(-50%, 0)',
            background: joyVis
              ? 'radial-gradient(circle, rgba(240,196,100,0.16) 0%, rgba(12,16,24,0.72) 72%)'
              : 'radial-gradient(circle, rgba(240,196,100,0.08) 0%, rgba(12,16,24,0.48) 74%)',
            border: joyVis ? '2px solid rgba(245, 204, 112, 0.78)' : '1.5px solid rgba(214, 173, 94, 0.38)',
            boxShadow: joyVis ? '0 0 24px rgba(240,188,88,0.28), inset 0 0 16px rgba(240,196,100,0.15)' : 'none',
          }}
        >
          {/* Subtle Cardinal Compass Ticks */}
          <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-[#f0c464]/55" />
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-[#f0c464]/55" />
          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[#f0c464]/55" />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[#f0c464]/55" />

          {/* Draggable Gold Dragon-Pearl Thumb Knob */}
          <div
            className="absolute left-1/2 top-1/2 w-12 h-12 rounded-full flex items-center justify-center"
            style={{
              transform: `translate(calc(-50% + ${joyVis ? joyVis.knobX : 0}px), calc(-50% + ${joyVis ? joyVis.knobY : 0}px))`,
              background: joyVis
                ? 'radial-gradient(circle at 35% 32%, #fff3c4, #e3ac42 58%, #8c5914 100%)'
                : 'radial-gradient(circle at 35% 32%, rgba(255,240,190,0.75), rgba(204,152,60,0.62) 65%, rgba(92,58,16,0.75) 100%)',
              border: '2px solid #ffe9a8',
              boxShadow: joyVis ? '0 4px 16px rgba(245,190,78,0.65)' : '0 2px 8px rgba(0,0,0,0.55)',
            }}
          >
            <span className="text-sm font-serif font-bold text-[#2b1704] leading-none">☯</span>
          </div>
        </div>
      </div>

      {/* ==================== RIGHT THUMB: WILD RIFT CURVED SKILL & ATTACK CLUSTER ==================== */}
      {hero && (
        <div
          className="fixed z-20 pointer-events-none"
          style={{
            width: 316,
            height: 266,
            right: 'max(18px, calc(env(safe-area-inset-right) + 12px))',
            bottom: 'max(14px, calc(env(safe-area-inset-bottom) + 8px))',
          }}
        >
          {/* 1. ONLY TWO UTILITY SPELLS: ⚡ Tốc Biến & ✦ Hồi Máu (NO Parry / Đỡ Đòn!) */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Tốc Biến"
            className="absolute rounded-full flex flex-col items-center justify-center pointer-events-auto overflow-visible"
            style={{
              width: 54,
              height: 54,
              right: 218,
              bottom: 10,
              touchAction: 'none',
              background: 'radial-gradient(circle at 35% 28%, #332915, #12151e 78%)',
              border:
                aimVis?.isFlash
                  ? '2.5px solid #fff0a6'
                  : '2px solid rgba(242, 206, 114, 0.82)',
              boxShadow: '0 6px 18px rgba(0,0,0,0.72), inset 0 0 10px rgba(255,216,102,0.2)',
            }}
            onTouchStart={(e) => beginSkillOrFlashTouch(e, -2, true, null)}
          >
            <span className="text-lg leading-none">⚡</span>
            <span className="text-[8.5px] font-bold text-[#ffe899] leading-none mt-0.5">Tốc Biến</span>
            {hero.flashCd > 0.05 && (
              <div className="cd-sweep !rounded-full !text-xs">{hero.flashCd.toFixed(1)}</div>
            )}
            {aimVis?.isFlash && (
              <div
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#ffe899]/70 bg-[#ffe899]/10 pointer-events-none"
                style={{ width: MAX_AIM_DRAG * 2 + 18, height: MAX_AIM_DRAG * 2 + 18 }}
              >
                <div
                  className="absolute left-1/2 top-1/2 w-6 h-6 rounded-full bg-[#ffe899] border-2 border-white shadow"
                  style={{
                    transform: `translate(calc(-50% + ${aimVis.dx}px), calc(-50% + ${aimVis.dy}px))`,
                  }}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Hồi Máu"
            className="absolute rounded-full flex flex-col items-center justify-center pointer-events-auto overflow-hidden active:scale-95 transition-transform"
            style={{
              width: 54,
              height: 54,
              right: 208,
              bottom: 78,
              touchAction: 'none',
              background: 'radial-gradient(circle at 35% 28%, #153629, #0e171c 78%)',
              border: '2px solid #52d9a0',
              boxShadow: '0 6px 18px rgba(0,0,0,0.72), inset 0 0 10px rgba(82,217,160,0.22)',
            }}
            onTouchStart={(e) => {
              e.stopPropagation();
              triggerHaptic('tap');
              gameController.triggerTouchHeal();
            }}
            onClick={() => gameController.triggerTouchHeal()}
          >
            <span className="text-base leading-none text-[#7cf5c4]">✦</span>
            <span className="text-[8.5px] font-bold text-[#8cf7cb] leading-none mt-0.5">Hồi Máu</span>
            {hero.healCd > 0.05 && (
              <div className="cd-sweep !rounded-full !text-xs">{Math.ceil(hero.healCd)}</div>
            )}
          </button>

          {/* 2. CURVED 4-SKILL ARC (Q, W, E, R) WITH TAP SMART-CAST & HOLD-DRAG AIMING */}
          {hero.skills.map((sk, idx) => {
            const layout = SKILL_ARC_LAYOUT[idx] || SKILL_ARC_LAYOUT[0];
            const cd = hero.cds[idx] || 0;
            const onCd = cd > 0.05;
            const noQi = hero.qi < sk.qi;
            const isUlt = idx === 3;
            const ultReady = isUlt && !onCd && !noQi;
            const isAimingThis = !!(aimVis && !aimVis.isFlash && aimVis.skillIdx === idx);

            let dynamicShort = sk.short;
            let stageGlow = false;
            if (idx === 0 && hero.id === 'tieu_phong') {
              const st = hero.tpQWindow && hero.tpQWindow > 0 ? hero.tpQStage || 0 : 0;
              dynamicShort = st === 0 ? '1.Kiến Long' : st === 1 ? '2.Song Long' : '3.Hữu Hối';
              stageGlow = st > 0 && !onCd;
            } else if (idx === 0 && hero.id === 'doan_du') {
              const fm = (hero.ddQForm || 0) % 3;
              dynamicShort = fm === 0 ? '1.Đại Kiếm' : fm === 1 ? '2.Tam Kiếm' : '3.Hồi Kiếm';
              stageGlow = !!(hero.stealthTimer && hero.stealthTimer > 0 && !onCd);
            }

            return (
              <div
                key={sk.key}
                role="button"
                tabIndex={0}
                aria-label={`${sk.key} ${sk.name}`}
                className={`absolute rounded-full flex flex-col items-center justify-center pointer-events-auto overflow-visible ${
                  ultReady || stageGlow ? 'ult-glow' : ''
                } ${noQi && !onCd ? 'opacity-65' : ''}`}
                style={{
                  width: layout.size,
                  height: layout.size,
                  right: layout.right,
                  bottom: layout.bottom,
                  touchAction: 'none',
                  background: isUlt
                    ? 'radial-gradient(circle at 35% 28%, #4a2810, #171214 76%)'
                    : 'radial-gradient(circle at 35% 28%, #262c3b, #11151e 76%)',
                  border: isAimingThis
                    ? aimVis?.cancelling
                      ? '3px solid #ff6b6b'
                      : '3px solid #7ef4ff'
                    : isUlt
                      ? '2.5px solid #ffd46b'
                      : '2px solid #d9b262',
                  boxShadow: isUlt
                    ? '0 6px 22px rgba(245,180,58,0.38), inset 0 0 14px rgba(255,204,88,0.25)'
                    : '0 6px 18px rgba(0,0,0,0.75), inset 0 0 10px rgba(217,178,98,0.16)',
                }}
                onTouchStart={(e) => beginSkillOrFlashTouch(e, idx, false, sk)}
              >
                <div className="w-8 h-8 flex items-center justify-center pointer-events-none">
                  <SkillIcon skill={sk} />
                </div>
                <span className="text-[8.5px] font-bold text-[#f7ecd6] truncate max-w-[86%] leading-none">
                  {dynamicShort}
                </span>

                {/* Key Badge (Q/W/E/R) */}
                <span className="absolute -top-1 -left-0.5 px-1.5 py-0.2 rounded-full bg-[#0d1118] border border-[#f0c464]/80 text-[9px] font-mono font-bold text-[#ffe394] leading-tight">
                  {sk.key}
                </span>

                {/* Qi Cost Badge */}
                {sk.qi > 0 && (
                  <span className="absolute -bottom-1 right-0 px-1 rounded-full bg-[#0b1b2b] border border-[#6be0ff]/70 text-[8.5px] font-mono font-bold text-[#9beeff] leading-tight">
                    {sk.qi}
                  </span>
                )}

                {/* Cooldown Sweep */}
                {onCd && (
                  <div className="cd-sweep !rounded-full !text-sm">
                    {cd >= 10 ? Math.ceil(cd) : cd.toFixed(1)}
                  </div>
                )}

                {/* Live Wild Rift Drag-to-Aim Outer Wheel */}
                {isAimingThis && aimVis && (
                  <div
                    className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border pointer-events-none ${
                      aimVis.cancelling
                        ? 'border-[#ff6b6b] bg-[#ff4d4d]/15'
                        : 'border-[#7ef4ff]/80 bg-[#6be8ff]/10'
                    }`}
                    style={{ width: MAX_AIM_DRAG * 2 + 22, height: MAX_AIM_DRAG * 2 + 22 }}
                  >
                    <div
                      className={`absolute left-1/2 top-1/2 w-7 h-7 rounded-full border-2 shadow-lg ${
                        aimVis.cancelling
                          ? 'bg-[#ff5c5c] border-white'
                          : 'bg-[#7ef4ff] border-white'
                      }`}
                      style={{
                        transform: `translate(calc(-50% + ${aimVis.dx}px), calc(-50% + ${aimVis.dy}px))`,
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}

          {/* 3. BIG GOLDEN MARTIAL BASIC ATTACK BUTTON (CORNER ANCHOR) */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Đánh Thường"
            className="absolute rounded-full flex flex-col items-center justify-center pointer-events-auto transition-transform duration-75"
            style={{
              width: 94,
              height: 94,
              right: 10,
              bottom: 8,
              touchAction: 'none',
              transform: attackHeld ? 'scale(0.93)' : 'scale(1)',
              background: attackHeld
                ? 'radial-gradient(circle at 38% 30%, #ffe699, #d4882a 55%, #6e2214 100%)'
                : 'radial-gradient(circle at 38% 30%, #5c2818, #2b130e 66%, #140a09 100%)',
              border: attackHeld ? '3.5px solid #fff4c2' : '3px solid #f5ca69',
              boxShadow: attackHeld
                ? '0 0 28px rgba(255,205,92,0.85), inset 0 0 18px rgba(255,240,180,0.55)'
                : '0 8px 26px rgba(0,0,0,0.85), 0 0 18px rgba(240,184,72,0.28), inset 0 0 16px rgba(245,196,92,0.24)',
            }}
            onTouchStart={(e) => {
              e.stopPropagation();
              const t = e.changedTouches[0];
              if (!t) return;
              attackTouchIdRef.current = t.identifier;
              setAttackHeld(true);
              gameController.setTouchAttackHeld(true);
            }}
          >
            {/* Crossed Wuxia Dragon Blades Emblem */}
            <svg viewBox="0 0 48 48" className="w-11 h-11 pointer-events-none">
              <defs>
                <linearGradient id="wr-atk-gold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fff6d1" />
                  <stop offset="55%" stopColor="#f5c458" />
                  <stop offset="100%" stopColor="#b8741a" />
                </linearGradient>
              </defs>
              <circle cx="24" cy="24" r="19" fill="none" stroke="url(#wr-atk-gold)" strokeWidth="1.3" strokeDasharray="4 3" opacity="0.7" />
              <path
                d="M11 35 L34 10 L38 10 L38 14 L13 37 Z"
                fill="url(#wr-atk-gold)"
              />
              <path
                d="M37 35 L14 10 L10 10 L10 14 L35 37 Z"
                fill="url(#wr-atk-gold)"
                opacity="0.92"
              />
              <rect x="9" y="33" width="7" height="3" rx="1" transform="rotate(-45 12.5 34.5)" fill="#ffe9a8" />
              <rect x="32" y="33" width="7" height="3" rx="1" transform="rotate(45 35.5 34.5)" fill="#ffe9a8" />
            </svg>
            <span
              className={`text-[9.5px] font-bold tracking-wider uppercase leading-none -mt-0.5 ${
                attackHeld ? 'text-[#2b1204]' : 'text-[#ffe6a3]'
              }`}
            >
              Công Kích
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
