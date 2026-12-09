# Gym, Từ vựng, Giáng sinh và hai đề HSG THCS

Mốc so sánh là `9fe3a1270a8832a002444e98bb3e476baa342f9f`, sau PR #60. Kiểm thử dùng database Neon rỗng tạo riêng trên nhánh Preview, với tài khoản giả và nội dung nhập qua dry run, kiểm trùng và kiểm tra chất lượng. Bốn bài Listening, 12 bài Reading và 16 đề Writing được tái sử dụng. Gói mới bổ sung hai bài Reading và 14 bài Lexico, tổng cộng 123 câu. Hàng Writing dùng catalog luyện và bảng điểm bài viết hiện có.

## Kiểm kê Preview

| Kho | Cấp | Tổng | Dễ | Trung bình | Khó | Chưa xếp |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Listening | THCS | 2 | 1 | 1 | 0 | 0 |
| Listening | THPT | 2 | 0 | 1 | 1 | 0 |
| Reading | THCS | 7 | 1 | 0 | 0 | 6 |
| Reading | THPT | 7 | 0 | 1 | 0 | 6 |
| Lexico | THCS | 7 | 2 | 3 | 2 | 0 |
| Lexico | THPT | 7 | 2 | 3 | 2 | 0 |
| Writing | THCS | 8 | 2 | 4 | 2 | 0 |
| Writing | THPT | 8 | 2 | 3 | 3 | 0 |

| Kho / cấp | Từng dạng theo độ khó |
| --- | --- |
| Listening THCS | Kết hợp 1 Dễ, 1 Trung bình |
| Listening THPT | Kết hợp 1 Trung bình, 1 Khó |
| Reading THCS | 6 Trắc nghiệm chưa xếp độ khó, 1 Đúng/Sai/Không có thông tin Dễ |
| Reading THPT | 6 Trắc nghiệm chưa xếp độ khó, 1 Ghép tiêu đề Trung bình |
| Lexico THCS | 2 Trắc nghiệm Dễ, 2 Biến đổi từ Trung bình, 1 Điền từ có lựa chọn Trung bình, 1 Điền từ tự do Khó, 1 Kết hợp Khó |
| Lexico THPT | 1 Trắc nghiệm Dễ, 1 Biến đổi từ Dễ và 1 Trung bình, 1 Điền từ tự do Trung bình, 1 Viết lại câu Trung bình, 1 Tìm lỗi sai Khó, 1 Kết hợp Khó |
| Writing THCS | 1 Đoạn văn Dễ và 1 Trung bình, 1 Thư/Email Dễ và 1 Trung bình, 2 Tóm tắt Trung bình, 2 Bài luận Khó |
| Writing THPT | 1 Đoạn văn Dễ và 1 Trung bình, 1 Thư/Email Dễ và 1 Trung bình, 1 Tóm tắt Trung bình và 1 Khó, 2 Bài luận Khó |

Mỗi bài được tính một lần theo dạng chính. Các dạng thành phần của bài kết hợp vẫn tìm được trong bộ lọc. Hai đề thi thử không tính vào Gym. 12 bài Reading cũ dùng cấp đã gắn và còn chờ hiệu chuẩn độ khó theo từng cấp. Với mục tiêu bảy bài mỗi cấp, Listening còn thiếu năm bài THCS và năm bài THPT.

Gói `content-packs/gym-school-practice-001` dùng bốn tệp tách theo kỹ năng và cấp. Dry run trên kho kiểm thử có bốn tệp hợp lệ, 16 bài và 123 câu, không có lỗi hay trùng lặp. Báo cáo QA có 16 cảnh báo thiếu trường hướng dẫn riêng và 52 cảnh báo lời giải ngắn. Lời giải trong từng mục giải thích đáp án theo ngữ cảnh. Cần đối chiếu kho đích và duyệt lại nội dung trước khi xuất bản.

## Hai đề thi thử

| Đề | Phiên bản biên tập | Số mục | Điểm gốc | Điểm bản làm |
| --- | --- | ---: | ---: | ---: |
| Hưng Yên 2026–2027 | Lược 3 phần Nghe, giữ câu D.I.2 để đọc và bỏ điểm | 71 | 20 | 15,8 |
| Đà Nẵng 2025–2026 | Đủ 4 phần, một bản thu cho cả phần Nghe | 111 | 100 | 100 |

Cả hai đề dùng 150 phút, thang điểm nội bộ nguyên và mẫu số của snapshot. Đề Đà Nẵng giữ barem đoạn văn 30/30/30/10, sửa tiêu chí nội dung về ô nhiễm nhựa. Đề Hưng Yên chấp nhận các biến thể có căn cứ trong tài liệu đối chiếu, gồm hai chọn lựa ở B.I.4, B.I.6 và C.I.8. Hai đề lưu bài viết đã nộp với điểm tổng chờ chấm nếu có bài viết cần xử lý.

Bản MP3 Đà Nẵng khớp SHA-256 từ gói nguồn, dài khoảng 21:54. Lần phát thứ hai của ba phần bắt đầu khoảng 03:45, 09:44 và 16:15. Bản thu đã có hai phút kiểm tra ở cuối. Dùng nguyên file gốc một lần, giữ cùng một player khi chuyển câu trong phần Nghe. Hưng Yên dùng bản lược Nghe vì chưa có xác nhận quyền phát đúng ba bản Cambridge. Trường hợp khôi phục đầy đủ dùng mã phiên bản mới, vẫn loại A.II.2 và D.I.2, tối đa 19,6.

Giữ JSON biên tập, câu trả lời, bản scan, PDF gốc và hồ sơ âm thanh trong thư mục biên tập. Nạp đề bằng `npx tsx scripts/stage-hsg-mock.ts <đề.json>` để dry run, sau đó dùng `--apply-draft` và `--publish-draft` theo từng môi trường đã kiểm. Việc thay bản hiện tại dùng `--replace-version` với phiên bản dự kiến để giữ mẫu số của lượt cũ. Dữ liệu mẫu khởi tạo riêng cho kiểm thử, không cần chạy seed.

## Giao diện và quyền truy cập

- Mỗi danh sách Gym dùng ba nhóm checkbox, tìm kiếm, trang kết quả và điểm tổng lấy theo lượt nộp của tài khoản. Điểm Writing dùng kết quả hợp lệ hoặc hiển thị Chờ chấm.
- About dùng chân dung hiện có, câu chuyện và hồ sơ người sáng lập đọc trực tiếp trên trang.
- Khung Giáng sinh dùng khoảng giờ Việt Nam từ 09/12/2026 đến hết 26/12/2026 theo cấu hình sẵn có. Giao diện làm bài, quản trị và kết quả dùng bề mặt ổn định.
- Từ vựng tách hai tab Học & ôn và Tự chọn từ. Luồng học dùng kho và lịch ôn hiện có. Chính sách lưu tiến độ theo trình duyệt áp dụng như trước.
- Mã đáp án, biến thể, barem và transcript không có trong dữ liệu phòng thi trước nộp. Phần xem lại yêu cầu đúng tài khoản sở hữu lượt đã nộp.

## Điều kiện phát hành

Hoàn tất bài nghe bổ sung với chứng cứ quyền phát của từng đoạn, tọa độ câu trả lời và kiểm thử chấm đủ mười câu. Xác nhận quyền tái sử dụng bản ghi Đà Nẵng trước khi chuyển tài sản từ Preview được bảo vệ ra public. Đối soát kho Production, điểm khôi phục và dữ liệu lịch sử trước khi ghi. Thống kê trên đây lấy từ Neon Preview.

## Ảnh kiểm thử

Ảnh trước lấy từ bản `9fe3a12` chạy trên cùng dữ liệu thử. Ảnh sau dùng Chrome ở 1440 px, và kiểm bộ lọc ở 320 px cùng 390 px.

| Màn hình | Trước | Sau sáng | Sau tối |
| --- | --- | --- | --- |
| Gym Reading | [Trước](evidence/gym-holiday/before-gym-light.jpg) | [Sáng](evidence/gym-holiday/after-gym-light.jpg) | [Tối](evidence/gym-holiday/after-gym-dark.jpg) |
| Gym Listening | [Trước](evidence/gym-holiday/before-listening-light.jpg) | [Sáng](evidence/gym-holiday/after-listening-light.jpg) | [Tối](evidence/gym-holiday/after-listening-dark.jpg) |
| Từ vựng | [Trước](evidence/gym-holiday/before-vocabulary-light.jpg) | [Sáng](evidence/gym-holiday/after-vocabulary-light.jpg) | [Tối](evidence/gym-holiday/after-vocabulary-dark.jpg) |
| About | [Trước](evidence/gym-holiday/before-about-light.jpg) | [Sáng](evidence/gym-holiday/after-about-light.jpg) | [Tối](evidence/gym-holiday/after-about-dark.jpg) |
| Trang chủ | [Trước](evidence/gym-holiday/before-home-light.jpg) | [Sáng](evidence/gym-holiday/after-home-light.jpg) | [Tối](evidence/gym-holiday/after-home-dark.jpg) |
| Contests THCS | [Trước](evidence/gym-holiday/before-contests-light.jpg) | [Sáng](evidence/gym-holiday/after-contests-light.jpg) | [Tối](evidence/gym-holiday/after-contests-dark.jpg) |
| Wiki | | [Sáng](evidence/gym-holiday/after-wiki-light.jpg) | [Tối](evidence/gym-holiday/after-wiki-dark.jpg) |

Bộ lọc Writing [320 px](evidence/gym-holiday/after-writing-320-filters.jpg) · [390 px](evidence/gym-holiday/after-writing-390-filters.jpg).
