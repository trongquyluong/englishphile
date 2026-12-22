# Review Record — `cogiang-gym-pack-001`

- **Ngày biên tập**: 2026-12-18
- **Trạng thái nhập liệu mặc định**: `NEEDS_REVIEW` (`isDiagnosticEligible: false`)
- **Tổng quy mô gói Gym**: 5 tệp JSON · **73 problems** · **785 questions**
- **Kết quả kiểm định tự động**: 0 lỗi schema, 0 lệch `skillType`/`difficulty`, 0 câu thiếu hướng dẫn/giải thích, 0 giải thích `< 25` ký tự, 0 lựa chọn trùng sau chuẩn hóa, 0 prompt trùng lặp, 0 trùng `slug` với 135 problem hiện có trong repo, 100% UTF-8 NFC.

Khi tích hợp vào repo, `PDF_IMPORT` được chuẩn hóa thành `PDF` ở hai tệp Đồng nghĩa/Trái nghĩa và Guided Cloze. Tám bài Phrasal Verbs và 18 bài Guided Cloze có cả hai nhãn THCS và THPT nên để trống cấp học chính, chờ người duyệt phân loại. Giải thích cho chỗ trống 8 của bài Guided Cloze về vận động và sức khỏe não được bổ sung ngữ cảnh đo thể tích.

## Chi tiết từng tệp và các điểm cần lưu ý khi duyệt

1. **`01-phrasal-verbs.json`** (8 problems · 140 questions · `PHRASAL_VERBS`):
   - Nguồn: `PRACTICE TEST ON PHRASE VERB` (trang 1–5).
   - Đã xóa sạch toàn bộ đáp án điền sẵn bị lẫn vào đề và hiệu đính các đáp án sai ngữ pháp/nhầm câu trong PDF gốc (Phần I câu 3, 12, 15; Phần II câu 1; Phần V câu 8; Phần VI câu 2, 10; Phần VII câu 10, 12, 16, 17; Phần VIII câu 3, 7, 19).
2. **`02-synonyms-antonyms.json`** (2 problems · 25 questions · `MULTIPLE_CHOICE`):
   - Nguồn: `[HSHK] SYNONYMS - ANTONYMS PRACTICE EXERCISES '22`.
   - Đã kiểm tra trực quan 100% từ ảnh render PDF để gắn thẻ `<u>...</u>` chính xác cho toàn bộ 25 câu.
   - Hiệu đính 2 lỗi in của bảng đáp án gốc trang 3: Phần I câu 2 (`B` → `C. stop working`), Phần II câu 1 (`A` → `C. indirectly`).
3. **`03-guided-cloze-25.json`** (18 problems · 170 questions · `GUIDED_CLOZE`):
   - Nguồn: `SECTION 02 GUIDED CLOZE & ERROR IDENTIFICATION` (18 trang).
   - Trong 25 bài đánh số của PDF gốc có **18 bài Guided Cloze** (số 1, 2, 4, 5, 7, 8, 11, 12, 13, 15, 16, 17, 18, 21, 22, 23, 24, 25) và **7 đoạn Error Identification** không có lựa chọn trắc nghiệm và không có đáp án gốc (số 3, 6, 9, 10, 14, 19, 20 — đã tách loại khỏi gói Guided Cloze).
   - Đã xử lý 20 ký tự Cyrillic giả dạng Latin (`В`, `С` → `B`, `C`), biên tập đáp án và giải thích tiếng Việt cho 170 chỗ trống, hiệu đính lỗi đánh số/in ấn gốc ở các bài 5, 7, 11, 12, 17, 22, 23, 24.
4. **`04-open-cloze-ambrosia-part1.json`** (23 problems · 230 questions · `OPEN_CLOZE`) & **`05-open-cloze-ambrosia-part2.json`** (22 problems · 220 questions · `OPEN_CLOZE`):
   - Nguồn: `(Ambrosia) Chinh phục Open Cloze có đáp án` (45 bài, 30 trang).
   - Đã làm sạch 100% header/footer lặp lại, ghép các đáp án bị gãy dòng (Bài 36 câu 9–10, Bài 41 câu 8), hiệu đính đáp án in sai/nhầm ngữ pháp (Bài 16 câu 6 `out` → `belting / singing`; Bài 18 câu 1 `impacts/effect` → `impacts / effects`; Bài 30 câu 10 `(al)though` → `although / though`), và chuẩn hóa chữ hoa/thường.
   - **Lưu ý duyệt**: Trong PDF gốc, **Bài 33** (`gym-ambrosia-open-cloze-33`) trùng nguyên văn đoạn văn và đáp án với **Bài 12** (`gym-ambrosia-open-cloze-12`). Cả hai hiện được giữ đủ ở trạng thái `NEEDS_REVIEW` để người duyệt quyết định ẩn hoặc giữ.
