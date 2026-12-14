# Triển khai phòng luyện Gym

## Kết quả dry run trên Neon QA

Dữ liệu Preview của dự án Vercel Gym Lexico có 119 bài công khai trước khi đổi. Dry run giữ nguyên 96 bộ từ 8 đến 10 câu, đóng lượt luyện mới ở 23 bài và đề xuất 5 bộ kế nhiệm. Số bài công khai sau khi áp dụng là 101, trước khi thêm ba bộ kiểm thử riêng. Đề Writing chấm rubric đọc từ danh mục Writing hiện có và không nằm trong số 119 bài lấy từ bảng Problem.

| Bộ kế nhiệm | Số câu | Số phút |
| --- | ---: | ---: |
| gym-v2-c6fadafa9a18e91d | 10 | 10 |
| gym-v2-cc118833f0968cb1 | 10 | 10 |
| gym-v2-113138dbdbe9096b | 10 | 10 |
| gym-v2-ca382447c35b1929 | 8 | 14 |
| gym-v2-66816444adb353df | 10 | 13 |

Báo cáo dry run đầy đủ ghi từng slug, số Gym, số câu trước và sau, bộ kế nhiệm, thời lượng, lượt đã nộp và lượt còn mở. Tạo lại báo cáo khi đổi cơ sở dữ liệu. Hai slug trong đặc tả là `xl001-mcq-b2-02` và `pack-002-error-identification-002-set-02` không có ở Neon QA này. Bài QA Error Identification dùng nguồn chính thức trong kho gồm Q6 “Not only he solved…” và Q7 “The committee consists of ten member…”.

Lần rà phát hành trên Neon Production thấy 926 bài công khai có cấp Gym hoặc nhãn cấp hợp lệ. `xl001-mcq-b2-02` có bốn câu và chín lượt đã nộp. `pack-002-error-identification-002-set-02` có năm câu, Q6 chưa có các phần A–D và Q7 vẫn dùng câu “The data shows…”. Các nguồn Guided Cloze nhỏ có cặp 4 + 4 cùng cấp, dạng, độ khó và gói. Ví dụ, `xl001-guided-cloze-b2-02` và `xl001-guided-cloze-b2-03` đều thuộc THCS. Chỉ coi đây là kiểm kê trước chạy; các bộ kế nhiệm thực tế do dry run trên đúng dữ liệu xác định.

Bản ghi đối chiếu sau chạy trên Neon QA xác nhận giữ nguyên 119 định danh Gym/slug, 1.012 bản ghi câu hỏi, 12 lượt đã nộp, 88 câu trả lời và 11 bản ghi lượt có giờ trước đợt đổi. Lượt mới dùng ID và slug mới. Cờ lưu trữ của Gym giữ nguyên vòng đời biên tập của bộ cũ để phục vụ lịch sử đề thi và lượt có giờ đã mở. Lượt cũ vẫn được chấm theo ID câu và thời hạn ban đầu.

## Thứ tự áp dụng

1. Dùng bản sao hoặc nhánh Neon Preview đúng dự án. Sao lưu bảng liên quan và ghi mã bản sao lưu. Đối chiếu `DATABASE_URL` và `DIRECT_URL` cùng nhánh/cùng cơ sở dữ liệu. Giữ `SESSION_SECRET` hiện tại để xác thực phiên đã mở.
2. Xem trạng thái Prisma và áp dụng migration `20261214000000_add_gym_retirement` bằng `npm run prisma:deploy`. Migration thêm hai cột phục vụ danh mục Gym.
3. Tạo báo cáo, rà các dòng ghép và dòng còn thiếu. Xem nguồn, đáp án, số câu, thời lượng và số lượt trước khi chấp nhận. Lệnh chạy với môi trường đã cấu hình:

   ```powershell
   node --import tsx -r tsconfig-paths/register scripts/plan-gym-exam-mode.ts --dry-run gym-preview-plan.json
   ```

   Phạm vi dùng cấp Gym đã cấp, nhãn cấp duy nhất hoặc cấp từ metadata Listening hợp lệ. `summary.outsideGym` đếm bài công khai chưa có căn cứ vào Gym và các dòng đó không có trong danh sách đóng lượt mới. Nếu `missingErrorReplacement` là `true`, cần xử lý bộ kế nhiệm có đủ Q6 và Q7 trước khi chạy `--apply`.

4. Phát hành mã áp dụng rule lưu trữ Gym. Đặt `GYM_EXPECTED_DATABASE_HOST` đúng với máy chủ không qua pooler đã sao lưu. Chạy dưới quyền quản trị nội dung, với ID quản trị và mã bản sao lưu đã đối chiếu:

   ```powershell
   node --import tsx -r tsconfig-paths/register scripts/plan-gym-exam-mode.ts --apply gym-preview-plan.json ADMIN_ID BACKUP_MARKER
   ```

   Lệnh xác minh fingerprint từ báo cáo, ghi bộ kế nhiệm ở trạng thái duyệt, chạy Content QA rồi mới chuyển trạng thái và đóng lượt mới ở bộ cũ trong cùng giao dịch. Chạy lại cùng báo cáo đã áp dụng không tạo thêm bộ. Khi QA phát hiện lỗi, sửa nguồn hoặc tách lại nhóm rồi tạo dry run mới.

5. Xác minh đường dẫn Gym, kết quả đã lưu, đồng hồ, direct link, canonical và sitemap. Chỉ dùng báo cáo Preview để quyết định có chạy đợt Production hay không. Khi phát hành Wiki, điền ngày phát hành thực tế cho `READING_HSG_PUBLISHED_AT` và ngày cập nhật của ba bài đã biên tập trong các biến tương ứng ở `.env.example`.

## Hoàn tác

Dùng cùng báo cáo đã áp dụng và mã bản sao lưu đã đối chiếu:

```powershell
node --import tsx -r tsconfig-paths/register scripts/plan-gym-exam-mode.ts --undo gym-preview-plan.json ADMIN_ID BACKUP_MARKER
```

Lệnh mở lại các bộ cũ thuộc kế hoạch và đóng lượt mới ở các bộ kế nhiệm. Các bản ghi và kết quả của cả hai phiên bản được giữ. Có thể lùi bản triển khai sau bước hoàn tác. Giữ migration bổ sung để phiên bản hiện tại vẫn đọc được dữ liệu nếu cần triển khai lại.
