# Thống kê quản trị Englishphile

Mở **Quản trị → Thống kê** hoặc `/admin/analytics`. Báo cáo chỉ phục vụ tài khoản có quyền quản trị theo chính sách hiện hành. Mặc định 30 ngày, có thể chọn 7 hoặc 90 ngày. Ngày chốt của Neon là 00:00 tại `Asia/Ho_Chi_Minh`, ngày hiện tại nằm ngoài kỳ. Các chỉ số hiện trạng tài khoản và pilot đọc tại thời điểm truy vấn.

## Định nghĩa chỉ số

| Chỉ số | Nguồn và cách tính |
| --- | --- |
| Tổng tài khoản | Số hồ sơ `User` hiện còn. Mỗi hồ sơ thuộc đúng một nhóm theo thứ tự `ADMIN` hoặc email khớp `OWNER_EMAIL`, ID QA đã xác nhận, học viên. |
| Học viên mới và xác minh email | `User.createdAt` trong kỳ, trên tập học viên còn tồn tại. Hai phân số xác minh email dùng `emailVerifiedAt` tới lúc đọc báo cáo cho toàn bộ học viên và nhóm học viên mới. Xóa hồ sơ có thể thay đổi báo cáo lịch sử. |
| Học viên thực sự học | Số `userId` khác nhau trên hợp các lượt có bằng chứng trong bảng dưới. Mỗi cột ngày đếm lại theo ngày Việt Nam. Có các mốc cố định hôm qua, 7 và 30 ngày. Tỷ lệ học 30 ngày chia cho số học viên hiện có. |
| Lượt nộp | Mỗi bản ghi hợp lệ tính một lần. Bảng tính năng có số lượt và số học viên riêng. |
| Bắt đầu học trong 7 ngày | Mẫu là học viên mới trong kỳ đã đủ 168 giờ ở mốc chốt Neon. Tử số là lượt đầu trong khoảng từ lúc đăng ký, bao gồm mốc này, đến trước khi đủ 168 giờ. Có số hồ sơ đang chờ đủ giờ. |
| Quay lại đúng ngày thứ 7 | Mẫu là học viên có lượt đầu trong kỳ và ngày D7 đã kết thúc. Tử số là học viên trong mẫu có lượt học đúng ngày lịch Việt Nam thứ 7 sau ngày đầu. Lượt đầu lấy từ toàn bộ lịch sử còn đối soát được. |
| Lượt xem trang / Khách theo Vercel | Hai trường `pageviews` và `visitors` của `visits/count` trên kỳ UTC ghi trong giao diện. Vercel thay mã khách theo ngày. Lượt đăng ký đọc riêng từ Neon. |
| Lượt xem Từ vựng | Lượt xem tuyến `/vocabulary` từ Vercel. Tiến độ hiện lưu trên thiết bị, nên số lượt học Từ vựng hiển thị “Chưa đo”. |

## Phạm vi bản ghi lịch sử

| Tính năng | Bằng chứng và thời điểm |
| --- | --- |
| Gym | `Submission.createdAt`, chế độ `SINGLE_PROBLEM` hoặc `RANDOM_PRACTICE`, có `SubmissionAnswer.studentAnswer` hợp lệ và không trắng. Lượt ngẫu nhiên tạo một bản ghi cho mỗi nhóm câu của cùng bài. Lượt thử lại dùng cùng ID ở trình ghi nộp bài sẽ tính một lần. Các lượt liên kết với luồng lịch sử đã đóng và chế độ `MOCK_TEST` nằm ngoài báo cáo. |
| Đánh giá đầu vào V1 | `DiagnosticAttempt.completedAt` ở `COMPLETED` hoặc `NEEDS_REVIEW`. V1 cũ lưu kết quả chấm và không giữ bài làm. Điểm dương là bằng chứng đã trả lời. Khi chỉ có kết quả chấm không chứng minh được câu trả lời, UI hiện riêng số lượt trong kỳ thiếu bằng chứng. Lượt mới lưu một boolean trên bản ghi kết quả đã có, dựa trên câu thuộc đề đã tải và các trường trả lời được hỗ trợ. Không có bản sao nội dung trả lời. |
| Contests | `ContestAttempt.submittedAt` ở `SUBMITTED`, `LATE` hoặc `NEEDS_REVIEW`. Kiểm tra `studentAnswer` theo cả hai định dạng kết quả cũ và hiện tại, ở bài gắn từ kho hoặc phần thi độc lập. Phần Viết tính trong lượt nộp Contest. |
| Thi thử có đồng hồ | `TimedMockAttempt.submittedAt` và ít nhất một mục trả lời có nội dung trong `answers`. Bộ chốt lưu hạn nộp khi hết giờ. Bản nháp và lượt tự chốt trắng có thể xuất hiện trong hệ thống vận hành. Luồng này ghi bảng riêng, không tạo bản ghi `ContestAttempt` song song. Lựa chọn đề Viết mà chưa có nội dung không phải câu trả lời. |
| Viết Gym · chấm AI | `WritingSubmission.createdAt` với bài viết có nội dung và đối tượng kết quả đã lưu. API lưu kết quả và hoàn tất giữ chỗ trong cùng giao dịch. Mỗi bài là một lượt, dù có nhiều nhận xét. |
| Đánh giá đầu vào V2 | Trạng thái hiện tại theo tập học viên nếu cờ pilot bật và bảng đã có. Mốc `updatedAt` có thể do người chấm thay đổi. V2 hiện chưa có mốc nộp ổn định theo học viên cho chuỗi hoạt động và cohort. |

PostgreSQL tổng hợp từ các cột timestamp Prisma lưu UTC dưới dạng `timestamp(3) without time zone`. Mốc lọc chuyển từ 00:00 giờ Việt Nam sang UTC trước khi so sánh, và chỉ đổi giờ lại khi tạo nhãn ngày. Mã truy vấn sử dụng tham số Prisma. Payload gửi ra chỉ gồm số tổng hợp và tên nhóm traffic đã lọc. Khách và học viên thường bị chặn trước khi đọc dữ liệu hoặc cache traffic. Cache traffic là bộ nhớ server, 120 giây theo project, kỳ và cấu hình báo cáo. Dashboard dùng phản hồi riêng tư và không lưu vào HTTP cache.

## Cấu hình theo môi trường

| Biến môi trường server | Khi dùng |
| --- | --- |
| `ANALYTICS_QA_USER_IDS` | Danh sách ID QA đã được chủ site xác nhận, phân cách bằng dấu phẩy. Danh sách rỗng hiện ghi chú phạm vi. |
| `OWNER_EMAIL` | Chính sách quyền sở hữu hiện tại, dùng lại cho phân nhóm. |
| `VERCEL_ANALYTICS_READ_TOKEN` | Credential đã được cấp quyền đọc analytics cho scope của project. Giữ trong cấu hình nhạy cảm Production. |
| `VERCEL_ANALYTICS_PROJECT_ID`, `VERCEL_ANALYTICS_TEAM_ID` | ID project đúng và ID team hiện hành. Bỏ team nếu project thật sự thuộc tài khoản cá nhân. |
| `VERCEL_ANALYTICS_REPORTING_DAYS` | Số ngày UTC kết thúc đã xác minh theo cửa sổ của gói. Với Hobby, 28 ngày là giới hạn bảo thủ cho báo cáo dựa trên gói một tháng. |
| `VERCEL_ANALYTICS_VERIFIED_FROM`, `VERCEL_ANALYTICS_VERIFIED_THROUGH` | Khoảng thu thập liên tục đã đối soát theo UTC ISO 8601. Mốc kết thúc loại trừ. Nếu chưa xác minh hoặc từng có gián đoạn chưa phân định được, để trống. Số 0 chỉ xuất hiện khi API trả 0 và khoảng tương ứng nằm trong phạm vi đã xác nhận. |

Preview dùng cơ sở dữ liệu riêng. Traffic ở Preview hiện “Chưa kết nối”. Khi cấu hình Production, chọn đúng project, Production và mọi domain trong Vercel Analytics. Dashboard giữ bộ lọc thu thập SafeAnalytics và chỉ nhận các mẫu tuyến đã biết. Các nguồn giới thiệu phổ biến hiện theo hostname đã duyệt. Các nguồn chưa duyệt được gộp, còn bucket Others của Vercel giữ riêng. Thiết bị hiển thị nhóm máy tính, điện thoại, máy tính bảng hoặc nhóm còn lại.

### Đối soát Vercel trước khi bật

- Mở [Vercel Analytics của Englishphile](https://vercel.com/trongquyluongs-projects/englishphile/analytics). Chọn Production, bỏ bộ lọc hostname và dùng cùng dải ngày UTC với báo cáo. So cả hai chế độ Page Views và Visitors.
- Kiểm tra `query.since` và `query.until` trong hai endpoint. API làm tròn mốc kết thúc đã gửi theo độ mịn. Với endpoint count và tổng hợp ngày, gửi hai ngày bao gồm ngày cuối. Với truy vấn nhóm tuyến, nguồn và thiết bị, gửi mốc cuối ngày UTC tới mili giây để tránh làm tròn nhầm sang đầu giờ tiếp theo của ngày cuối.
- Kiểm tra ngày đầu có tín hiệu, giới hạn gói và các lần tạm dừng thu thập trước khi khai báo độ bao phủ liên tục. Bucket 0 trước lúc có tín hiệu chưa đủ để xác nhận đã thu thập. Dashboard để trống ngày thiếu số đo hoặc số 0 chưa xác minh. Bảng ngày cho biết từng khoảng thiếu.
- Tài liệu tham chiếu. [Web Analytics API](https://vercel.com/docs/analytics/web-analytics-api) · [Counts page views](https://vercel.com/docs/rest-api/web-analytics/counts-page-views) · [Aggregates page views](https://vercel.com/docs/rest-api/web-analytics/aggregates-page-views) · [Giới hạn theo gói](https://vercel.com/docs/analytics/limits-and-pricing).

### Kết quả đối soát ngày 08/12/2026

- Project Englishphile thuộc nhóm Hobby. So trực tiếp trang Analytics với REST API trên Production, tất cả domain và không có bộ lọc, từ 00:00 UTC ngày 01/12 đến hết 07/12. Tổng lượt xem và tổng khách khớp. Cửa sổ tương đương ở giao diện giờ Việt Nam là 07:00 ngày 01/12 đến 06:59 ngày 08/12.
- Kết quả API theo giờ xác nhận đã có lượt xem trong bucket 02:00–02:59 UTC ngày 05/12 (09:00–09:59 giờ Việt Nam). Đây là bucket có lượt xem sớm nhất trong dải đã kiểm tra từ ngày 09/11. Chưa xác minh thời điểm thu thập đầu tiên chính xác hoặc các khoảng từng tạm dừng, nên hai biến bao phủ vẫn để trống.
- Phần traffic của ứng dụng chờ credential đọc được cấp cho scope phù hợp. Dùng scope nhỏ nhất Vercel hỗ trợ. Cấu hình ngày bao phủ sau khi đối soát khả năng thu thập liên tục. Danh sách ID QA Production cũng chờ chủ site xác nhận.

## Tái lập kiểm thử

1. Dùng PostgreSQL cô lập mới tạo, tên `englishphile_analytics_fixture`. Đặt `DATABASE_URL` và `DIRECT_URL` vào DB/schema đó rồi chạy `npm run prisma:deploy`.
2. Đặt `ANALYTICS_FIXTURE_DATABASE_URL` trỏ đúng DB/schema cô lập còn trống. Chạy `npm test -- src/lib/admin-analytics`. Bộ ca SQL ghi fixture tổng hợp và không xóa dữ liệu.
3. Với một DB/schema fixture mới, đặt thêm mật khẩu thử nghiệm qua `ANALYTICS_FIXTURE_PASSWORD` và chạy `npx tsx scripts/admin-analytics-fixture.ts --apply-fixture --current-date`. Dùng riêng `SESSION_SECRET`, `OWNER_EMAIL=owner@analytics-fixture.invalid` và `ANALYTICS_QA_USER_IDS=fixture-admin,fixture-owner,fixture-qa` cho môi trường này.
4. Đăng nhập bằng tài khoản fixture có quyền quản trị, đi từ `/admin` đến trang thống kê. Đối chiếu kỳ 30 ngày vào ngày fixture có 10 tài khoản, 7 học viên hiện có, 6 học viên mới, 6 học viên có học và 11 lượt nộp. Kỳ 7 ngày có 5 học viên và 9 lượt nộp. Kỳ 90 ngày có 6 học viên và 12 lượt nộp. Sau đó mở URL trực tiếp bằng phiên học viên và phiên khách. Mở trước khung desktop và khung mobile, thử bộ lọc và bảng theo ngày.

### Bằng chứng Preview

Preview dùng Neon riêng, chứa fixture tổng hợp. Đã kiểm tra trên desktop 1440 px và mobile 390 px. Quyền `ADMIN` và chủ site có role `STUDENT` truy cập được. Khách và học viên thường bị chặn khi mở URL trực tiếp sau lượt tải của quản trị viên. Phản hồi trang được kiểm tra ở cả trạng thái cho phép và từ chối. Đã đối chiếu cả ba kỳ với SQL fixture.

[Ảnh desktop](admin-analytics/analytics-desktop.png) · [Ảnh mobile](admin-analytics/analytics-mobile.png).
