# Thiên Long Bát Bộ — Bản iOS Native (SwiftUI + SpriteKit)

Phiên bản native 100% Swift viết bằng **SwiftUI + SpriteKit (60–120 FPS ProMotion)**, thiết kế màn hình ngang (Landscape) với **bộ điều khiển cảm ứng đa chạm chuẩn Liên Minh: Tốc Chiến (Wild Rift)**.

## Tính năng nổi bật

- **Điều khiển chuẩn Tốc Chiến (đa chạm phần cứng không xung đột)**:
  - **Trái**: Cần di chuyển ảo thả nổi (Floating Joystick) — chạm bất kỳ đâu bên trái để điều hướng 360°.
  - **Phải**: Nút **Đánh Thường** cỡ lớn (kèm công tắc *Tự Đánh*) + cụm 4 chiêu **`Q / W / E / R`** xếp vòng cung công thái học:
    - **Chạm nhanh**: Tự ngắm thông minh vào địch gần nhất.
    - **Giữ & kéo**: Hiện vùng ngắm trực tiếp trên võ đài (đường thẳng / quạt / vòng AoE / lướt).
    - **Kéo lên nút `✕ HỦY`**: Hủy chiêu không tốn Nội Lực hay hồi chiêu (có rung cảnh báo Haptic).
  - **2 nút bổ trợ chuẩn Tốc Chiến**: `⚡ Tốc Biến`, `💚 Hồi Máu` (đã lược bỏ nút Đỡ Đòn cho thao tác thoáng và mượt).
- **Đủ cả 10 Cao Thủ (40 tuyệt kỹ chuẩn v6.2 PRO)**:
  - Tiêu Phong, Đoàn Dự (Tàng Hình + Khúc Xạ), Hư Trúc (Boomerang + Tam Châu + Đại Pháo), Cưu Ma Trí (72 Tuyệt Kỹ + Pháp Tướng), Mộ Dung Phục (Tàn Ảnh + Phản Kính `[E]`), Du Thản Chi (Xích Băng Tằm + Khổng Lồ Hóa), **Mộ Dung Bác (`[R]` PRO MAX Đẩu Chuyển Tinh Di phản vạn đạn kể cả Chiêu Cuối!)**, Tiêu Viễn Sơn, Thiên Sơn Đồng Lão, Lý Thu Thủy.
- **3 Chế Độ Chơi & Tiến Trình Lưu Cục Bộ (`UserDefaults`)**:
  - **Cốt Truyện 6 Hồi** (Thiên Long Tự → Nhạn Môn Quan) với hội thoại Visual Novel, chọn chiến thuật trước trận, đổi Tam Huynh Đệ giữa trận & Boss 3 giai đoạn.
  - **Solo 1v1 Cao Thủ AI** (10 tướng, dùng chỉ số cân bằng v6.2 PRO).
  - **Võ Đài Boss Tự Do** & **Đả Thông Kinh Mạch**.
- **Âm thanh tổng hợp thời gian thực (`AVAudioEngine`) & Rung Haptic (`UIImpactFeedbackGenerator`)** — không cần tải file ngoài.

## Cách cài file `.ipa` trực tiếp lên iPhone

1. Tải file **`ThienLongBatBo.ipa`** (unsigned ARM64) tại mục **Releases (`ios-latest`)** hoặc **GitHub Actions Artifacts** của repo.
2. Cài lên iPhone bằng **Sideloadly**, **AltStore**, **SideStore**, hoặc **TrollStore** (chỉ cần Apple ID cá nhân, không cần máy Mac nếu dùng SideStore/TrollStore).

## Hoặc mở bằng Xcode trên máy Mac

1. Kéo repo về máy Mac có cài **Xcode 15/16+** (iOS 17.0+).
2. Mở thẳng file **`ios/ThienLongBatBo.xcodeproj`** bằng Xcode (không cần cài CocoaPods hay SwiftPM ngoài).
3. Chọn Target `ThienLongBatBo` → tab **Signing & Capabilities** → chọn Apple ID / Team của bạn (đổi `Bundle Identifier` nếu cần).
4. Cắm iPhone (hoặc chọn iPhone Simulator xoay ngang) rồi bấm **Run (`⌘R`)**.

*(Kèm sẵn file `ios/project.yml` cho XcodeGen và workflow `.github/workflows/ios-build.yml` tự động build & đóng gói `.ipa` trên `macos-latest` mỗi khi đẩy code.)*
