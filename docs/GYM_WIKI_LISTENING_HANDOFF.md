# Bàn giao Gym, Listening và Wiki

Bản đối chiếu là `dd2d24845dbaa3e751a8a0d6b00885a233a75448` sau PR #59. Ảnh Reading và Listening đối chiếu cùng dữ liệu kiểm thử trên bản gốc. Ảnh About, mục lục Wiki và đường dẫn Letter đối chiếu với trang công khai trước thay đổi.

| Màn hình | Trước | Sau |
| --- | --- | --- |
| Gym Reading | [Ảnh trước](evidence/gym-wiki-listening/before-reading.jpg) | [Ảnh sau](evidence/gym-wiki-listening/after-reading.jpg) |
| Gym Listening | [Ảnh trước](evidence/gym-wiki-listening/before-listening.jpg) | [Ảnh sau](evidence/gym-wiki-listening/after-listening.jpg) |
| Về Englishphile | [Ảnh trước](evidence/gym-wiki-listening/before-about.jpg) | [Ảnh sau](evidence/gym-wiki-listening/after-about.jpg) |
| Mục lục Wiki | [Ảnh trước](evidence/gym-wiki-listening/before-wiki.jpg) | [Ảnh sau](evidence/gym-wiki-listening/after-wiki.jpg) |
| Wiki Letter | [Ảnh trước](evidence/gym-wiki-listening/before-letter.jpg) | [Ảnh sau](evidence/gym-wiki-listening/after-letter.jpg) |

## Pack Listening

[Manifest](../content-packs/listening-practice-001/manifest.json) mô tả bốn đề với 10 câu mỗi đề. [Hồ sơ nguồn](../content-packs/listening-practice-001/rights-evidence.json) ghi MP3 gốc, chính sách, credit, thời lượng, checksum và khoảng chứng cứ cho từng đáp án. Mốc trong hồ sơ tính từ đầu bản nguồn. Với NASA, trừ thời điểm bắt đầu đoạn cắt để xác định mốc trên player.

| Đề | Mức biên tập | Bản ghi |
| --- | --- | --- |
| Keeping a Conversation Going | THCS khởi động | VOA, toàn bộ 181,629 giây |
| An Outdoor Laboratory at a Museum | THCS nâng cao | VOA, toàn bộ 236,513 giây |
| Drones on the Night Shift | THPT nâng cao | NASA APPEL tập 157, đoạn 140,96–297,38 giây |
| Observing Earth from Orbit | THPT nâng cao | NASA APPEL tập 83, đoạn 77,98–292,03 giây |

Pack vào `NEEDS_REVIEW` qua đường nhập hiện có. Bốn đề đã qua dry run, nhập và QA trên PostgreSQL cách ly với 0 lỗi và 0 câu bị bỏ qua. Bốn lượt nộp đầy đủ đều đạt 10/10, gồm các biến thể `1½` và `CO₂`. Transcript chỉ xuất hiện trong lời giải của chủ lượt đã nộp. Browser kiểm được đúng một audio và một dòng credit khi đang làm mỗi đề.

## Phát hành nội dung

1. Trên môi trường đích, kiểm kê bằng `npm run db:stats` và tạo bản sao lưu bằng `npm run db:backup` trước khi nhập. Dùng `npm run db:export` nếu cần bản xuất để đối chiếu.
2. Sau khi giao diện đã hỗ trợ cả hai phiên bản, tải manifest và bốn tệp đánh số vào luồng Content Packs. So dry run với dự kiến 4 đề, 40 câu và xử lý mọi cảnh báo trùng lặp. Đọc hồ sơ nguồn, nghe trọn bản phát, đối chiếu từng mốc và ghi quyết định biên tập trước khi xuất bản.
3. Kiểm tra kho Gym, nội dung trước/sau nộp và đường dẫn xem lại của chủ lượt. Sau đó archive hai slug `phase2-listening-pilot-001-conversation-strategies` và `phase2-listening-pilot-001-living-science-exhibit` qua quản trị. Việc archive có thể phục hồi. Dùng hồ sơ lượt cũ để kiểm lại điểm và transcript.

## SEO và theo mùa

Hai bài Wiki có canonical tuyệt đối, Open Graph, Article và BreadcrumbList. Mốc cập nhật sẽ lấy từ lần xuất bản thực tế khi có bằng chứng. Bộ lọc và tìm kiếm có canonical về `/wiki`. Preview gửi `X-Robots-Tag: noindex, nofollow` và chặn crawl qua robots.txt. Sau khi phát hành, xác minh hai bài từ phiên khách trên Englishphile, kiểm tra sitemap rồi gửi bằng tài khoản có quyền Search Console.

Giáng sinh áp dụng trên Trang chủ, Về Englishphile và chỉ mục Wiki từ 00:00 ngày 09/12 đến trước 00:00 ngày 27/12/2026, giờ Việt Nam. Để kiểm thử ngoài khoảng đó, đặt `ENGLISHPHILE_CHRISTMAS_PREVIEW=1` cho local hoặc Preview. Production sử dụng duy nhất khoảng giờ đã cấu hình.

## Kiểm định Preview ngày 09/12/2026

[Preview dùng Neon riêng](https://englishphile-pr21b-preview-mt6zt72bvaztzy-5qfiw217v.vercel.app) trả 200 với `database: connected`. Chạy dry run và publish qua Content Packs trên Neon Preview. Bốn bài đủ 40 câu, 0 lỗi QA. Reading dùng bài *Cooling a street is more than planting trees*. Kiểm mục Contests, bộ lọc cấp và hai bài Wiki trên cùng Preview.

| Đề | Mốc kiểm nội dung | Kết quả nộp |
| --- | --- | --- |
| Keeping a Conversation Going | Kiểm trọn MP3 và 10 mốc trong hồ sơ | 10/10 |
| An Outdoor Laboratory at a Museum | Kiểm trọn MP3 và 10 mốc, gồm biến thể `1½` | 10/10 |
| Drones on the Night Shift | Câu hỏi của host tới hết đoạn ADS-B, 140,96–297,38 giây bản gốc | 10/10 |
| Observing Earth from Orbit | Câu hỏi về vai trò NASA tới hết phần SWOT, 77,98–292,03 giây bản gốc. Câu 8 gọi tên SWOT và câu 5 nhận `CO₂` | 10/10 |

Đối chiếu toàn bộ âm thanh bằng giải mã và nhận dạng lời nói có mốc, rồi so lại với transcript chính thức, credit và chính sách nguồn. Bốn MP3 tải từ Preview khớp SHA-256 và trả 206 khi tua. Mỗi đề hiển thị một player và 10 câu. Kiểm phát, tua và tốc độ trực tiếp trên trình duyệt. HTML và RSC trước nộp không chứa khóa đáp án. API và giao diện của chủ lượt hiển thị một đáp án đúng đại diện mỗi câu sau khi nộp, cùng transcript. Tài khoản khác nhận 404 qua API review. Sau khi archive thử cả hai đề 4 câu, mỗi chủ lượt vẫn xem được điểm 4/4 và transcript. Không dùng dữ liệu Production cho các lượt thử.
