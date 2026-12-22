# Chấm Writing theo đề

## Barem và dữ liệu lưu

| Đề | Dữ liệu chấm và cách hiển thị |
| --- | --- |
| Hà Nội 2025–2026 | Rubric Englishphile. Nghị luận 200–250 từ. Bốn tiêu chí 10/7/6/7 đơn vị nguyên. Bài viết tối đa 3,0 và bài thi tối đa 17 điểm. Ví dụ 23 đơn vị hiển thị 2,3. |
| Nghệ An 2026–2027, Bảng A | Barem thi thử bổ sung. Thư khoảng 80–100 từ, 7/4/4/5 đơn vị. Lựa chọn truyện 200–250 từ và có câu mở bắt buộc, 10/6/7/7. Lựa chọn nghị luận ít nhất 250 từ, dùng rubric của lựa chọn trong snapshot. Hai bài viết tối đa 20 và 30 điểm, toàn bài có Nghe tối đa 200. Barem lưu chưa quy định bước điểm riêng nên giữ độ phân giải điểm hiện hành. |
| Gym Writing | Giữ hợp đồng /30, bốn mục 9/9/9/3 và lưu điểm đến một chữ số thập phân. Mục ngôn ngữ gồm từ vựng /4 và ngữ pháp /5. Mỗi lỗi chính tả hoặc dấu câu đã đối chiếu trừ 0,5 hoặc 1 điểm ở mục chính tả và trình bày theo mức độ. Dùng dạng bài, câu hỏi và độ dài từ ngân hàng trên server. Mục chưa biết được để trống khi chấm. Mức tối thiểu 80 và tối đa 700 từ để gửi một bài Gym vẫn áp dụng. |

Các định nghĩa bù cho snapshot cũ chỉ áp dụng đúng phiên bản và ID đã đối chiếu. Phiên bản khác có thể lưu `writingTask` trong JSON của câu hoặc lựa chọn, với các yêu cầu có ID ổn định, thể loại, độ dài, người nhận, giọng điệu, câu mở và bước điểm nếu có. Đề không ghi đích độ dài thì không hiện một mốc suy diễn. Bài luyện tập, đề riêng, barem gốc và bài mẫu lưu trong hệ thống hiện hành. Rubric chính thức chỉ được gắn nhãn đó khi có căn cứ đúng đề. [Hướng dẫn nguồn và barem bổ sung Nghệ An](HSG_NGHE_AN_2026_2027_MOCK.md)

Cách đếm hiện hành cho Viết là một đơn vị cho mỗi chuỗi ký tự liên tục giữa khoảng trắng. Contraction, từ gạch nối và chữ số viết liền tính một đơn vị. Tiêu đề, lời chào, chữ ký và dấu câu đứng riêng được tính nếu được gõ trong câu trả lời. Hai snapshot hiện tại không khai báo cách đếm riêng cho các mục đó. UI dùng cùng hàm với server. Bản tách đoạn nhận xét dùng các dòng có nội dung và giữ offset UTF-16 trong bài nguyên văn. Chuỗi xuất hiện nhiều lần cùng dòng vẫn dẫn về dòng đó. Hệ thống bỏ trích dẫn không xác minh được. Điểm chỉ được lưu khi vẫn đủ điểm và lý do theo mọi tiêu chí, trạng thái từng yêu cầu và bước sửa.

Điểm và feedback của Contest ghi cùng lần hoàn tất claim trong JSON `TimedMockAttempt.result`. Phiên bản rubric được lưu theo snapshot. Mở bảng điểm hoặc trang xem lại chỉ đọc dữ liệu. Lượt cũ giữ nguyên điểm đã lưu, không gọi lại AI. Lượt lỗi giữ bài đã nộp và điểm sơ bộ. Nghệ An gửi hai bài cần chấm trong một lần gọi. Retry dùng cùng reservation người học, còn bộ đếm provider tăng khi chuẩn bị một request mới đã được cả quota và rate limit cho phép. Lease hết hạn hoặc đã bị thay thế không có quyền hoàn tất lần chấm cũ.

Các bản hướng dẫn chấm Việt Nam cho thấy tỉ trọng thay đổi theo đề và theo dạng đoạn văn hay bài luận. Chúng được dùng để đối chiếu cách viết rubric. Khung Cambridge gợi ý xem hiệu quả giao tiếp theo thể loại và người đọc. Mô tả của IELTS gợi ý cách nêu mức đạt quan sát được. Điểm Englishphile giữ thang gốc của từng đề. [Hà Nam](https://www.studocu.vn/vn/document/truong-trung-hoc-pho-thong-chuyen-le-hong-phong/on-tap-tieng-anh/dap-an-chinh-thuc-ky-thi-tuyen-sinh-lop-10-chuyen-2025/171532597) · [Quảng Nam](https://fr.scribd.com/document/772549367/De-Tuyen-Sinh-10-TIENG-ANH-Chuyen-Quang-Nam-24-25) · [Đồng Nai](https://www.scribd.com/document/744547704/FILE-20230428-230059-EdnyU) · [Cambridge](https://www.cambridgeenglish.org/images/600976-teacher-guide-for-writing-c1-advanced.pdf) · [IELTS](https://ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf#page=7)

## Bật thử và quay về

- Gym Writing dùng hai lượt chấm như Timed Mock khi dịch vụ chấm được cấu hình. Lượt đầu kiểm tra lỗi và gợi ý cách diễn đạt. Lượt sau đối chiếu yêu cầu đề và xếp mức theo tiêu chí. Máy chủ tính điểm từ các mức, lỗi đã đối chiếu và độ dài bài.
- Đặt `WRITING_GRADER_V2_ENABLED=0` để tạm ngưng chấm Gym Writing cho học viên. Học viên vẫn lưu được bài và xem các lượt cũ. Admin vẫn dùng được dịch vụ chấm khi đã được cấu hình. Mỗi lời gọi nhà cung cấp của học viên dùng hạn mức hệ thống trong cùng một lượt chấm.
- Không có thay đổi Prisma hay migration mới. Database Preview mới cần chạy các migration đã có trước khi nạp fixture. Không chạy seed trên dữ liệu đang dùng.
- Mỗi lời gọi nhà cung cấp có thời gian chờ tối đa 50 giây. Lượt soát lỗi cho một đề dùng tối đa 2.500 token đầu ra và lượt đánh giá dùng tối đa 1.600 token. Schema và kiểm tra căn cứ cùng chạy trên server. Smoke với Workers AI có thể bật riêng bằng `WRITING_PROVIDER_SMOKE=1 npm test -- src/lib/timed-mock/writing-feedback.test.ts` cùng biến provider của Preview. Chỉ dùng bài tự soạn. [Cloudflare Workers AI JSON Mode](https://developers.cloudflare.com/workers-ai/features/json-mode/)
- Giữ tệp dữ liệu riêng và kết quả thô ngoài Git. Dùng số tổng hợp khi đối soát quota. Khảo sát provider không được dùng khóa Production cho Preview.

## Hiệu chuẩn ngoại tuyến

Chuẩn bị khoảng 40–60 bài được phép sử dụng, đã bỏ thông tin nhận dạng. Bao phủ đoạn văn, luận, thư, truyện, bốn mức năng lực và các trường hợp sát biên độ dài hoặc thiếu một yêu cầu. Cần hai điểm độc lập theo từng tiêu chí cùng điểm đối soát. Giữ bài neo và holdout tách theo tác giả hoặc nhóm bài gần trùng. Thống nhất dung sai thang gốc và tiêu chí pilot trước khi xem holdout. Khi thiếu bài ở một thể loại, báo cỡ mẫu và chưa kết luận cho nhóm đó.

Chạy baseline và v2 trên cùng bài holdout, lấy điểm theo rubric gốc và lặp lại trên một số bài. Trích riêng điểm số vào JSON riêng, sau đó chạy `npx tsx scripts/benchmark-writing.ts <đường-dẫn-tệp-riêng>`. Công cụ chỉ đọc file và in các chỉ số tổng hợp. Nó nhận `kind` là `synthetic` hoặc `teacher` và mảng `items`:

```json
{
  "kind": "synthetic",
  "items": [
    {
      "id": "example-1",
      "group": "example-group-1",
      "split": "holdout",
      "genre": "paragraph",
      "tolerance": 1,
      "criteriaMax": {"content": 10},
      "reference": {"content": 7},
      "baseline": [{"content": 5}],
      "upgraded": [{"content": 7}, {"content": 6}],
      "feedback": {"upgraded": {"followsTask": true, "quotesAccurate": true, "labelsAppropriate": true, "actionable": true}}
    }
  ]
}
```

Với `teacher` cần thêm `independent` gồm đúng hai bộ điểm. `reference` là điểm đối soát. Mỗi phiên bản dùng lượt dự đoán đầu để tính MAE, độ lệch có dấu và tỉ lệ trong dung sai. Các lượt còn lại đo biên dao động. Bảng theo thể loại và tiêu chí giữ thang điểm gốc. MAE và độ lệch chuẩn hóa được báo theo tỷ lệ trần điểm. QWK có thể bổ sung sau khi chốt bậc điểm và có đủ mẫu. Giáo viên lấy mẫu nhận xét để chấm độc lập bốn mục bám yêu cầu, trích đúng, phân biệt lỗi với gợi ý và khả năng áp dụng.

Mốc pilot đề xuất gồm MAE tổng ≤ 8% trần, độ lệch có dấu tuyệt đối ≤ 3% trần, các nhóm đủ mẫu giữ hoặc cải thiện so với baseline, không hiển thị trích dẫn sai và ít nhất 85% phản hồi được đánh giá cụ thể và dùng được. Fixture tổng hợp xác minh phép tính và phát hiện hồi quy. Độ khớp thực tế đang ở trạng thái **chưa hiệu chuẩn với giáo viên**. [ETS](https://www.ets.org/pdfs/about/cr_best_practices.pdf) · [EEF](https://educationendowmentfoundation.org.uk/education-evidence/guidance-reports/feedback) · [Nghiên cứu hiệu chuẩn đối chiếu giáo viên](https://www.mdpi.com/2227-7390/14/17/3033)
