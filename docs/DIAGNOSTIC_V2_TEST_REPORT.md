# Diagnostic V2 · Báo cáo kiểm thử pilot

- Ngày kiểm thử 08/12/2026, múi giờ Asia/Bangkok.
- Môi trường ứng dụng `http://localhost:3047`, PostgreSQL mới hoàn toàn trên `127.0.0.1:55439`. Migration được áp dụng ở cơ sở dữ liệu thử nghiệm này. Fixture gồm tài khoản, hồ sơ V1 và bài luyện kiểm thử được tạo riêng cho chạy tự động.
- Dùng Chrome qua Playwright vì phiên làm việc không có skill Browser của Build Web Apps. Kiểm tra giao diện ở 1360 × 900 và 390 × 844. Bản ghi Nói do trình duyệt thu từ mic giả lập. Luồng Nghe tải MP3 VOA thật từ các tài sản đã khóa phiên bản.

| Kiểm tra | Kết quả quan sát |
| --- | --- |
| Mở bài, xem lịch sử | `/diagnostic` chuyển tới V2 khi cờ bật. Kết quả V1 của dữ liệu thử vẫn mở được, hiện nhãn phiên bản cũ và giữ mức HSG |
| Đọc và lưu tiếp | Bài mẫu đưa phản hồi riêng. Lưu chặng đầu, tải lại, giữ lựa chọn. Nộp qua tuyến giữa cho B2. Đáp án và lời giải mở sau khi kết thúc |
| Hồ sơ lệch kỹ năng | Cùng người học có Nghe B1–B2 và Đọc B2. Hai thẻ chọn bài đúng kỹ năng, đúng nhãn CEFR, dù nhãn luyện thi của fixture là HSG. Bài nháp, chưa gắn mức và sai kỹ năng không lọt vào gợi ý |
| Chặng Nghe | Phát từ giao diện và cấp đủ sáu MP3 qua API. Khi làm chỉ thấy nhiệm vụ. Bản đối chiếu transcript mở sau khi kết thúc và bộ đề cố định trả B1–B2 |
| Ranh giới A1/A2 và C1/C2 | Kiểm thử hàm chấm xác nhận chặng bổ sung, xử lý đúng cả hai, đúng một hoặc sai cả hai câu xác nhận. Điểm ở sàn thiếu bằng chứng không gán A1 |
| Đề thiếu câu | Kiểm thử bộ dự phòng khi tuyến thiếu, chặn nộp thiếu câu và trả chưa đủ bằng chứng khi bộ dự phòng cũng không dùng được |
| Mất mạng và gửi lại | Máy chủ nhận lần gửi Viết đầu tiên nhưng Playwright chặn phản hồi. Giao diện báo mất kết nối, giữ nội dung. Gửi lại với cùng mã chỉ tạo một vòng chấm |
| Chờ chấm và phân xử | Hai đánh giá Viết lệch B1/B2. Người chấm thứ hai không thấy phiếu và ghi chú người thứ nhất. Kết quả giữ chờ chấm đến khi phân xử xong. Learner gọi API chấm nhận 404 |
| Từ chối mic | Giao diện báo thiếu quyền mic trên viewport 390 px. Vẫn có thể bỏ qua Nói và xem trạng thái đã bỏ qua |
| Thu âm và quyền đọc | Thu, nghe lại và lưu hai bản webm bằng MediaRecorder. Người học khác và người chấm trước khi nộp nhận 404. Người chấm được cấp quyền sau khi nộp. Âm thanh có vấn đề chuyển sang cần ghi lại và bản ghi cũ không còn đọc được |
| Xóa và hết hạn | API từ chối bản ghi hết hạn. Người học xóa bản còn hạn và yêu cầu đọc sau đó nhận 404. Công cụ dọn phát hiện một bản thử đã quá hạn, xóa một bản và kiểm tra lại còn 0 |
| Cờ phía server | Test route và service xác minh Production từ chối V2, tắt Nghe khóa mở đề, đề đang làm và phát audio, Đọc vẫn mở được. Môi trường lệnh chặn `npm run start` cho hai cấu hình mô phỏng, nên các trường hợp cờ dùng test server |
| Hiển thị | Trang có tiêu đề đúng, thẻ và thao tác hiển thị. Không có lỗi JavaScript của trang hoặc lớp phủ lỗi Next trong lượt chạy cuối. Màn hình mobile không tràn chiều ngang |

## Lệnh xác minh

- `npm run prisma:generate` và `npm run prisma:deploy` trên PostgreSQL local cô lập. Đối chiếu schema sau migration không có khác biệt ở các bảng V2. Prisma báo khác biệt biểu diễn mặc định UUID có từ trước trên các bảng không thuộc V2.
- `npm test -- --maxWorkers=4 --exclude scripts/listening-review-artifact.test.ts --reporter=dot` đạt 2.607 test, 23 bỏ qua theo cấu hình. `npm test -- scripts/listening-review-artifact.test.ts --maxWorkers=1 --reporter=dot` đạt 2 test đóng gói artifact hiện hữu. Tập tập trung V2, route V1 và Gym đã được kiểm tra riêng trước khi bổ sung bốn test cờ phía server.
- `npm run audit:diagnostic-v2` xác minh 40 câu Đọc, 14 câu Nghe, 6 audio và 6 đề sản sinh hai nhiệm vụ. `npm run evidence:diagnostic-v2` và `npm run audit:diagnostic-v2 -- <evidence.json>` chạy qua với dữ liệu synthetic từ lượt thử, tách nhóm nhỏ và không đưa bản ghi hay bài viết vào báo cáo.
- `npm run lint`, `npm run typecheck`, `npm run build` và `git diff --check` đạt. Build sinh đủ 68/68 mục tĩnh. Trace của route phát audio gồm cả sáu MP3.

## Phạm vi bằng chứng

Đây là kiểm thử chức năng và nội dung dữ liệu trong repo. Bài thao tác trên trình duyệt dùng tình huống tổng hợp cho nhánh mất mạng, thiết bị và chấm. Chưa có dữ liệu người học thật, chấm chuẩn liên nhóm, thí điểm hỏi tiếp ở Nói, kiểm thử Safari/Firefox hay thiết bị thu vật lý. Đề Nghe còn thiếu thông báo thực tế độc lập và cụm C1/C2. Mở mức công khai cần hoàn thành [bảng điều kiện và kế hoạch chuẩn hóa](DIAGNOSTIC_V2.md#điều-kiện-mở-từng-mức). Công việc thực hiện tại repo và PostgreSQL local riêng, không có thao tác merge hay thay đổi Production.

## Kiểm tra cập nhật trước PR

- Đối chiếu với main gồm các migration notifications và auth. Nhãn CEFR đã chuyển sang bảng riêng. PostgreSQL loopback chỉ có 20 migration baseline vẫn đọc được kho, kết quả V1 và gợi ý V1 qua Prisma của nhánh mới. Bản build V2 tắt trên DB baseline đạt.
- PostgreSQL loopback đã áp đủ 21 migration kiểm tra start đồng thời, phát và nộp lặp, ảnh chụp đề, mở transcript khi kết thúc, gợi ý theo từng kỹ năng, hai phiếu độc lập, phân xử, hết hạn và xóa bản ghi.
- Lint, typecheck và 2.669 test Vitest ở lượt thông thường đạt, với 33 test opt-in bỏ qua ở lượt đó. Integration Diagnostic đã chạy riêng trên hai DB local. Hai cụm Nghe chờ duyệt và hai MP3 NASA qua audit, với các cụm được loại khỏi bộ đề tính điểm.
- DB Preview mới có tên riêng trong dự án Neon nonprod. Endpoint được đối chiếu với endpoint live trước khi chạy migration. Người thực hiện ghi kết quả Preview và các kiểm tra theo SHA trên PR.
