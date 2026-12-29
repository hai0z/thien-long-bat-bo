import { useEffect, useRef, useState } from 'react';
import { gameController } from '../../engine/GameController';
import { isMobileTouchDevice } from '../../engine/nativeBridge';
import type { SkillDef, UiSnapshot } from '../../types/game';
import { BanterToast } from '../components/AnnouncerBanner';
import { PortraitCanvas } from '../components/PortraitCanvas';
import { SkillIcon } from '../components/SkillIcon';
import { WildRiftTouchHud } from './WildRiftTouchHud';

interface CombatHudProps {
  snap: UiSnapshot;
  onBindMinimap: (el: HTMLCanvasElement | null) => void;
}

export function CombatHud({ snap, onBindMinimap }: CombatHudProps) {
  const isTouch = isMobileTouchDevice();
  if (isTouch) {
    return <WildRiftTouchHud snap={snap} onBindMinimap={onBindMinimap} />;
  }

  return <DesktopCombatHud snap={snap} onBindMinimap={onBindMinimap} />;
}

function DesktopCombatHud({ snap, onBindMinimap }: CombatHudProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredSkill, setHoveredSkill] = useState<SkillDef | null>(null);

  useEffect(() => {
    onBindMinimap(minimapRef.current);
    return () => onBindMinimap(null);
  }, [onBindMinimap]);

  const hero = snap.player;
  const boss = snap.boss;
  const pvp = snap.pvpHud;

  const hpPct = hero ? Math.max(0, Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100)) : 0;
  const shPct = hero ? Math.min(100, (hero.shield / Math.max(1, hero.maxHp)) * 100) : 0;
  const qiPct = hero ? Math.max(0, Math.min(100, (hero.qi / Math.max(1, hero.maxQi)) * 100)) : 0;

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-3 pointer-events-none">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2 w-full">
        {/* Top-Left: Stage, Wave, Controls */}
        <div className="moba-panel px-3 py-2 flex items-center gap-3 pointer-events-auto">
          <div>
            <div className="text-xs font-bold tracking-wider text-[#ffeaad] uppercase whitespace-nowrap">
              {snap.arenaShortName} • {snap.diffName}
            </div>
            <div className="text-[11px] text-[#9eb4cc]">
              {snap.waveText} • Địch: {snap.enemiesCount} • Hạ gục: {snap.kills} •{' '}
              <span className="font-mono text-[#7cf5c4]">{snap.fps} FPS</span>
            </div>
          </div>
          <div className="flex items-center gap-1 border-l border-white/15 pl-2">
            <button
              type="button"
              onClick={() => gameController.togglePerfMode()}
              className={`wx-btn ${snap.perfMode === 'smooth' ? 'wx-btn-gold' : ''} !py-1 !px-2 text-[11px]`}
              title="Đổi chế độ đồ họa Cao (Bloom) / Mượt (Tối đa FPS)"
            >
              {snap.perfMode === 'high' ? '⚡ Cao' : '⚡ Mượt'}
            </button>
            <button
              type="button"
              onClick={() => gameController.toggleAudio()}
              className="wx-btn wx-btn-gold !py-1 !px-2 text-[11px]"
              title="Âm thanh luôn bật — bấm để đổi To / Vừa"
            >
              {snap.audioHigh ? '♫ To' : '♫ Vừa'}
            </button>
            <button
              type="button"
              onClick={() => gameController.toggleAutoAttack()}
              className={`wx-btn ${snap.autoAttackOn ? 'wx-btn-gold' : ''} !py-1 !px-2 text-[11px]`}
              title="Tự Động Đánh Thường (Bật sẵn)"
            >
              {snap.autoAttackOn ? 'Tự Đánh: Bật' : 'Tự Đánh: Tắt'}
            </button>
            <button
              type="button"
              onClick={() => gameController.leaveMatchToMenu()}
              className="wx-btn !py-1 !px-2.5 text-[11px]"
            >
              Menu
            </button>
          </div>
        </div>

        {/* Top-Center: Giant 3-Phase Boss Health Bar OR Live 1v1 PvP Scoreboard */}
        {pvp ? (
          <div className="moba-panel px-4 py-2 w-[48%] max-w-[560px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#184f82] border border-[#7ce3ff] text-white">
                  P1
                </span>
                <span className="font-bold text-xs sm:text-sm text-[#a8ecff] truncate">{pvp.p1Name}</span>
              </div>
              <div className="flex flex-col items-center shrink-0 px-2">
                <span className="text-base sm:text-lg font-mono font-bold text-[#ffe28a] leading-none">
                  {pvp.p1Score} - {pvp.p2Score}
                </span>
                <span className="text-[10px] font-mono text-[#c8bba4]">
                  HIỆP {pvp.round} / BO{pvp.bestOf} •{' '}
                  {pvp.mode === 'local' ? 'CHUNG MÁY' : pvp.mode === 'ai' ? 'ĐẤU MÁY' : `${pvp.pingMs}ms`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-xs sm:text-sm text-[#ffaa94] truncate">{pvp.p2Name}</span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#8c2018] border border-[#ff9d80] text-white">
                  P2
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`moba-panel px-4 py-2 w-[48%] max-w-[580px] transition-opacity duration-300 ${
              boss ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {boss && (
              <>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                    <span className="seal px-1.5 py-0.5 text-xs shrink-0">{boss.seal}</span>
                    <span className="font-bold text-xs sm:text-sm text-[#fff1d4] whitespace-nowrap">{boss.name}</span>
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
                  <span className="text-[11px] font-bold text-[#ffad66] truncate">{boss.artTag}</span>
                  <span className="text-xs font-mono font-bold text-[#ff8674] shrink-0">
                    {boss.hp.toLocaleString()}/{boss.maxHp.toLocaleString()}
                  </span>
                </div>
                <div className="moba-bar !h-3.5">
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

        {/* Top-Right: Live Minimap */}
        <div className="moba-panel p-1.5 pointer-events-auto hidden sm:block">
          <canvas ref={minimapRef} width={144} height={96} className="block bg-[#0a0d12]" />
          <div className="text-[10px] text-center text-[#b8ab92] mt-0.5 font-mono">Bản Đồ Võ Đài</div>
        </div>
      </div>

      {/* Mid-battle Story Banter */}
      <BanterToast banter={snap.banter} />

      {/* Floating Skill Tooltip */}
      {hoveredSkill && (
        <div className="fixed bottom-[152px] left-1/2 -translate-x-1/2 z-30 w-[340px] max-w-[92vw] pointer-events-none moba-panel p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-sm text-[#ffeaad]">
              [{hoveredSkill.key}] {hoveredSkill.name}
            </span>
            <span className="text-xs font-mono text-[#7ce3ff]">
              {hoveredSkill.qi} Nội Lực • {hoveredSkill.cd}s
            </span>
          </div>
          <p className="text-xs text-[#ddd2bc] m-0 leading-relaxed">{hoveredSkill.desc}</p>
        </div>
      )}

      {/* BOTTOM CENTER: LoL CHAMPION ACTION BAR */}
      {hero && (
        <div className="flex flex-col items-center w-full gap-1">
          {hero.passiveText && (
            <div className="px-3 py-0.5 bg-black/70 border border-[#d6ad5e]/35 text-[11px] text-[#ffe8ad] max-w-[92vw] truncate">
              {hero.passiveText}
            </div>
          )}

          <div className="moba-panel px-3 py-2.5 flex items-center gap-3 pointer-events-auto max-w-full">
            {/* Champion Medallion & Tag-Team Switcher */}
            <div className="flex flex-col items-center gap-1 shrink-0">
              <div
                className={`relative w-14 h-14 rounded-full border-2 flex items-center justify-center bg-gradient-to-b from-[#2b2218] to-[#110e0c] shadow-lg overflow-hidden ${
                  hero.stealthTimer && hero.stealthTimer > 0
                    ? 'border-[#64ebff] shadow-[0_0_14px_rgba(100,235,255,0.65)]'
                    : hero.dragonRageTimer && hero.dragonRageTimer > 0
                      ? 'border-[#ff9d2e] shadow-[0_0_14px_rgba(255,157,46,0.7)]'
                      : 'border-[#f0c464]'
                }`}
              >
                <PortraitCanvas charId={hero.id} width={64} height={64} className="w-full h-full block" />
                {hero.id === 'cuu_ma_tri' && (
                  <span className="absolute bottom-0 right-0 px-1.5 bg-[#0d1016] border border-[#f0c464] text-[10px] font-mono font-bold text-[#ffe28a] rounded-full">
                    {hero.shaolinCount % 3}/3
                  </span>
                )}
                {hero.id === 'mo_dung_phuc' && (
                  <span className="absolute bottom-0 right-0 px-1.5 bg-[#0d1016] border border-[#8ea8ff] text-[10px] font-mono font-bold text-[#dce8ff] rounded-full">
                    ✦{hero.starStacks}/3
                  </span>
                )}
                {hero.id === 'doan_du' && (
                  <span
                    className={`absolute bottom-0 right-0 px-1.5 bg-[#0d1016] border text-[10px] font-mono font-bold rounded-full ${
                      hero.stealthTimer && hero.stealthTimer > 0
                        ? 'border-[#64ebff] text-[#8cf8ff]'
                        : 'border-[#52d4ff]/70 text-[#b4f2ff]'
                    }`}
                  >
                    {hero.stealthTimer && hero.stealthTimer > 0 ? '☯ẨN' : `Q${((hero.ddQForm || 0) % 3) + 1}`}
                  </span>
                )}
                {hero.id === 'tieu_phong' && ((hero.tpQWindow && hero.tpQWindow > 0 && hero.tpQStage) || (hero.dragonRageTimer && hero.dragonRageTimer > 0)) ? (
                  <span className="absolute bottom-0 right-0 px-1.5 bg-[#291208] border border-[#ffbe3b] text-[10px] font-mono font-bold text-[#ffe578] rounded-full">
                    {hero.tpQWindow && hero.tpQWindow > 0 && hero.tpQStage ? `Q${hero.tpQStage + 1}` : '🔥'}
                  </span>
                ) : null}
              </div>
              <div className="text-[11px] font-bold text-[#ffeaad] leading-none">{hero.name}</div>
              {snap.party.length > 1 && (
                <div className="flex items-center gap-1">
                  {snap.party.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={m.dead}
                      onClick={() => gameController.switchHero(idx)}
                      title={`Phím ${idx + 1}: Đổi sang ${m.name}`}
                      className={`px-1.5 py-0.5 text-[10px] font-bold border cursor-pointer ${
                        m.active
                          ? 'border-[#ffe28a] bg-[#b53020] text-white'
                          : m.dead
                            ? 'border-white/10 bg-black/40 text-white/30 cursor-not-allowed'
                            : 'border-white/25 bg-black/60 text-[#d8cbb4] hover:border-[#f0c464]'
                      }`}
                    >
                      {idx + 1}.{m.seal}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Skills Q/W/E/R + Summoners D/F + HP/Qi Bars */}
            <div className="space-y-2 min-w-0">
              <div className="flex items-end gap-1.5 sm:gap-2">
                {hero.skills.map((sk, idx) => {
                  const cd = hero.cds[idx] || 0;
                  const onCd = cd > 0.05;
                  const noQi = hero.qi < sk.qi;
                  const ultReady = idx === 3 && !onCd && !noQi;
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
                    <button
                      key={sk.key}
                      type="button"
                      onClick={() => gameController.triggerHudSkill(idx)}
                      onMouseEnter={() => {
                        gameController.setHoverSkill(idx);
                        setHoveredSkill(sk);
                      }}
                      onMouseLeave={() => {
                        gameController.setHoverSkill(-1);
                        setHoveredSkill(null);
                      }}
                      className={`lol-skill ${idx === 3 ? 'is-ult' : ''} ${ultReady || stageGlow ? 'ult-glow' : ''} ${
                        noQi && !onCd ? 'opacity-65' : ''
                      }`}
                    >
                      <SkillIcon skill={sk} />
                      <span className="text-[9px] font-bold text-[#f4ead5] truncate max-w-[92%] mt-0.5">
                        {dynamicShort}
                      </span>
                      <span className="key-badge">{sk.key}</span>
                      {sk.qi > 0 && <span className="cost-badge">{sk.qi}</span>}
                      {onCd && <div className="cd-sweep">{cd >= 10 ? Math.ceil(cd) : cd.toFixed(1)}</div>}
                    </button>
                  );
                })}

                <div className="w-px h-10 bg-white/15 mx-0.5" />

                <button
                  type="button"
                  onClick={() => gameController.queuePlayerAction('flash', 0)}
                  className="lol-skill summoner"
                  title="Tốc Biến Khinh Công (D hoặc Space): Lướt tức thì về hướng chuột — né sát đòn kích hoạt TỐC BIẾN HOÀN HẢO!"
                >
                  <span className="text-base leading-none">⚡</span>
                  <span className="text-[9px] font-bold text-[#ffe899]">Tốc Biến</span>
                  <span className="key-badge">D</span>
                  {hero.flashCd > 0.05 && <div className="cd-sweep">{hero.flashCd.toFixed(1)}</div>}
                </button>

                <button
                  type="button"
                  onClick={() => gameController.queuePlayerAction('heal', 0)}
                  className="lol-skill summoner !border-[#52d9a0]"
                  title={
                    pvp
                      ? 'Hồi Phục Chân Khí (F): Hồi ngay 20% Máu (Solo PvP) + 35 Nội Lực & Tăng Tốc Chạy!'
                      : 'Hồi Phục Chân Khí (F): Hồi ngay 28% Máu + 35 Nội Lực & Tăng Tốc Chạy!'
                  }
                >
                  <span className="text-base leading-none text-[#7cf5c4]">✦</span>
                  <span className="text-[9px] font-bold text-[#8cf7cb]">Hồi Máu</span>
                  <span className="key-badge">F</span>
                  {hero.healCd > 0.05 && <div className="cd-sweep">{Math.ceil(hero.healCd)}</div>}
                </button>
              </div>

              {/* HP + Shield & Qi Bars */}
              <div className="space-y-1">
                <div className="moba-bar">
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
                    className="absolute inset-0 flex items-center justify-center text-[11px] font-mono font-bold text-white"
                    style={{ textShadow: '0 1px 3px #000' }}
                  >
                    {hero.hp} / {hero.maxHp}
                    {hero.shield > 0 ? ` (+${hero.shield} Giáp)` : ''}
                  </div>
                </div>
                <div className="moba-bar !h-3">
                  <div
                    className="moba-bar-fill"
                    style={{
                      width: `${qiPct}%`,
                      background: 'linear-gradient(90deg,#1c5c94,#3d9ee6,#7ce0ff)',
                    }}
                  />
                  <div
                    className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-bold text-white"
                    style={{ textShadow: '0 1px 3px #000' }}
                  >
                    Nội Lực: {hero.qi} / {hero.maxQi}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
