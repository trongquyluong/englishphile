# Englishphile

## Overview

Englishphile là bàn học trực tuyến dành cho học sinh ôn thi Chuyên Anh và HSG.
Dùng bề mặt giấy ấm, mực navy, kiểu chữ biên tập và đường kẻ mảnh để làm rõ
thao tác chính, nội dung học và ghi chú. Lấy `src/app/globals.css` làm nguồn
token. Chế độ tối dùng cùng vai trò màu với chế độ sáng và nhận lựa chọn từ
hệ điều hành hoặc nút đổi giao diện.

## Colors

| Vai trò | Biến CSS | Light | Dark |
| --- | --- | --- | --- |
| Nền trang (`--bg`) | `--background` | `#f4f2ec` | `#141922` |
| Giấy biên tập | `--paper` | `#fbf8ef` | `#191f2a` |
| Thẻ và ô nhập (`--card`) | `--panel` | `#fffefa` | `#1d2531` |
| Bề mặt phụ (`--muted-panel`) | `--panel-muted` | `#eae7dd` | `#293345` |
| Bề mặt navy đậm | `--forest-panel` | `#263d60` | `#273951` |
| Mực chính (`--ink`) | `--foreground` | `#232c37` | `#e9edf4` |
| Mực phụ | `--ink-soft` | `#4f5866` | `#b5c0d0` |
| Liên kết, hành động và focus | `--accent`, `--focus` | `#254b74` | `#b5ccf9` |
| Nhấn đậm | `--accent-strong` | `#193c60` | `#d3e2ff` |
| Nền cho lựa chọn hiện tại | `--accent-soft` | `#e7eef5` | `#293b55` |
| Chữ trên nút chính | `--on-accent` | `#ffffff` | `#101b30` |
| Chữ trên bề mặt navy | `--on-forest` | `#f3f6ff` | `#f3f6ff` |
| Viền mảnh | `--line` | `#d7d3c7` | `#3a4558` |
| Viền nổi rõ | `--line-strong` | `#b0b7c2` | `#54617a` |
| Viền điều khiển | `--control-line` | `#798496` | `#74829a` |
| Đường kẻ chỉ mục | `--index-rule` | `#8c6c3e` | `#c8a776` |
| Chữ nhấn chỉ mục | `--on-index-rule` | `#694d2c` | `#d9b989` |
| Thành công | `--success` / `--success-soft` | `#296239` / `#f0fdf4` | `#a3e2ac` / `#203e2b` |
| Cảnh báo | `--warning` / `--warning-soft` | `#874c0e` / `#fdf3e2` | `#f8ca82` / `#3a2d20` |
| Lỗi | `--danger` / `--danger-soft` | `#b42318` / `#fdecea` | `#ffb4a9` / `#412922` |
| Thông tin | `--info` / `--info-soft` | `#1e40af` / `#eff6ff` | `#c3d4ff` / `#25354b` |

Các tên `--bg`, `--card`, `--muted-panel` và `--ink` trong bảng mô tả
vai trò. Dùng biến CSS ở cột thứ hai khi triển khai.

## Typography

- Dùng `editorialSerif` qua `--font-serif` cho tiêu đề biên tập. Đặt cỡ chữ
  và chiều cao dòng trực tiếp trên H1, dùng `text-wrap: balance` và theo
  thứ tự H1 → H2 → H3. Mỗi trang có một H1 mô tả nội dung.
- Dùng Lexend cho nội dung và điều khiển. Nội dung giao diện 14–16 px trở lên,
  với chiều cao dòng khoảng 1,5–1,65. Chú thích và nhãn phụ tối thiểu 12 px.
- Tải trước Lexend và editorialSerif, dùng `font-display: optional` để giữ
  bố cục khi font đến muộn trong lượt truy cập đầu tiên.
- Đoạn văn dùng căn đầu dòng và rộng tối đa 72–75ch. Cột đọc Wiki hiện dùng
  `--reading-measure: 41.25rem`, tương đương khoảng 68ch với Lexend ở
  cỡ chữ mặc định. Độ rộng cột ổn định từ lần hiển thị đầu. Nội dung bảng
  dài cuộn trong vùng bảng.

## Layout

- Dùng `--page-gutter: clamp(1rem, 3vw, 2.5rem)` cho lề chung và
  `--page-gap: clamp(1.25rem, 3.5vw, 3.25rem)` giữa các khối chính.
  Kiểm tra ở 320, 375, 768 và 1440 px trên cả hai giao diện.
- Duy trì danh sách Contests dạng biên tập 1040 px, với cấp học, bộ lọc,
  số kết quả và trạng thái rỗng theo cùng một trục.
- Trình bày nhóm kỹ năng theo thứ tự Use of English, Reading, Listening,
  Writing. Tôn trọng cờ khả dụng của Listening.

## Elevation & Depth

Tạo phân cấp bằng bề mặt giấy, khoảng cách và viền 1 px. Dùng bóng mềm hiện
có cho lớp nổi khi cần biểu thị thứ tự xếp lớp. Giữ tối đa hai tầng thẻ.

## Shapes

Dùng `--control-radius: 0.5rem` cho trường nhập và `--study-radius: 0.75rem`
cho khung học. Khung ảnh Wiki dùng tỷ lệ 16:9, khai báo kích thước nội tại và
giữ viền 1 px. Ảnh thu nhỏ dùng `object-cover`.

## Components

- Mỗi nhóm hành động có một nút chính. Dùng nút phụ có viền khi người học
  có lựa chọn thứ hai. Liên kết văn bản dùng gạch chân hoặc mũi tên khi cần.
- Giữ vùng chạm tối thiểu 44 × 44 px trên mobile và viền
  `:focus-visible` tương phản rõ. Điều khiển chọn phải dùng được bằng bàn
  phím, có nhãn và giữ cách hoạt động trong chế độ màu tương phản cao.
- Trạng thái tải giữ kích thước của nội dung sẽ thay thế. Trạng thái rỗng
  giải thích bước tiếp theo và đặt hành động khôi phục gần thông báo.

## Do's and Don'ts

- Dùng token ngữ nghĩa cho cả hai giao diện và kiểm tra trạng thái hover,
  focus, đang chọn, đang tải và rỗng.
- Tránh gradient nền hoặc chữ, glassmorphism, bóng đổ lệch cứng, viền nhấn
  bên hông lệch tông, nhịp chớp, marquee và easing nảy.
- Tôn trọng `prefers-reduced-motion: reduce` với mọi tương tác.
- Không dùng `text-align: justify` hoặc chữ UI nhỏ hơn 12 px.

Tham chiếu cách giữ hệ thống thị giác nhất quán của [Taste Skill](https://github.com/Leonxlnx/taste-skill)
và cấu trúc tài liệu thiết kế của [Impeccable](https://github.com/pbakaus/impeccable/blob/main/skill/reference/document.md).
