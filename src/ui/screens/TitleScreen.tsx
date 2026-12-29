import { PortraitGallery } from '../components/PortraitGallery';
import { gameController } from '../../engine/GameController';
import { isMobileTouchDevice } from '../../engine/nativeBridge';
import type { UiSnapshot } from '../../types/game';

interface TitleScreenProps {
  snap: UiSnapshot;
}

export function TitleScreen({ snap }: TitleScreenProps) {
  const isTouch = isMobileTouchDevice();

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 pointer-events-auto cursor-default"
      style={{
        background: 'radial-gradient(circle at 72% 48%, rgba(10,12,18,0.22), rgba(7,9,13,0.9) 72%)',
        paddingLeft: 'max(20px, calc(env(safe-area-inset-left) + 16px))',
        paddingRight: 'max(20px, calc(env(safe-area-inset-right) + 16px))',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="seal px-2.5 py-1 text-xs">天龍八部 v6.4 PRO</span>
          <span className="text-xs tracking-[0.2em] text-[#f0c766] uppercase hidden sm:inline">
            Mộ Dung Bác Hoán Vị &amp; Lý Thu Thủy Lăng Kính • 10 Đại Cao Thủ
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <span className="text-xs font-mono px-2.5 py-1 bg-black/65 border border-[#d6ad5e]/45 text-[#ffeaad]">
            Chân Khí: {snap.save.qi.toLocaleString()}
          </span>
          <button
            type="button"
            onClick={() => gameController.togglePerfMode()}
            className={`wx-btn ${snap.perfMode === 'smooth' ? 'wx-btn-gold' : ''} !py-1.5 !px-3 text-xs`}
            title="Chuyển giữa Đồ Họa Cao (WebGL Bloom) và Mượt (Siêu Nhẹ, tối đa FPS)"
          >
            {snap.perfMode === 'high' ? '⚡ Đồ Họa: Cao' : '⚡ Đồ Họa: Mượt'}
          </button>
          <button
            type="button"
            onClick={() => gameController.toggleAudio()}
            className="wx-btn wx-btn-gold !py-1.5 !px-3 text-xs"
            title="Âm thanh cổ trang luôn bật — bấm để đổi To / Vừa"
          >
            {snap.audioHigh ? '♫ Âm Thanh: To' : '♫ Âm Thanh: Vừa'}
          </button>
        </div>
      </div>

      <div className="max-w-2xl space-y-4 my-auto">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="seal px-2 py-0.5 text-xs">MỚI • MỘ DUNG BÁC HOÁN VỊ &amp; LÝ THU THỦY LĂNG KÍNH</span>
            <span className="text-xs text-[#7ce3ff] tracking-widest font-bold">
              CHUẨN MÁU &amp; SÁT THƯƠNG • KHÁNG CHUỖI CHOÁNG • P1=P2 CÔNG BẰNG
            </span>
          </div>
          <h1
            className="text-4xl sm:text-6xl font-bold tracking-[0.1em] text-[#fff5df] m-0 leading-none"
            style={{ textShadow: '0 6px 34px rgba(0,0,0,0.95), 0 0 38px rgba(240,180,68,0.4)' }}
          >
            THIÊN LONG
            <br />
            BÁT BỘ
          </h1>
          <div className="text-sm sm:text-lg tracking-[0.22em] text-[#f0c464] uppercase font-bold">
            Võ Lâm Huyền Thoại • Luận Kiếm Đỉnh Cao
          </div>
          <p className="text-xs sm:text-sm text-[#e0d5be] leading-relaxed m-0 pt-1">
            <strong>Mộ Dung Bác, Tiêu Viễn Sơn, Thiên Sơn Đồng Lão và Lý Thu Thủy</strong> đã có mặt tại Võ Đài.
            Chọn một cao thủ để thử từng chiêu và xem cách phối hợp trước khi vào trận.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => gameController.openModal('story')}
            className="wx-btn wx-btn-primary text-sm sm:text-base !px-5 !py-2.5"
          >
            📜 CỐT TRUYỆN 6 HỒI
          </button>
          <button
            type="button"
            onClick={() => gameController.openPvpModal(isTouch ? 'ai' : 'host')}
            className="wx-btn !border-[#6be8ff] !bg-gradient-to-b !from-[#164b7a] !to-[#0c2642] !text-[#e8f8ff] text-sm sm:text-base !px-5 !py-2.5"
            style={{ boxShadow: '0 8px 24px rgba(32,140,220,0.38)' }}
          >
            ⚔ SOLO 1v1 (Online &amp; Đấu Máy)
          </button>
          <button
            type="button"
            onClick={() => gameController.openModal('arena')}
            className="wx-btn wx-btn-gold text-sm sm:text-base !px-4 !py-2.5"
          >
            ☯ Võ Đài Tự Do
          </button>
          <button
            type="button"
            onClick={() => gameController.openModal('meridian')}
            className="wx-btn text-sm !px-4 !py-2.5"
          >
            ✦ Kinh Mạch
          </button>
          <PortraitGallery />
        </div>

        {isTouch ? (
          <div className="moba-panel p-3 text-xs text-[#dfd3bc] grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 max-w-xl">
            <div>
              <strong className="text-[#7ee8ff]">Joystick Trái 360°</strong> Di chuyển mượt
            </div>
            <div>
              <strong className="text-[#6cf5bd]">Nút Công Kích</strong> Khoá &amp; đánh thường
            </div>
            <div>
              <strong className="text-[#ffe28a]">Q • W • E • R</strong> Chạm hoặc Kéo ngắm
            </div>
            <div>
              <strong className="text-[#ff8f8f]">Kéo lên ✕ HỦY</strong> Huỷ tung chiêu
            </div>
            <div>
              <strong className="text-[#ffe28a]">⚡ Tốc Biến</strong> Lướt né sát đòn (+40% ST)
            </div>
            <div>
              <strong className="text-[#7cf5c4]">✦ Hồi Máu</strong> Hồi phục &amp; Tăng tốc
            </div>
          </div>
        ) : (
          <div className="moba-panel p-3 text-xs text-[#dfd3bc] grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 max-w-xl">
            <div>
              <strong className="text-[#7ee8ff]">Chuột Phải / Mũi Tên</strong> Di chuyển
            </div>
            <div>
              <strong className="text-[#6cf5bd]">Tự Đánh Thường</strong> Bật sẵn (cực nhàn!)
            </div>
            <div>
              <strong className="text-[#ffe28a]">Q • W • E • R</strong> Tuyệt học (0ms trễ)
            </div>
            <div>
              <strong className="text-[#ffe28a]">D / Space</strong> Tốc Biến Hoàn Hảo
            </div>
            <div>
              <strong className="text-[#7cf5c4]">F</strong> Hồi Máu &amp; Tăng Tốc
            </div>
            <div>
              <strong className="text-[#ffbe85]">1 / 2 / 3</strong> Đổi Tướng Tam Huynh Đệ
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-[#cfc2aa]/85">
        <span>
          Đấu trường PixiJS WebGL trực tiếp: <strong>Tiêu Phong</strong> vs{' '}
          <strong>Cưu Ma Trí (72 Tuyệt Kỹ Thiếu Lâm)</strong>
        </span>
        <span className="hidden sm:inline">
          Bí kíp: Canh đúng khoảnh khắc Boss tụ khí để bấm ⚡ Tốc Biến Hoàn Hảo (+40% ST)!
        </span>
      </div>
    </div>
  );
}
