# Đối kháng 4 tướng mới với 6 tướng cũ

Mỗi ô là tỷ lệ thắng (%) của tướng ở hàng, làm tròn đến số nguyên. Hai cột cuối tính trên cả 576 trận mỗi tướng, trước và sau thay đổi. Mốc trước là bản c055324 với cùng cách điều khiển bot.

| Tướng | Tiêu Phong | Đoàn Dự | Hư Trúc | Cưu Ma Trí | Mộ Dung Phục | Du Thản Chi | Trước (%) | Sau (%) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Mộ Dung Bác | 56 | 53 | 45 | 33 | 14 | 86 | 1,0 | 47,9 |
| Tiêu Viễn Sơn | 35 | 53 | 64 | 54 | 75 | 31 | 2,3 | 52,1 |
| Thiên Sơn Đồng Lão | 44 | 63 | 50 | 79 | 30 | 39 | 0,3 | 50,7 |
| Lý Thu Thủy | 51 | 20 | 49 | 35 | 88 | 63 | 0,5 | 50,9 |

## Cách đọc

Mỗi cặp đấu qua 48 tình huống, mỗi tình huống đổi bên P1/P2, tổng cộng 2.304 trận mỗi phiên bản. Bot thay đổi cách di chuyển và thứ tự dùng chiêu. Hết giờ, bên còn tỷ lệ máu cao hơn thắng. Hòa tính nửa điểm mỗi bên.

Kết quả chỉ phản ánh bot trong bài thử. Hai cực 14% và 88% cùng xuất hiện khi gặp Mộ Dung Phục. Nên thử với người chơi ở hai kèo này trước khi chỉnh tiếp sức mạnh chung. Bài thử không đo độ trễ mạng, kèo giữa các tướng cùng nhóm hay đánh boss.

## Chạy lại bản hiện tại

Từ thư mục dự án sau khi cài các gói phụ thuộc, chạy

```sh
npx esbuild tests/matchups.js --bundle --platform=node --outfile=node_modules/.cache/matchups.cjs
node node_modules/.cache/matchups.cjs 48 72
```

Các cột theo thứ tự sáu đối thủ trong bảng. Cột HP cuối trên dòng lệnh là chênh lệch trung bình theo điểm phần trăm máu còn lại.
