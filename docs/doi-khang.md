# Đối kháng & Cân bằng 10 Cao Thủ (v6.2 PRO)

Mỗi ô là tỷ lệ thắng (%) của tướng ở hàng, làm tròn đến số nguyên, đo trên cùng tập seed đối xứng `48 72` (mỗi cặp đấu 48 tình huống × đổi bên P1/P2 = 96 trận/cặp).

## 1. Đối kháng 4 tướng mới với 6 tướng cũ (2.304 trận)

| Tướng | Tiêu Phong | Đoàn Dự | Hư Trúc | Cưu Ma Trí | Mộ Dung Phục | Du Thản Chi | Trước (`eb20291`) | Sau (`v6.2`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Mộ Dung Bác | 78 | 71 | 33 | 29 | 24 | 76 | 47,9 | **51,9** |
| Tiêu Viễn Sơn | 32 | 57 | 53 | 77 | 65 | 38 | 52,1 | **53,6** |
| Thiên Sơn Đồng Lão | 42 | 58 | 36 | 59 | 49 | 36 | 50,7 | **46,9** |
| Lý Thu Thủy | 61 | 24 | 44 | 44 | 72 | 63 | 50,9 | **51,2** |

## 2. Toàn bộ ma trận 10×10 Solo PvP (8.640 trận)

| Tướng | HP Solo | ATK Solo | Tỷ lệ thắng 10×10 (%) | Chênh HP TB (%) |
|---|---:|---:|---:|---:|
| Tiêu Viễn Sơn | 3635 | 113 | **50,8** | +0,6 |
| Du Thản Chi | 3615 | 112 | **46,8** | -3,3 |
| Tiêu Phong | 3580 | 114 | **49,9** | -0,1 |
| Hư Trúc | 3470 | 119 | **51,5** | +2,0 |
| Mộ Dung Phục | 3320 | 120 | **50,0** | +2,9 |
| Thiên Sơn Đồng Lão | 3315 | 118 | **50,0** | -0,6 |
| Cưu Ma Trí | 3270 | 122 | **48,7** | -1,7 |
| Mộ Dung Bác | 3265 | 117 | **50,9** | +0,1 |
| Lý Thu Thủy | 3225 | 121 | **50,7** | -2,7 |
| Đoàn Dự | 3205 | 124 | **50,7** | +2,9 |

## 3. Điểm cải tiến chính ở bản cân bằng v6.1 – v6.2

- **Chiêu Cuối PRO MAX `[R]` Đẩu Chuyển Tinh Di • Vạn Tinh Quy Nguyên cho Mộ Dung Bác**: Tôn vinh tuyệt học trấn phái nhà Mộ Dung ở cấp độ Tông Sư (khác biệt hoàn toàn với `[E]` của Mộ Dung Phục) — mở Đại Trận Bắc Đẩu 1,1s có Bá Thể khởi chiêu + giáp 185, **phản ngược vạn đạn kể cả Chiêu Cuối** chạm hộ thể hoặc Đại Trận hóa đạn Tử Quang tự truy đuổi kẻ bắn và gắn Yến Ấn (không giới hạn số đạn & x2,0 ST trong PvE; ngân sách phản tối đa 2 đạn/lần dùng trong PvP để chống một-hit), hấp thụ 26% PvP / 48% PvE sát thương trực tiếp rồi kích nổ 2 đợt **Hoàn Thi Bỉ Thân**, vẫn giữ toàn đội hình 10 tướng gọn trong `46,8%–51,5%` (Mộ Dung Bác đạt đúng `50,9%`, chênh HP `+0,1%`).
- **Loại bỏ chỉ số ngược vai trò trong `duelStats.ts`**: Khôi phục chuẩn chỉ số trực quan theo vai trò (Đấu sĩ/Đỡ đòn 3580–3635 HP / 112–114 ATK; Đấu pháp sư 3470 HP / 119 ATK; Kiểm soát/Sát thủ 3225–3320 HP / 117–122 ATK; Xạ thủ tàng hình 3205 HP / 124 ATK).
- **Thu hẹp các kèo lệch cực đoan**: Không còn cặp đấu 10%–90% hay 14%–86% trong toàn bộ ma trận 10×10 (biên độ toàn cục co về `21%–79%`).
- **Đồng bộ cả PvE Boss & Solo PvP**: Áp dụng cơ chế giảm sát thương trúng đa tia (`volleyId`) và giới hạn nhịp hồi nội tại (`ICD`) thống nhất cho cả 10 tướng; bổ sung giải khống chế hợp lệ cho `[E]` Dịch Cân Kinh của Du Thản Chi, thêm thuế hồi chiêu `+1,2s` PvP khi `[W]` của 4 tướng mới dùng để giải choáng/đóng băng, và đồng bộ kích hoạt nội tại đánh thường cho Hư Trúc.

## Chạy lại bài kiểm định

Từ thư mục dự án sau khi cài các gói phụ thuộc:

```sh
npx esbuild tests/gallerySkills.js --bundle --platform=node --outfile=node_modules/.cache/gallery.cjs
node node_modules/.cache/gallery.cjs

npx esbuild tests/matchups.js --bundle --platform=node --outfile=node_modules/.cache/matchups.cjs
node node_modules/.cache/matchups.cjs 48 72
node node_modules/.cache/matchups.cjs 48 72 0 10
```
