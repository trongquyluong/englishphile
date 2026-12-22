# Bàn giao Reading, Writing và Contests

## Kiểm kê Production chỉ đọc

| Kho XL001 | B2 | C1 | C2 | Chuyên | HSG | Tổng bài / câu | Bài có lượt nộp |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Reading | 21 | 21 | 21 | 21 | 21 | 105 / 420 | 1 |
| Writing | 21 | 21 | 21 | 21 | 21 | 105 / 105 | 0 |

Mỗi ô có 20 bài từ bộ nguồn XL001 tương ứng và một bài từ bộ nguồn
`Englishphile Opening Launch Batch v1 (44 Approved)`. Tất cả đang ở trạng
thái `PUBLISHED` lúc kiểm kê. Sau khi bỏ đuôi tiêu đề để đối chiếu, 420 câu
Reading có tám mẫu stem. Không bài nào có cờ `isDiagnosticEligible` trong
hai nhóm này. Luồng chọn bài dùng cơ chế chọn dự phòng theo `PUBLISHED` của
diagnostic khi ngân hàng thiếu bài, vì vậy việc lưu trữ bài cũ dùng cùng
vòng đời nội dung với kho luyện, random và gợi ý.

## Phiên bản và mapping

Reading 1.0.0 ở [manifest](../content-packs/hsg-reading-001/manifest.json).
THCS có 43 câu trong sáu bài, THPT có 48 câu trong sáu bài. Mỗi bài có một
ngữ liệu, bốn lựa chọn A–D và giải thích nêu đoạn làm bằng chứng. Các
nguồn sau tham chiếu mật độ câu và cách tổ chức bài đọc. [Cambridge C1
Advanced](https://www.cambridgeenglish.org/exams-and-tests/qualifications/advanced/format/) ·
[Đề Hải Phòng](https://drive.google.com/drive/folders/1F8oDpVSrccNe7bCsKFzgv1StBoAY9C1S)

Writing V1 ở [danh mục Gym](../src/lib/hsg-writing-catalog.ts), tám đề
mỗi cấp. Bốn dạng có hai đề mỗi cấp. THPT có cả tóm tắt văn bản và tóm
tắt số liệu, mỗi dạng dùng barem riêng. Slug có hậu tố `-v1` để giữ
đúng đề ở thời điểm làm bài. Danh mục lưu đầu vào, người nhận nếu phù
hợp và barem tại máy chủ. Khi tắt V2, bài được lưu với trạng thái chưa
chấm và tiêu chí tự xem lại. Kho beta 10 đề chỉ mở lại từ “Bài viết đã lưu” theo chủ lượt.
API trả 410 cho lượt nộp mới vào các slug beta. [Đề HSGQG
2024–2025](https://vqa.moet.gov.vn/vi/news/tin-tuc-su-kien/de-thi-va-dap-an-ky-thi-chon-hoc-sinh-gioi-quoc-gia-thpt-nam-hoc-2024-2025-171.html) ·
[Đề HSGQG
2025–2026](https://vqa.moet.gov.vn/vi/news/tin-tuc-su-kien/de-thi-dap-an-ky-thi-chon-hoc-sinh-gioi-quoc-gia-thpt-nam-hoc-2025-2026-242.html)

Bảng dưới dùng để gợi ý bài luyện tiếp theo khi thay kho HSG. Điểm, câu
sai và lượt nộp vẫn gắn với slug cũ. Bài XL001 Reading mức B2, C1, C2 và
Chuyên được lưu trữ cùng mức HSG.

| Slug Reading XL001 cũ | Bài thực hành tiếp theo theo kỹ năng |
| --- | --- |
| `xl001-reading-hsg-01`, `-05`, `-15` | `hsg-reading-thpt-harbour-voices-v1` · Phân loại và góc nhìn |
| `xl001-reading-hsg-02`, `-11`, `-16` | `hsg-reading-thcs-river-ferry-v1` · Mốc thời gian và khả năng sử dụng dịch vụ |
| `xl001-reading-hsg-03`, `-12` | `hsg-reading-thpt-community-freezer-v1` · Chỉ số và khả năng tiếp cận |
| `xl001-reading-hsg-04`, `-10` | `hsg-reading-thpt-urban-heat-v1` · Suy luận về nhóm được hưởng lợi |
| `xl001-reading-hsg-06`, `-13`, `-18` | `hsg-reading-thpt-rain-ledger-v1` · Đo lường và giới hạn bằng chứng |
| `xl001-reading-hsg-07`, `-08`, `-20` | `hsg-reading-thpt-dune-walkway-v1` · Thay đổi vị trí và quan hệ nhân quả |
| `xl001-reading-hsg-09`, `-21` | `hsg-reading-thcs-street-mural-v1` · Quyết định thiết kế và mục đích tác giả |
| `xl001-reading-hsg-14`, `-19` | `hsg-reading-thcs-lunch-hour-library-v1` · Thử nghiệm và diễn giải khảo sát |
| `xl001-reading-hsg-17` | `hsg-reading-thpt-translating-jokes-v1` · Phản ứng người xem và ý định |

Với mọi `xl001-writing-<level>-<số>`, điểm đến luyện mới là
`/gym/writing`. Các dạng Letter/Email và Essay có nhóm tương ứng;
Briefing, Review, Report, Article và Proposal chuyển về toàn danh mục
để học viên chọn mục tiêu. URL xem lượt nộp tiếp tục dùng
`/problems/<slug>?submission=<id>` theo chủ lượt.

## Đối soát dọn kho

| Nhóm | Trước phát hành | Kết quả theo danh sách đã đối soát |
| --- | ---: | --- |
| Reading có đúng bốn câu PUBLISHED | 105 | Lưu trữ 105 bài. Một bài còn liên kết Contest Chuyên đã lưu trữ, giữ nguyên bộ câu hỏi và liên kết. |
| Reading có năm câu PUBLISHED | 2 | Hai bài Reading Pack 001 tiếp tục xuất hiện. |
| Reading HSG mới | 0 | 12 bài, 91 câu. Mỗi bài có chuỗi đáp án riêng. |
| Writing XL001 | 105 | Lưu trữ 105 bài. |
| Writing khác trong ngân hàng | 1 | Lưu trữ bộ năm đề theo quyết định biên tập bên dưới. |
| Gym Writing beta | 10 | Chỉ xem theo chủ lượt, giữ feedback đã lưu. |
| Gym Writing HSG | 16 đề trong mã | 8 THCS và 8 THPT. |

### Quyết định biên tập Writing

Rubric rà soát dùng cấp học, mục tiêu thể loại, yêu cầu và độ dài rõ, đầu
vào đủ dùng, barem riêng và quy trình học viên đang được hỗ trợ.

| Slug | Lý do ngừng mở lượt mới |
| --- | --- |
| writing-pack-001-writing-prompts-set-01 | Gộp năm đề, barem chung, thiếu cấp học và hướng dẫn còn phụ thuộc quy trình chấm đã ngừng. |
| machines-at-home | Thiếu cấp học, barem theo đề và cần sửa cách diễn đạt câu dẫn. |
| technology-and-social-interaction | Thiếu cấp học và barem theo đề. |
| technology-in-the-workplace | Thiếu cấp học, barem cho từng yêu cầu và yêu cầu triển khai cụ thể. |
| technology-and-inequality | Thiếu cấp học và barem định hướng so sánh hai quan điểm. |
| household-appliances-and-working-mothers | Thiếu cấp học và barem, phạm vi hai câu hỏi chưa nhất quán. |
| children-and-technology | Thiếu cấp học và barem, nhãn thể loại lệch yêu cầu chỉ hỏi vấn đề. |
| internet-and-socialising | Thiếu cấp học và barem định hướng thảo luận hai phía. |
| children-using-the-internet-unsupervised | Thiếu cấp học và barem liên kết vấn đề với giải pháp. |
| tv-video-games-and-mental-health | Thiếu cấp học và barem, câu dẫn cần sửa cách diễn đạt. |
| modern-technology-in-the-family | Thiếu cấp học, barem và phạm vi dẫn chứng. |

## Vận hành Preview và Production

- Preview dùng nhánh Neon riêng `preview-reading-writing-contests`. Điểm
  phục hồi `backup-before-reading-writing-preview` được tạo trước thao tác
  dữ liệu. Lệnh `db:backup` trong repo chỉ sao chép SQLite, nên bước này dùng
  snapshot của Neon. Fixture gồm ba snapshot đề thi công khai, ba sự kiện
  giả, một bài XL001 và các tài khoản thử nghiệm.
- Trước khi phát hành Production, tạo một điểm phục hồi Neon mới, chạy
  dry run trên môi trường đích và kiểm tra lại số lượng theo nguồn, slug,
  trạng thái và sự liên kết với đề thi.
- Chạy `npx tsx -r tsconfig-paths/register scripts/refine-hsg-content.ts --dry-run`.
  Thao tác nhập dùng `--import` với `HSG_CONTENT_ADMIN_ID` và
  `HSG_CONTENT_EXPECTED_HOST` của cơ sở dữ liệu đã sao lưu. Script xác minh
  checksum, dùng importer để dò trùng và mặc định nhập ở `NEEDS_REVIEW`.
  Sau khi người điều hành duyệt nội dung, publish qua `publish-safe` trong
  trang content pack hoặc dùng lệnh `--publish-safe` chạy cùng kiểm tra trong transaction. Xác nhận bản Production hỗ trợ xem lại lượt đã lưu trữ trước khi chuyển trạng thái kho cũ. `--preview-publish` là lệnh QA dành cho Preview.
- Chạy `--archive` khi đủ 12 bài thay thế đã publish và còn đạt QA.
  Phạm vi Reading dựa trên đúng bốn câu có trạng thái PUBLISHED, kể cả bài
  có thêm câu nháp. Phạm vi Writing gồm 105 slug XL001 và các slug có quyết
  định biên tập dưới đây. Tác vụ dùng kiểm tra trạng thái và audit của admin,
  có thể chạy lại. Với bài gắn contest, trạng thái ARCHIVED áp dụng cho bài
  luyện độc lập và giữ nguyên toàn bộ câu hỏi, liên kết, barem và snapshot
  của đề thi.
- Contests phân cấp ba đề thi thử hiện hành theo danh mục trong mã.
  Các cuộc thi còn lại thuộc cả hai cấp vì mô hình hiện tại không lưu
  cấp học của cuộc thi. Hai bộ lọc “Đang mở” và “Đang diễn ra” dùng chung
  quyền bắt đầu bài hiện hành và có nhóm hiển thị riêng.
