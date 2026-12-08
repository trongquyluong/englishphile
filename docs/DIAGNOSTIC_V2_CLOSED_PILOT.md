# Tổ chức pilot kín Diagnostic V2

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
