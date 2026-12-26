import type { ReactNode } from 'react';
import { gameController } from '../../engine/GameController';

interface ModalShellProps {
  seal: string;
  title: string;
  qi: number;
  children: ReactNode;
}

export function ModalShell({ seal, title, qi, children }: ModalShellProps) {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/78 backdrop-blur-sm pointer-events-auto cursor-default"
      onClick={(e) => {
        if (e.target === e.currentTarget) gameController.closeModal();
      }}
    >
      <div className="moba-panel w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-[#d6ad5e]/35 flex items-center justify-between gap-3 bg-black/45">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="seal px-2.5 py-0.5 text-xs whitespace-nowrap shrink-0">{seal}</span>
            <h2 className="text-base sm:text-xl font-bold tracking-[0.08em] text-[#ffeaad] m-0 uppercase truncate">
              {title}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono px-2.5 py-1 border border-[#d6ad5e]/45 text-[#ffeaad] whitespace-nowrap">
              Chân Khí: {qi.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={() => gameController.closeModal()}
              className="wx-btn !py-1 !px-3 text-xs whitespace-nowrap"
            >
              ✕ Đóng
            </button>
          </div>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">{children}</div>
      </div>
    </div>
  );
}
