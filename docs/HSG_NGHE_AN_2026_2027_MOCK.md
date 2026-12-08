# Thi thử HSG Tiếng Anh 9 Nghệ An 2026–2027, Bảng A

## Trạng thái nguồn

Bộ đề gốc đang chờ duyệt. [Thư mục người dùng cung cấp](https://drive.google.com/drive/folders/1fOvplUujQAk7Kh3hqmyin3Yj7A1hOK-z) có đề chính thức, bản scan hướng dẫn chấm và ba tệp MP3. PDF đề chứa bìa và 14 trang đề. PDF hướng dẫn chấm chỉ chứa trang 1 và 2, dù trang đầu ghi tổng cộng 8 trang. Trang 2 dừng giữa tiêu chí nội dung của lá thư. Cần trang 3–8 để biết toàn bộ tiêu chí, cách cho điểm lá thư, hai lựa chọn bài tự luận và cách xử lý các trường hợp đặc biệt.

| Phần | Đối chiếu thứ tự và điểm |
| --- | --- |
| Nghe | Phần 1 điền 15 câu × 2, phần 2 chọn 10 câu × 1, phần 3 Đúng/Sai 5 câu × 2. Tổng 50. |
| Từ vựng và ngữ pháp | 12 câu chọn × 1 và 8 dòng sửa lỗi × 1. Bảng giấy dùng số dòng, lỗi và cách sửa. Tổng 20. |
| Đọc | 10 + 10 + 20 + 20 + 10. Có một từ cho mỗi chỗ trống, ghép tiêu đề, Đúng/Sai/Không có thông tin và chọn tác giả. Tổng 70. |
| Viết | 5 câu biến đổi × 2, thư 80–100 từ được 20 điểm, chọn một bài tự luận được 30 điểm. Đề truyện yêu cầu 200–250 từ và câu mở đầu cố định. Đề nghị luận yêu cầu ít nhất 250 từ. Tổng 60. |

Bản scan đã được đọc trực tiếp. Trang 1 có ghi tay ở vùng đáp án Nghe câu 17 và 22. Nội dung ở khoảng 01:34–01:42 và 04:20–04:47 của tệp phỏng vấn lần lượt ủng hộ phương án C cho câu 17 và 22. Cần bản sạch để duyệt khóa cuối. Giữ các biến thể in trong barem của Nghe, Đọc và biến đổi câu. Giữ đúng giới hạn từ của từng phần và đối chiếu cách tính các dạng có dấu nối.

| Phần trên đề | Tệp trong Drive | Thời lượng | Xuất xứ và quyền phát hành |
| --- | --- | ---: | --- |
| Listening Part 1 | `Listening Part 2.mp3` | 319,90 giây | Khớp bài của Andrew Smith, giọng Addison Anderson, nội dung chính đến khoảng 05:00 rồi tới phần tài trợ. Chưa xác minh quyền trích âm thanh cho đề thi. [TED-Ed](https://www.ted.com/talks/andrew_smith_why_do_we_eat_popcorn_at_the_movies) |
| Listening Part 2 | `Listening Part 1.mp3` | 422,98 giây | Khớp *IELTS Trainer*, Test 3, Listening Section 2. Lời dẫn gốc đọc dải câu 11–20, còn đề Nghệ An đánh số 16–25. Chưa xác minh quyền dùng bản thu. [Tài liệu đối chiếu](https://wmea.co/wp-content/uploads/2020/08/IELTS-Trainer-Six-Practice-Tests-with-Answers-by-Hashemi-Louise-Thomas-Barbara.-.pdf#page=206) |
| Listening Part 3 | `Listening Part 3.mp3` | 181,37 giây | Khớp chủ đề cốc giấy và thứ tự các ý trong đề. Chưa xác định được bản nguồn của nhà phát hành và điều kiện sử dụng. |

Cả ba MP3 giải mã hết tệp bằng FFmpeg. Nội dung được đối chiếu bằng nhận dạng giọng nói chạy local và các đoạn liên quan tới câu hỏi. Bản chia sẻ qua Drive không cung cấp văn bản cho phép tái phát hành đề, các trích đoạn Đọc hoặc các bản ghi. Chỉ phát hành sau khi xác minh quyền và toàn bộ barem. Nếu chỉ thiếu quyền dùng audio, phiên bản lược Nghe có thang 150 điểm và giữ thời lượng 150 phút. Hiện bản lược cũng chưa đủ barem và quyền dùng đề.

## Duyệt và vận hành

- Đề thi thử dùng Contest loại đề cũ, với bản đề riêng có khóa đáp án và rubric phía server. Dùng `npx tsx scripts/stage-hsg-mock.ts <tệp JSON>` để kiểm tra các phần, điểm, phiên bản, nguồn, audio và rubric trước khi lưu. Dùng `--apply-draft` để tạo một bản nháp. Lệnh không ghi đè slug đã có.
- Chỉ đổi Contest sang trạng thái đề cũ khả dụng khi hồ sơ quyền và bản đối chiếu đã được duyệt, có đủ barem, và đã chơi thử. Giữ trống thời điểm mở và đóng. Bật `TIMED_MOCK_ENABLED=1` sau khi migration additive đã áp dụng. Không đặt slug thử nghiệm trên Production.
- Đồng hồ dùng mốc 150 phút lưu trên PostgreSQL. Một lượt đang làm có khóa duy nhất. Yêu cầu ghi bài kiểm tra giờ của cơ sở dữ liệu sau khi khóa dòng. Kết quả dùng bản lưu cuối trước deadline. Tác vụ dọn hết hạn hiện chạy qua lịch bảo trì hiện có, ghi thời điểm nộp là deadline. Khi học viên quay lại trước tác vụ bảo trì, ứng dụng chốt ngay trong lần đọc đó.
- Hai bài viết dùng chung một quota theo lượt thi. Quota người học được ghi khi yêu cầu chấm sắp gọi AI. Thử lại sau lỗi dịch vụ dùng cùng quota. Giới hạn toàn hệ thống vẫn áp dụng cho mỗi lần gọi AI. Trạng thái lỗi và bài nộp được giữ. Điểm từng tiêu chí lưu cùng bản đề. Bài trống cho 0. Điểm AI chỉ dùng cho thi thử.
- Kiểm thử kỹ thuật dùng bài tự soạn trên DB cô lập. Không dùng tỷ lệ đúng từ dữ liệu này để đánh giá nội dung đề gốc.
