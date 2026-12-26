import type { AnnouncerState, BanterState } from '../../types/game';
import { PortraitCanvas } from './PortraitCanvas';

export function AnnouncerBanner({ announcer }: { announcer: AnnouncerState }) {
  return (
    <div
      className={`fixed top-[14%] left-1/2 -translate-x-1/2 z-40 pointer-events-none text-center transition-all duration-300 ${
        announcer.visible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
      }`}
    >
      <div className="px-6 py-2.5 bg-gradient-to-r from-transparent via-[#0d1017]/92 to-transparent border-y border-[#f0c766]/75">
        <div className="text-[11px] tracking-[0.28em] text-[#f0c766] uppercase font-bold">{announcer.sub}</div>
        <div
          className="text-lg sm:text-2xl font-bold tracking-[0.1em] text-[#fff6e2] whitespace-nowrap"
          style={{ textShadow: '0 2px 22px rgba(235,84,42,0.9)' }}
        >
          {announcer.title}
        </div>
        {announcer.quote && <div className="text-xs italic text-[#dfd2b8] mt-0.5">{announcer.quote}</div>}
      </div>
    </div>
  );
}

export function BanterToast({ banter }: { banter: BanterState }) {
  if (!banter.visible) return null;
  return (
    <div className="self-start mt-2 max-w-md moba-panel px-3 py-2 flex items-center gap-2.5 border-l-4 border-l-[#ff9d3b] pointer-events-none transition-opacity duration-300">
      <PortraitCanvas
        charId={banter.charId}
        mood="fierce"
        width={52}
        height={52}
        className="w-11 h-11 rounded border border-[#f0c464]/60 bg-black/60 shrink-0"
      />
      <div className="min-w-0">
        <div className="text-[11px] font-bold text-[#ffcf66] uppercase tracking-wider">{banter.speaker}</div>
        <div className="text-xs text-[#f2e8d4] leading-snug">{banter.text}</div>
      </div>
    </div>
  );
}
