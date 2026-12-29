import { gameController } from '../../engine/GameController';
import type { ResultSnapshot } from '../../types/game';

interface ResultOverlayProps {
  result: ResultSnapshot;
}

export function ResultOverlay({ result }: ResultOverlayProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/78 backdrop-blur-sm pointer-events-auto cursor-default">
      <div className="moba-panel max-w-lg w-full p-6 text-center space-y-4">
        <div className="seal px-3 py-1 text-sm mx-auto">{result.seal}</div>
        <h2 className="text-2xl font-bold tracking-[0.1em] text-[#ffeaad] m-0">{result.title}</h2>
        <p className="text-sm text-[#ddd2bc] leading-relaxed m-0">{result.desc}</p>

        <div className="flex flex-wrap justify-center gap-2 text-xs">
          {result.isPvp ? (
            <>
              <span className="px-2.5 py-1 bg-black/60 border border-[#7ce3ff]/45 font-mono text-[#a8ecff]">
                Tỷ số: {result.p1Score} - {result.p2Score}
              </span>
              <span className="px-2.5 py-1 bg-black/60 border border-[#d6ad5e]/45 font-mono text-[#ffdf85]">
                +{result.qiEarned} Chân Khí
              </span>
              <span className="px-2.5 py-1 bg-black/60 border border-white/20 font-mono text-[#d8cbb4]">
                Thời gian: {result.matchTime}s
              </span>
            </>
          ) : (
            <>
              <span className="px-2.5 py-1 bg-black/60 border border-[#ffdf85]/45 font-mono text-[#ffdf85]">
                +{result.qiEarned} Chân Khí
              </span>
              <span className="px-2.5 py-1 bg-black/60 border border-white/20 font-mono text-[#d8cbb4]">
                Hạ gục: {result.kills}
              </span>
              <span className="px-2.5 py-1 bg-black/60 border border-white/20 font-mono text-[#7ce3ff]">
                Sát thương: {result.dmgDealt.toLocaleString()}
              </span>
              <span className="px-2.5 py-1 bg-black/60 border border-white/20 font-mono text-[#d8cbb4]">
                {result.matchTime}s
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          {result.isPvp ? (
            <>
              <button
                type="button"
                onClick={() => gameController.requestPvpRematch()}
                className="wx-btn wx-btn-primary text-xs sm:text-sm"
              >
                {result.pvpMode === 'online' && result.pvpRole === 'guest'
                  ? '⚔ Xin Tái Đấu Ngay!'
                  : '⚔ Tái Đấu Ngay!'}
              </button>
              <button
                type="button"
                onClick={() => {
                  gameController.leaveMatchToMenu();
                  gameController.openPvpModal(
                    result.pvpMode === 'local' ? 'local' : result.pvpMode === 'ai' ? 'ai' : 'host'
                  );
                }}
                className="wx-btn wx-btn-gold text-xs sm:text-sm"
              >
                Phòng Solo PvP
              </button>
            </>
          ) : (
            <>
              {result.victory && result.nextChapterId && (
                <button
                  type="button"
                  onClick={() => gameController.startStoryChapter(result.nextChapterId!)}
                  className="wx-btn wx-btn-primary text-xs sm:text-sm"
                >
                  📜 Chơi Hồi Tiếp Theo ▸
                </button>
              )}
              {result.chapterId ? (
                <button
                  type="button"
                  onClick={() => gameController.startStoryChapter(result.chapterId!)}
                  className="wx-btn wx-btn-gold text-xs sm:text-sm"
                >
                  ↻ Đấu Lại Hồi Này
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => gameController.launchFreeArenaFromCfg()}
                  className="wx-btn wx-btn-primary text-xs sm:text-sm"
                >
                  ↻ Tái Chiến Ngay
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  gameController.startLiveDemo();
                  gameController.openModal('meridian');
                }}
                className="wx-btn text-xs sm:text-sm"
              >
                ✦ Nâng Kinh Mạch
              </button>
            </>
          )}

          <button type="button" onClick={() => gameController.leaveMatchToMenu()} className="wx-btn text-xs sm:text-sm">
            Về Màn Hình Chính
          </button>
        </div>
      </div>
    </div>
  );
}
