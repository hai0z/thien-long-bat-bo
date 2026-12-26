import { CHAMPIONS } from '../../data/champions';
import { STORY_CHAPTERS } from '../../data/story';
import { gameController } from '../../engine/GameController';
import { getDiff } from '../../engine/save';
import type { SaveData } from '../../types/game';
import { DifficultyBar } from '../components/DifficultyBar';
import { ModalShell } from './ModalShell';

interface StoryModalProps {
  save: SaveData;
}

export function StoryModal({ save }: StoryModalProps) {
  const diff = getDiff(save);

  return (
    <ModalShell seal="CỐT TRUYỆN 6 HỒI" title="Thiên Long Bát Bộ — Hành Trình Võ Lâm" qi={save.qi}>
      <DifficultyBar current={save.difficulty} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {STORY_CHAPTERS.map((c) => {
          const cleared = save.cleared.includes(c.id);
          const heroes = c.party.map((id) => CHAMPIONS[id].name).join(' • ');
          return (
            <div
              key={c.id}
              className={`p-3.5 bg-black/55 border ${
                cleared ? 'border-[#54e0a8]/65' : 'border-[#d6ad5e]/40'
              } flex flex-col justify-between gap-2.5`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="seal px-2 py-0.5 text-[11px]">{c.num}</span>
                  <span className={`text-xs font-mono ${cleared ? 'text-[#6cf5bd]' : 'text-[#ffdf85]'}`}>
                    {cleared ? '✓ Đã Vượt' : `+${Math.round(c.reward * diff.rewardMult)} Chân Khí`}
                  </span>
                </div>
                <div className="font-bold text-sm text-[#fff1d4]">{c.title}</div>
                <div className="text-[11px] text-[#8ce4ff]">
                  Tướng điều khiển: <strong>{heroes}</strong>
                </div>
                <p className="text-xs text-[#cfc3ac] m-0 leading-relaxed">{c.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => gameController.startStoryChapter(c.id)}
                className="wx-btn wx-btn-primary !py-1.5 text-xs w-full"
              >
                ⚔ Khai Chiến {c.num}
              </button>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
}
