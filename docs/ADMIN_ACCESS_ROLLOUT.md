# Triển khai quyền quản trị và phiên đăng nhập

Quyền truy cập khu vực, API và thao tác quản trị dựa trên vai trò `ADMIN` trong cơ sở dữ liệu. Tài khoản quản trị đã được cấp vai trò có thể đăng nhập lại sau khi triển khai. `OWNER_EMAIL` là cấu hình tùy chọn dùng để kiểm tra ánh xạ tài khoản và bảo vệ luồng email.

## Chuẩn bị tài khoản quản trị

1. Kiểm tra danh sách tài khoản quản trị bằng công cụ cơ sở dữ liệu tin cậy. Xác nhận chủ tài khoản, quyền quản trị được phê duyệt và tài khoản vẫn đăng nhập được. Giữ một tài khoản quản trị dự phòng đã được xác nhận.
2. Nếu cần cấp quyền cho người mới, học viên hoàn tất luồng xác minh hộp thư thông thường. Người vận hành xác nhận danh tính bằng kênh độc lập và đối chiếu mã tài khoản với email đã xác minh trong cơ sở dữ liệu đích. Với tài khoản cũ có nguồn gốc chưa rõ, tạo tài khoản mới đã xác minh và cập nhật hoặc bỏ ánh xạ chủ trang theo quy trình vận hành.
3. Trong môi trường vận hành riêng, đặt `ADMIN_BOOTSTRAP_USER_ID` và `ADMIN_BOOTSTRAP_EMAIL` theo tài khoản đã đối chiếu. Đặt `CONFIRM_ADMIN_BOOTSTRAP=verified-account-reviewed` rồi chạy `npm run admin:promote`. Sau khi hoàn tất, xóa các biến tạm khỏi môi trường lệnh. Tài khoản được cấp quyền cần đăng nhập lại.
4. Chạy `npm run admin:preflight` với cấu hình của chính môi trường đích. Lệnh chỉ in trạng thái tổng quát và trả mã lỗi nếu thiếu quản trị viên hoặc ánh xạ chủ trang đã cấu hình chưa hợp lệ. Nếu dùng `OWNER_EMAIL`, địa chỉ phải thuộc tài khoản đã xác minh và đã có vai trò `ADMIN`. Nếu bỏ ánh xạ, xóa biến môi trường. Nếu email dự kiến đang được giữ chỗ trong luồng đăng ký, có thể cấp quyền cho một tài khoản đã xác minh khác và cập nhật ánh xạ sau khi kiểm tra.

## Thứ tự triển khai

1. Xác nhận Preview dùng cơ sở dữ liệu riêng. Sao lưu dữ liệu đích theo quy trình của dự án. Chạy thử trên Preview được bảo vệ trước khi xin phê duyệt triển khai sản xuất.
2. Chọn thời điểm ít lượt luyện đang mở. Khuyến khích học viên nộp hoặc sao chép bài làm đang mở trước giờ cập nhật. Có thể cần mở lại lượt luyện theo phiên bản mới, kể cả lượt có giới hạn thời gian.
3. Chạy `npm run prisma:deploy` bằng cấu hình kết nối trực tiếp của môi trường đích. Hai migration bổ sung bảng phiên đăng nhập, mã phiên bản nội dung và bản ghi lời giải. Các lượt đã nộp vẫn giữ điểm, trạng thái và câu trả lời. Lời giải được hiển thị khi có bản ghi từ đúng phiên bản.
4. Chuyển lưu lượng sang bản ứng dụng mới. Cookie đã phát hành trước lần cập nhật này cần đăng nhập lại một lần trên mỗi thiết bị. Đăng xuất thông thường chỉ thu hồi phiên hiện tại.
5. Dùng tài khoản thử nghiệm được ủy quyền để kiểm tra đăng nhập quản trị, từ chối học viên ở trang và API quản trị, đăng xuất và mở kết quả đã nộp. Xác nhận lịch dọn phiên hết hạn và cấu hình chấm Writing đang hoạt động đúng ở môi trường đích.

## Khôi phục khi có sự cố

Giữ hai migration và dữ liệu đã ghi. Chuyển về chế độ bảo trì được bảo vệ trong lúc khôi phục. Chỉ đưa lưu lượng trở lại khi bản ứng dụng đã kiểm tra giữ được quyền quản trị theo vai trò, thu hồi phiên và lời giải theo phiên bản. Giữ bản sao lưu trước triển khai để khôi phục theo quy trình sự cố nếu dữ liệu gặp vấn đề.
