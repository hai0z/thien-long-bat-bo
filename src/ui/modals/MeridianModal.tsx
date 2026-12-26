import { MERIDIANS } from '../../data/champions';
import { gameController } from '../../engine/GameController';
import type { SaveData } from '../../types/game';
import { ModalShell } from './ModalShell';

interface MeridianModalProps {
  save: SaveData;
}

export function MeridianModal({ save }: MeridianModalProps) {
  return (
    <ModalShell seal="ĐẢ THÔNG KINH MẠCH" title="Tu Luyện Nội Công Vĩnh Viễn" qi={save.qi}>
      <p className="text-xs sm:text-sm text-[#ddd2bc] m-0">
        Dùng <strong>Chân Khí</strong> nhận được sau mỗi trận để đả thông Kỳ Kinh Bát Mạch — tăng vĩnh viễn sức mạnh cho
        toàn bộ Tướng!
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {MERIDIANS.map((m) => {
          const lv = save.meridians[m.id] || 0;
          const cost = m.base + lv * m.step;
          const maxed = lv >= m.maxLv;
          const canBuy = !maxed && save.qi >= cost;
          return (
            <div key={m.id} className="p-4 bg-black/55 border border-[#d6ad5e]/40 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#ffeaad]">
                    <span className="seal px-1.5 py-0.5 text-xs mr-1.5">{m.hanzi}</span>
                    {m.name}
                  </span>
                  <span className="text-xs font-mono text-[#7ce3ff]">
                    Tầng {lv}/{m.maxLv}
                  </span>
                </div>
                <p className="text-xs text-[#d6cab4] m-0">{m.desc}</p>
              </div>
              <button
                type="button"
                disabled={!canBuy}
                onClick={() => gameController.upgradeMeridian(m.id)}
                className={`wx-btn ${maxed ? '' : 'wx-btn-gold'} !py-1.5 text-xs w-full`}
              >
                {maxed ? '★ Đã Viên Mãn' : `✦ Đả Thông (${cost} Chân Khí)`}
              </button>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
}
