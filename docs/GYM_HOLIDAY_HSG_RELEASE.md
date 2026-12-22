# Gym, Từ vựng, Giáng sinh và hai đề HSG THCS

Mốc so sánh là `9fe3a1270a8832a002444e98bb3e476baa342f9f`, sau PR #60. Kiểm thử dùng database Neon rỗng tạo riêng trên nhánh Preview, với tài khoản giả và nội dung nhập qua dry run, kiểm trùng và kiểm tra chất lượng. Bốn bài Listening, 12 bài Reading và 16 đề Writing được tái sử dụng. Các gói mới bổ sung 10 bài Listening, hai bài Reading và 14 bài Lexico, tổng cộng 223 câu. Hàng Writing dùng catalog luyện và bảng điểm bài viết hiện có.

## Kiểm kê Preview

| Kho | Cấp | Tổng | Dễ | Trung bình | Khó | Chưa xếp |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Listening | THCS | 7 | 2 | 3 | 2 | 0 |
| Listening | THPT | 7 | 2 | 3 | 2 | 0 |
| Reading | THCS | 7 | 1 | 0 | 0 | 6 |
| Reading | THPT | 7 | 0 | 1 | 0 | 6 |
| Lexico | THCS | 7 | 2 | 3 | 2 | 0 |
| Lexico | THPT | 7 | 2 | 3 | 2 | 0 |
| Writing | THCS | 8 | 2 | 4 | 2 | 0 |
| Writing | THPT | 8 | 2 | 3 | 3 | 0 |

| Kho / cấp | Từng dạng theo độ khó |
| --- | --- |
| Listening THCS | 1 Điền chỗ trống Dễ, 1 Trắc nghiệm Trung bình, 1 Đúng/Sai Khó, Kết hợp 1 Dễ, 2 Trung bình, 1 Khó |
| Listening THPT | 1 Điền chỗ trống Dễ, Trắc nghiệm 1 Dễ và 1 Trung bình, 1 Đúng/Sai/Không có thông tin Trung bình, Kết hợp 1 Trung bình và 2 Khó |
| Reading THCS | 6 Trắc nghiệm chưa xếp độ khó, 1 Đúng/Sai/Không có thông tin Dễ |
| Reading THPT | 6 Trắc nghiệm chưa xếp độ khó, 1 Ghép tiêu đề Trung bình |
| Lexico THCS | 2 Trắc nghiệm Dễ, 2 Biến đổi từ Trung bình, 1 Điền từ có lựa chọn Trung bình, 1 Điền từ tự do Khó, 1 Kết hợp Khó |
| Lexico THPT | 1 Trắc nghiệm Dễ, 1 Biến đổi từ Dễ và 1 Trung bình, 1 Điền từ tự do Trung bình, 1 Viết lại câu Trung bình, 1 Tìm lỗi sai Khó, 1 Kết hợp Khó |
| Writing THCS | 1 Đoạn văn Dễ và 1 Trung bình, 1 Thư/Email Dễ và 1 Trung bình, 2 Tóm tắt Trung bình, 2 Bài luận Khó |
| Writing THPT | 1 Đoạn văn Dễ và 1 Trung bình, 1 Thư/Email Dễ và 1 Trung bình, 1 Tóm tắt Trung bình và 1 Khó, 2 Bài luận Khó |

Mỗi bài được tính một lần theo dạng chính. Các dạng thành phần của bài kết hợp vẫn tìm được trong bộ lọc. Hai đề thi thử không tính vào Gym. 12 bài Reading cũ dùng cấp đã gắn và còn chờ hiệu chuẩn độ khó theo từng cấp.

Gói `content-packs/gym-school-practice-001` dùng bốn tệp tách theo kỹ năng và cấp. Dry run trên kho kiểm thử có bốn tệp hợp lệ, 16 bài và 123 câu, không có lỗi hay trùng lặp. Báo cáo QA có 16 cảnh báo thiếu trường hướng dẫn riêng và 52 cảnh báo lời giải ngắn. Lời giải trong từng mục giải thích đáp án theo ngữ cảnh. Cần đối chiếu kho đích và duyệt lại nội dung trước khi xuất bản.

Gói Listening Practice 002 có năm bài THCS, năm bài THPT và một bản ghi thật cho mỗi bài. Nguồn gồm VOA Learning English, NASA APPEL và USGS. Dùng các tập thay thế khi bản thu ứng viên không tải được hoặc có nhạc bên thứ ba. Mỗi câu có mốc đối chiếu trong hồ sơ biên tập. Dry run tạo đủ 10 bài và 100 câu, không có câu bị loại vì trùng. QA Preview có 0 lỗi và 20 cảnh báo. Nộp thử đủ 10 bài qua API đều đạt 10/10. Kiểm 10 checksum, HTTP 206, tua, một player mỗi bài và bộ lọc trả 7 bài mỗi cấp.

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

Đối chiếu lần cuối transcript, tên riêng và tiếng nền của 10 đoạn Listening trước khi phát hành. Xác nhận quyền tái sử dụng bản ghi Đà Nẵng trước khi chuyển tài sản từ Preview được bảo vệ ra public. Đối soát kho Production, điểm khôi phục và dữ liệu lịch sử trước khi ghi. Thống kê trên đây lấy từ Neon Preview.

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

## Kết quả chạy thử

- 26 bài bổ sung đã được nộp qua API trên Neon Preview và chấm đủ 223 câu. Kiểm điểm 0/10, nộp lại, xem lại lượt cũ và ngăn truy cập khi đổi tài khoản hoặc đăng xuất.
- Chrome kiểm các bộ lọc OR/AND, lịch sử trình duyệt, tải lại, xóa lọc, tham số lạ, 320 px, 390 px và reflow ở 720 px. Hai tab Từ vựng dùng được qua bàn phím, chọn từ qua tìm kiếm và giữ lựa chọn khi đổi kết quả.
- Hai đề giữ đúng 150 phút. Hưng Yên đạt 13,8 điểm khách quan trên mẫu số 15,8. Đà Nẵng đạt 90 điểm khách quan trên mẫu số 100. Đã kiểm phiên bản, biến thể đáp án, tự nộp khi hết giờ, Writing chờ chấm và quyền xem lại của chủ lượt. Kết quả Writing hoàn tất được kiểm ở bộ chấm với điểm rubric giả lập.
- [Vercel Preview được bảo vệ](https://englishphile-pr21b-preview-mt6zt72bvaztzy-9v0qimono.vercel.app) dùng cùng database Neon dành riêng cho các ca kiểm thử.

- Đổi giao diện giữa bài nghe giữ nguyên đáp án, deadline, vị trí audio và chiều rộng. Hoàn tất một lượt lật thẻ ghi lại tiến độ cho bộ từ.
- Đo năm yêu cầu đã làm nóng trên cùng máy với trang About. TTFB trung vị là 330 ms ở bản đối chiếu và 165 ms ở bản mới. Đây là số đo của máy kiểm thử local.
- Vercel Preview trả kết nối Neon, hai trang lọc Listening đều có bảy bài, hai thẻ thi thử xuất hiện ở Contests THCS, sitemap trả 200 và MP3 mẫu trả 206 cho yêu cầu Range.

## Đợt phát hành Production ngày 09/12/2026

Chủ site xác nhận quyền phát các tệp của đợt này trong bàn giao hotfix navbar. Phạm vi gồm mười đoạn Listening Practice 002 và MP3 đi kèm đề Đà Nẵng. Quyết định với Hưng Yên vẫn dùng phiên bản đã đối chiếu, lược phần Nghe, tối đa 15,8 trên 20.

Các tệp MP3 dùng đường dẫn cùng nguồn dưới `/media/listening/`, theo cơ chế phát đang dùng trên Production. Gói biên tập và dữ liệu chấm giữ trong quy trình nhập nội bộ. Tên riêng và lỗi nhận dạng rõ ràng được sửa trong bản chép lời dùng khi xem lại. Đối chiếu bản cắt với bản thu gốc, mốc của 100 câu và SHA-256 của từng MP3. Các nguồn công bố điều khoản tái sử dụng và credit tương ứng. [VOA Learning English](https://learningenglish.voanews.com/p/6861.html) · [NASA](https://www.nasa.gov/nasa-brand-center/images-and-media/) · [USGS](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)

Bản thu Đà Nẵng nguyên gốc dài 21 phút 54 giây và có SHA-256 `23613bb73d2bfcd80ed084070f7fca2ee7e57b8f735b1615618df523cb353e06`. Hai phiên bản đã kiểm là `da-nang-2025-26-original-audio-v1` và `hung-yen-2026-27-no-listening-v1`.

Trước khi nhập, đối chiếu tồn kho và lịch sử chấm trên nhánh Neon Production. Điểm khôi phục dùng snapshot thủ công tại mốc kiểm kê. Các gói Gym đi qua dry run và Content QA. Các đề được nạp nháp và kiểm phiên bản trước khi mở.
