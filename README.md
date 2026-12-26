# Thiên Long Bát Bộ — Võ Lâm Huyền Thoại v5.0

Game hành động võ hiệp 2.5D trên trình duyệt lấy cảm hứng từ tiểu thuyết *Thiên Long Bát Bộ* của Kim Dung, xây dựng trên kiến trúc **Vite + TypeScript + React 19 + Tailwind CSS v4 + PixiJS v8 (WebGL)** với hiệu ứng **GPU Bloom & Shockwave** cùng chế độ **Solo PvP Online (WebRTC P2P)** và **2P Chung Máy**.

## Chơi Ngay
- **Link trực tiếp (GitHub Pages):** https://hai0z.github.io/thien-long-bat-bo/

## Điểm Nổi Bật (v5.0)
- **Kiến trúc hiện đại dễ mở rộng:** Tách riêng dữ liệu tướng/cốt truyện, engine chiến đấu, hệ thống AI Boss 3 giai đoạn, mạng P2P Solo PvP, bộ dựng hình WebGL PixiJS v8 và giao diện React + Tailwind CSS.
- **Đồ họa PixiJS v8 WebGL + GPU VFX:** Sàn võ đài lưu cache GPU, ánh sáng động additive, bể 720 hạt GPU, shader `AdvancedBloomFilter` cho tuyệt kỹ/trận pháp và `ShockwaveFilter` uốn cong không gian khi tung chiêu cuối hoặc Hóa Giải hoàn hảo, đồng thời giữ nguyên sprite nhân vật vector sắc nét.
- **Chiến đấu chuẩn LoL, dễ chơi nhưng sâu kỹ năng:** Tự Đánh Thường bật sẵn, chuột phải di chuyển 360°, `Q / W / E / R` phản hồi 0ms (bộ đệm 220ms + hỗ trợ bộ gõ Telex `ư`), `C / Shift` Hóa Giải Phản Đòn, `D / Space` Tốc Biến Hoàn Hảo, `F` Hồi Máu, `1 / 2 / 3` Đổi Tướng. Ẩn vòng đỏ tầm chiêu Boss để tăng độ giằng co thực chiến.
- **4 Tướng Cân Bằng & 5 Đại Boss 3 Giai Đoạn:** Tiêu Phong (*Giáng Long Thập Bát Chưởng*), Đoàn Dự (*Lục Mạch Thần Kiếm & Lăng Ba Vi Bộ*), Hư Trúc (*Thiên Sơn Lục Dương Chưởng & Sinh Tử Phù*), và Cưu Ma Trí (*72 Tuyệt Kỹ Thiếu Lâm & Hỏa Diễm Đao*).
- **Chế độ chơi phong phú:** Cốt Truyện 6 Hồi (Rạp Tiểu Thuyết Điện Ảnh toàn màn hình), Solo PvP 1v1 (Tạo Phòng Online có Mã Phòng / Link Mời hoặc Đấu 2P Chung Máy), Võ Đài Tự Do, Tam Huynh Đệ Liên Chiến, Vô Lượng Sinh Tồn và Đả Thông Kinh Mạch.

## Cấu Trúc Dự Án
```text
src/
├── audio/       # WebAudio synth engine (luôn bật, đàn cổ tranh + 16 âm chiêu thức)
├── data/        # Cấu hình võ đài, 4 tướng, 5 Boss, 72 Tuyệt Kỹ, 6 Hồi cốt truyện
├── engine/      # Combat, skills, Boss AI, physics simulation, PvP WebRTC, GameController
├── renderer/    # PixiJS v8 WebGL renderer, shader Bloom/Shockwave, Donghua VFX, vector rig
├── types/       # Định nghĩa TypeScript chuẩn cho toàn bộ game state
└── ui/          # Màn hình React + Tailwind (Title, StoryTheater, CombatHud, Modals, Result)
```

## Chạy & Phát Triển Tại Máy
```bash
npm install
npm run dev      # Chạy server phát triển Vite (HMR)
npm run build    # Kiểm tra TypeScript (tsc -b) & đóng gói production vào dist/
npm run preview  # Xem trước bản build production
```
