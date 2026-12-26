import { useEffect, useRef } from 'react';
import { CHAMPIONS } from '../../data/champions';
import { gameController } from '../../engine/GameController';
import { drawVNBackdrop } from '../../renderer/wuxiaRig';
import type { UiSnapshot } from '../../types/game';
import { PortraitCanvas } from '../components/PortraitCanvas';

interface StoryTheaterProps {
  cutscene: NonNullable<UiSnapshot['cutscene']>;
}

const MOOD_LABELS: Record<string, string> = {
  calm: '✦ Bầu không khí trầm lắng',
  tense: '⚡ Sát khí nổi lên!',
  fierce: '🔥 Kiếm bạt nỗ trương!',
  epic: '★ Trận chiến kinh thiên!',
  solemn: '☯ Giờ khắc định mệnh',
};

export function StoryTheater({ cutscene }: StoryTheaterProps) {
  const bgRef = useRef<HTMLCanvasElement | null>(null);
  const { step, arenaId, chapterNum, sceneTag, stepIdx, totalSteps, shownText, finishedTyping } = cutscene;

  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      if (bgRef.current) {
        drawVNBackdrop(bgRef.current, arenaId, (now - t0) * 0.001);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [arenaId]);

  const leftDef = step.left ? CHAMPIONS[step.left] : null;
  const rightDef = step.right ? CHAMPIONS[step.right] : null;
  const leftSpeaking = step.side === 'left';
  const rightSpeaking = step.side === 'right';
  const showChoices = finishedTyping && step.choices && step.choices.length > 0;

  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-between overflow-hidden pointer-events-auto cursor-default bg-[#06070a] w-full h-full">
      <canvas ref={bgRef} className="absolute inset-0 w-full h-full block" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,8,12,0.72) 0%, rgba(6,8,12,0.12) 34%, rgba(6,8,12,0.38) 65%, rgba(5,6,10,0.96) 100%)',
        }}
      />

      {/* Top Scene Location Bar */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-4">
        <div className="flex items-center gap-2.5">
          <span className="seal px-2.5 py-1 text-xs">{chapterNum}</span>
          <span
            className="text-xs sm:text-sm font-bold tracking-[0.14em] text-[#ffe9ae] uppercase"
            style={{ textShadow: '0 2px 10px #000' }}
          >
            {sceneTag}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono px-2 py-0.5 bg-black/65 border border-[#d6ad5e]/40 text-[#ffe39c]">
            {stepIdx + 1}/{totalSteps}
          </span>
          <button type="button" onClick={() => gameController.skipCutscene()} className="wx-btn !py-1 !px-3 text-xs">
            Vào Trận Ngay ⏭
          </button>
        </div>
      </div>

      {/* Center Dual Expressive Character Portraits Stage */}
      <div className="relative z-10 flex-1 flex items-end justify-between max-w-5xl w-full mx-auto px-4 sm:px-10 pb-3 pointer-events-none">
        <div
          className="flex flex-col items-center transition-all duration-300 origin-bottom"
          style={{
            opacity: leftDef ? (leftSpeaking ? 1 : 0.45) : 0,
            transform: leftSpeaking ? 'scale(1.04) translateY(-4px)' : 'scale(0.95)',
            filter: leftSpeaking ? 'drop-shadow(0 0 22px rgba(255,212,110,0.45))' : 'brightness(0.7)',
          }}
        >
          {step.left && (
            <>
              <PortraitCanvas
                charId={step.left}
                mood={leftSpeaking && step.mood === 'fierce' ? 'fierce' : 'heroic'}
                width={280}
                height={270}
                className="w-[180px] sm:w-[250px] h-auto drop-shadow-[0_14px_26px_rgba(0,0,0,0.85)]"
              />
              {leftDef && (
                <span className="px-3 py-0.5 -mt-1 mb-1 bg-black/85 border border-[#d6ad5e]/60 text-xs font-bold text-[#ffeaad] tracking-wider">
                  {leftDef.name}
                </span>
              )}
            </>
          )}
        </div>

        <div
          className="flex flex-col items-center transition-all duration-300 origin-bottom"
          style={{
            opacity: rightDef ? (rightSpeaking ? 1 : 0.45) : 0,
            transform: rightSpeaking ? 'scale(1.04) translateY(-4px)' : 'scale(0.95)',
            filter: rightSpeaking ? 'drop-shadow(0 0 22px rgba(255,112,72,0.45))' : 'brightness(0.7)',
          }}
        >
          {step.right && (
            <>
              <PortraitCanvas
                charId={step.right}
                mood="right"
                width={280}
                height={270}
                className="w-[180px] sm:w-[250px] h-auto drop-shadow-[0_14px_26px_rgba(0,0,0,0.85)]"
              />
              {rightDef && (
                <span className="px-3 py-0.5 -mt-1 mb-1 bg-black/85 border border-[#ff7a5c]/60 text-xs font-bold text-[#ffd2b8] tracking-wider">
                  {rightDef.name}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom Lacquer Dialogue Box */}
      <div className="relative z-20 pb-5 px-4 sm:px-10">
        <div
          className="moba-panel max-w-4xl w-full mx-auto p-4 sm:p-5 space-y-2.5"
          style={{ borderTop: '2px solid #f0c464' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-base sm:text-lg text-[#ffeaad] tracking-wide">{step.speaker}</span>
              {step.role && <span className="text-xs text-[#9ed4f5] truncate">{step.role}</span>}
            </div>
            {step.mood && MOOD_LABELS[step.mood] && (
              <div className="text-[11px] font-mono text-[#f0c464]/90 hidden sm:inline">{MOOD_LABELS[step.mood]}</div>
            )}
          </div>

          <p
            onClick={() => gameController.advanceCutscene()}
            className="text-sm sm:text-base text-[#f6efe0] leading-relaxed m-0 min-h-[60px] cursor-pointer"
          >
            {shownText}
            {!finishedTyping && <span className="inline-block w-2 h-4 ml-1 bg-[#f0c464] animate-pulse align-middle" />}
          </p>

          {showChoices ? (
            <div className="space-y-2 pt-1">
              {step.choices!.map((ch, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => gameController.chooseCutsceneOption(ch.bonus)}
                  className={`wx-btn ${idx === 0 ? 'wx-btn-primary' : 'wx-btn-gold'} w-full !justify-start text-xs sm:text-sm !py-2.5 !px-4`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-[#9ea7b8]">Nhấn Space / Enter hoặc Click lời thoại để tiếp tục</span>
              <button
                type="button"
                onClick={() => gameController.advanceCutscene()}
                className="wx-btn wx-btn-primary !py-1.5 !px-5 text-xs sm:text-sm"
              >
                {finishedTyping ? 'Tiếp Tục ▸' : 'Hiện Hết ▸'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
