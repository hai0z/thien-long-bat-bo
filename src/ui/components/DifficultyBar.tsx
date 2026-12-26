import { DIFFICULTIES } from '../../data/champions';
import { gameController } from '../../engine/GameController';
import type { DifficultyId } from '../../types/game';

interface DifficultyBarProps {
  current: DifficultyId;
}

export function DifficultyBar({ current }: DifficultyBarProps) {
  return (
    <div className="px-3 py-2 bg-black/45 border border-[#d6ad5e]/35 flex flex-col sm:flex-row sm:items-center gap-2">
      <div className="shrink-0">
        <span className="text-xs font-bold text-[#f0c464] uppercase tracking-wider">⚡ Độ Khó</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 flex-1">
        {Object.values(DIFFICULTIES).map((d) => {
          const active = current === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => gameController.setDifficulty(d.id)}
              title={d.desc}
              className={`px-2.5 py-1.5 text-left border cursor-pointer transition ${
                active ? 'border-[#ffcf5c] bg-[#b53020]/35' : 'border-white/15 bg-black/55 hover:border-[#d6ad5e]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-xs text-[#fff2d6]">{d.name}</span>
                <span className={`text-[10px] font-mono truncate ${active ? 'text-[#ffe48a]' : 'text-[#9eb4cc]'}`}>
                  {d.tag}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
