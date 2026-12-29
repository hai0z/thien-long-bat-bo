# Thiên Long Bát Bộ — Bản iOS v2.0 PRO (SwiftUI + Full PixiJS v8 WebGL Engine + Tốc Chiến)

Phiên bản iPhone **v2.0 PRO** kết hợp tầng ứng dụng gốc **SwiftUI + Metal WebGL2 (`WKURLSchemeHandler` chạy offline 100% bundle `WebBundle/`)** với **toàn bộ đồ họa, hiệu ứng rồng vàng, shader Bloom, xương nhân vật đa khớp, âm nhạc Cổ Tranh/Sáo Trúc/Trống Taiko, Phòng Thử Chiêu & Tạo Phòng Online y hệt 100% bản Web**, đi kèm **bộ điều khiển cảm ứng đa chạm chuẩn Tốc Chiến (Wild Rift)** và **rung phản hồi phần cứng CoreHaptics**.

## Tính năng nổi bật

- **Đồ họa & Tính năng 100% giống bản Web (Offline-bundled trong `.ipa`)**:
  - Giữ nguyên 100% engine `PixiJS v8 WebGL`, võ đài 3D giả lập, thời tiết, rồng vàng Hàng Long Thập Bát Chưởng, Lục Mạch Thần Kiếm tàng hình khúc xạ, Đẩu Chuyển Tinh Di PRO MAX của Mộ Dung Bác, Phòng Thử Chiêu Combo, Cốt Truyện 6 Hồi Visual Novel, **Solo 1v1 Đấu Máy** và **Tạo Phòng Online PvP**.
- **Điều khiển cảm ứng đa điểm chuẩn Tốc Chiến (`WildRiftTouchHud`)**:
  - **Tay trái**: Cần di chuyển ảo thả nổi (Floating Analog Joystick 360°), tách kênh `touch.identifier` độc lập hoàn toàn với tay phải.
  - **Tay phải**: Nút **Công Kích** cỡ lớn + vòng cung 4 tuyệt kỹ **`Q / W / E / R`**:
    - **Chạm nhanh**: Tự ngắm thông minh (Smart-Cast).
    - **Giữ & kéo**: Hiện thước ngắm trực tiếp trên mặt đất võ đài theo thời gian thực.
    - **Kéo vào vùng đỏ `✕ HỦY`**: Hủy tung chiêu tức thì kèm rung cảnh báo.
  - **Chỉ giữ 2 bổ trợ chuẩn Tốc Chiến**: `⚡ Tốc Biến` (chạm lướt nhanh hoặc kéo chọn hướng 360°) và `✦ Hồi Máu` — **đã bỏ hoàn toàn nút Đỡ Đòn**.
- **Tích hợp iOS Native**:
  - Khóa màn hình ngang (Landscape), ẩn thanh trạng thái & Home Bar, chống vuốt nhầm mép màn hình (`preferredScreenEdgesDeferringSystemGestures = .all`), âm thanh `AVAudioSession` và đồng bộ tiến trình vĩnh viễn vào `UserDefaults`.

## Cách cài file `.ipa` trực tiếp lên iPhone

1. Tải file **`ThienLongBatBo.ipa`** tại mục **Releases (`ios-latest`)** của repo.
2. Cài lên iPhone bằng **Sideloadly**, **AltStore**, **SideStore**, hoặc **TrollStore**.
