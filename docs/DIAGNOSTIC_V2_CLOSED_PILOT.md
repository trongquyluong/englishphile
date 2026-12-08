# Tổ chức pilot kín Diagnostic V2

## Mở thử nghiệm theo danh sách mời

1. Xác minh Vercel Production đang trỏ đúng Neon Production. Kiểm tra sổ migration và tạo mốc khôi phục có thể đọc được. Diễn tập trên DB cô lập với V1 trước migration, chạy `npm run prisma:deploy` rồi kiểm tra V2 và quay lại V1. Trên Production áp migration additive `20261208000000_add_diagnostic_v2_pilot` một lần qua `DIRECT_URL`. V1 tiếp tục đọc schema sau migration.
2. Chỉ đưa tài khoản đã được mời và đồng ý vào `DIAGNOSTIC_V2_LEARNER_IDS`. Xác nhận ba tài khoản chấm đủ quyền và khác nhau. Trên Production các điều kiện đồng thời là `DIAGNOSTIC_V2_PILOT_ENABLED=1`, `DIAGNOSTIC_V2_ROLLOUT=cohort` và danh sách mời có ít nhất một ID. Cấu hình này cần deployment mới trên Vercel.
3. Tài khoản được mời vào `/diagnostic` sẽ thấy V2 và có thể bắt đầu từng kỹ năng dù đã có V1. Dùng `/diagnostic?version=1` để trở lại V1. Hệ thống giữ bằng chứng, điểm và gợi ý hồ sơ V1. Các ước lượng V2 xuất hiện ngay trên các thẻ kỹ năng, với mức chung luôn chờ đủ bằng chứng và quy tắc tổng hợp được kiểm định độc lập.
4. Sau khi xác minh đúng deployment và tài khoản được mời truy cập được, người quản trị gửi một POST cùng origin tới `/api/admin/notifications/diagnostic-v2-rollout`. Kho thông báo hiện tại giữ một bản theo khóa cố định. Thử lại trả về cùng bản. Khách, người ngoài danh sách và người dùng khi V2 tắt đều không thấy thông báo.
5. Khi cần quay về V1, đặt `DIAGNOSTIC_V2_PILOT_ENABLED=0` và triển khai lại. Giữ bảng V2 và toàn bộ bản nháp. Khi mở lại cho cùng người học, lượt cũ tiếp tục theo phiên bản đề đã lưu.

Việc mở công khai cần dữ liệu người học thật, đối chiếu độc lập, báo cáo từng ranh giới và kiểm tra theo giọng, thiết bị. Nghe vẫn giới hạn theo pack pilot. Nói lấy mẫu bài nói ghi âm và trả lời câu hỏi cố định. Phiên thử nghiệm chưa có quy tắc tổng hợp Overall đủ điều kiện.

## Mời và giao bài

1. Quản trị lập danh sách mời trên Preview với mã tài khoản trong `DIAGNOSTIC_V2_LEARNER_IDS`. Ba người chấm đã phân quyền có tài khoản riêng. Quản trị giữ bảng nối mã nghiên cứu với tài khoản ở nơi phân quyền riêng.
2. Thư mời nêu phạm vi ước lượng, quyền bỏ qua và cách xóa bản ghi Nói. Xin sự đồng ý phù hợp với đối tượng học sinh trước khi thu hoặc sử dụng dữ liệu. Mời các nhóm có đủ mẫu quanh các ranh giới cần kiểm định. Dùng bài tập mẫu để làm quen với giao diện và mic.
3. Giao link `/diagnostic/v2` cùng danh sách kỹ năng và tuyến phù hợp. Ghi phiên bản đề, thời điểm và điều kiện thực hiện. Dặn người học lưu trước khi rời trang, báo lỗi thiết bị và bỏ qua nếu không thể ghi âm. Nói đánh giá đoạn thu âm và phản hồi trước câu hỏi cố định. Tương tác trực tiếp hiện nằm ngoài phạm vi.
4. Giáo viên thực hiện đánh giá đối chiếu độc lập theo từng kỹ năng, ghi đề, bằng chứng, mức hoặc khoảng và thời điểm. Khóa phiếu trước khi xem kết quả ứng dụng hay phiếu chấm pilot. Người xử lý dữ liệu sau đó mới ghép theo mã nghiên cứu.

## Chấm và phân xử

- Mỗi bài Nói và Viết có hai người chấm riêng, dùng cùng rubric phiên bản trên đề. Người chấm ghi mức từng tiêu chí và dẫn chứng. Nhánh chờ chấm kéo dài đến khi có phiếu thứ hai và, nếu lệch, phiếu phân xử từ tài khoản thứ ba.
- Ghi riêng lỗi quyền mic, clip không đọc được, không nộp, thiếu bài và trường hợp giáp ranh. Nhánh âm thanh không hợp lệ dẫn tới ghi lại. Các bài tổng hợp dùng cho kiểm thử phần mềm không đi vào tập hiệu chuẩn.
- Cụm Nghe B2/C1 và C1/C2 ở hàng duyệt nội dung. Kiểm tra quyền dùng, mốc âm thanh, độ rõ, tính độc lập của đáp án, chất lượng distractor và phụ thuộc kiến thức chuyên ngành. Duyệt xong mới quyết định có giao riêng để thu bằng chứng. Luồng xếp lớp hiện dùng bộ đề đã khóa và giữ trần kết quả cũ.

## Phiếu thu bằng chứng

| Trường | Điền |
| --- | --- |
| Mã người học và tập phân chia | Mã giả, hiệu chuẩn hoặc kiểm định độc lập |
| Kỹ năng và phiên bản | Kỹ năng, mã đề, mã rubric, đường đi hoặc tuyến |
| Điều kiện làm | Nhóm thiết bị, hỗ trợ phù hợp, lỗi kết nối hoặc âm thanh |
| Đánh giá đối chiếu | Mức/khoảng, đề đối chiếu, bằng chứng, người đánh giá và ngày khóa phiếu |
| Kết quả hệ thống | Mức/khoảng hoặc trạng thái, lý do |
| Quyết định chấm | Hai phiếu độc lập, kết quả phân xử, lý do nếu chưa đủ bằng chứng |
| Chênh lệch và xử lý | Khớp mức, lệch một mức, lệch hơn một mức, khoảng giao nhau hoặc chưa kết luận |

Bảng tổng hợp dùng mã giả và loại tên, email, bản thu, bài viết cùng ghi chú có thể nhận dạng người học. Tệp `approved.json` chỉ đưa lượt được phép dùng cho nghiên cứu vào lệnh xuất bằng chứng. Các nhóm thiết bị hoặc giọng có ít mẫu phải được ghi là chưa đủ dữ liệu.

## Quyết định sau pilot

- Đăng ký trước mốc cỡ mẫu, chỉ tiêu chấm đôi và sai số chấp nhận được cho mỗi kỹ năng và ranh giới. Dùng mốc đã đăng ký để đánh giá trên tập kiểm định đã giữ riêng. Xem đầy đủ các trường hợp chưa ra mức, lỗi kỹ thuật và khác biệt theo nhóm phù hợp.
- Tiếp tục pilot giới hạn nếu chỉ có bằng chứng vận hành hoặc tập kiểm định còn mỏng. Thêm đề hoặc sửa rubric khi sai lệch có hệ thống, các mục phụ thuộc nội dung nền, hay người chấm chưa nhất quán. Chỉ đề xuất mở một mức khi có bằng chứng hỗ trợ từ hai phía ranh giới, đủ nguồn độc lập và có quy trình khiếu nại.
- Đọc và Viết có đề thử A1–C2. Nói có đề thử A1–C2 cho mẫu nói ghi âm. Các mức này đều còn cần hiệu chuẩn. Nghe có thể thử tuyến A1–A2 và quan sát khoảng B1–B2. Mức B1/B2 riêng lẻ, C1 và C2 vẫn chờ dữ liệu và duyệt đề.
