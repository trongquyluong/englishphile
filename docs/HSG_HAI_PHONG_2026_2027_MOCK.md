# Thi thử HSG Tiếng Anh THPT Hải Phòng 2026–2027

Đề Bảng B, mã 906, ngày 30/10/2026, thời lượng 90 phút. Đề gốc có 80 câu.
Phiên bản `hai-phong-906-v1` có 70 câu trả lời và chấm điểm, gồm Nghe phần 3
(câu 11–15) và phần trắc nghiệm (câu 16–80). Điểm luyện là số câu đúng trên
70 câu được chấm. Đề này chấm tự động toàn bộ theo khóa lựa chọn.

## Đối chiếu nội dung

- Đề scan 10 trang được nhận dạng từng trang và đối chiếu trực tiếp với ảnh.
  Lượt thi giữ số gốc, thứ tự phương án, vị trí chỗ trống và các mốc [I]–[IV].
  Các cụm gạch chân nhìn thấy trên scan được đánh dấu bằng văn bản định dạng an toàn.
  Câu 34 và 64 nhắc tới câu gạch chân nhưng dấu này không hiện rõ trên bản scan.
- Bảng đáp án Tiếng Anh THPT của bộ đề Bảng B do THPT Kiến Thụy đăng có cột
  dành cho mã 906, gồm đủ 80 câu. Phiên bản này dùng cột đó. Giải thích sau
  khi nộp ghi rõ các khác biệt đáng chú ý so với bản giải tham khảo.
- Câu 27 và 65 được chấm theo bảng mã 906. Mọi câu đang phát hành được tính điểm.
  Bản thử kỹ thuật vẫn bao phủ phương án chấp nhận nhiều lựa chọn và bỏ câu
  khỏi mẫu số khi cần dùng đáp án tham khảo.

| Phần Nghe | Phạm vi | Đối chiếu |
| --- | --- | --- |
| 1 | Câu 1–5 | Chưa tìm được bản ghi khớp đoạn Clara và Liam. |
| 2 | Câu 6–10 | Đã xác định transcript Cambridge Unit 31, Recording 41 và so với khóa mã 906. Chưa xác minh được tệp phát. |
| 3 | Câu 11–15 | Đã đối chiếu bản ghi Cambridge English Advanced Sample Paper 4 (2015), thứ tự câu và nội dung lựa chọn. Tệp phát hai lượt, cách nhau 8 giây. |

Tệp phần 3 dùng đường dẫn cùng miền
`/media/listening/hsg-hai-phong-906/part-3-v1.mp3`, MIME `audio/mpeg`,
thời lượng 478,30 giây. Mỗi lượt dùng đoạn 1197,25–1432,40 giây của file
nguồn. Chủ dự án xác nhận quyền sử dụng đề và audio trên Englishphile.
Manifest nguồn, tệp JSON đầy đủ và khóa chấm nằm trong thư mục bàn giao
riêng ngoài Git. Giữ chúng ngoài bundle, HTML/RSC và API trước khi nộp.

## Phân cấp và vận hành

- Hà Nội lớp 9 và Nghệ An lớp 9 thuộc THCS. Hải Phòng mã 906 thuộc THPT.
  Cấu hình cấp học theo slug đã xác minh. Contest Chuyên lưu trữ là đề luyện
  tổng hợp XL001 chưa có thông tin xác nhận cấp học. Lịch sử cá nhân của đề
  này vẫn truy cập từ danh sách Contests và đường dẫn cũ.
- Chạy `npx tsx scripts/stage-hsg-mock.ts <tệp riêng>` để kiểm tra phiên bản,
  số câu và các phần Nghe. Dùng `--apply-draft` để tạo bản nháp và
  `--publish-draft` sau khi đối chiếu Preview. Chạy lại cùng tệp và phiên bản
  là thao tác lặp an toàn. Dùng `--replace-version <phiên bản hiện tại>`
  khi bổ sung bản ghi đã xác minh. Lượt đã bắt đầu giữ bản đề lúc tạo.
- Chuẩn bị Neon cô lập và đặt cờ `TIMED_MOCK_ENABLED=1`,
  `LISTENING_LEARNER_ENABLED=1` cho Preview có audio. Bản lược toàn bộ phần
  Nghe dùng 65 câu, giữ thời lượng 90 phút và số gốc 16–80.
