# Nạp đề thi lưu trữ vào Contests

Mỗi manifest `englishphile-timed-mock-batch/v1` có một danh sách `entries`.
Đặt manifest cạnh các tệp đề, mỗi tệp mang đúng tên `<slug>.json`.
Giữ đề, khóa, quyền sử dụng và nguồn kiểm chứng trong kho biên tập riêng.
Git chỉ chứa dữ liệu mô phỏng phục vụ kiểm thử.

## Dữ liệu và thang điểm

- `registration` chứa `version: 1`, slug ASCII, cấp `THCS` hoặc `THPT`, loại
  `CHUYEN`, `HSG` hoặc `HSGQG`, thời lượng, `scoreScale`, số câu và điểm gốc.
  Chuyên Anh vào lớp 10 thuộc THCS. HSG Quốc gia thuộc THPT.
- `provinceCode` nằm ngoài `registration`. Khi hồ sơ xác nhận một địa phương,
  dùng mã trong `src/lib/contest-province.ts` như `ha-noi` cho các trường ở Hà Nội.
  Giữ địa danh theo hồ sơ nguồn, kể cả tên tỉnh trước sáp nhập. Với đề toàn quốc,
  liên tỉnh hoặc chưa xác minh địa phương, để trống trường này hoặc dùng `null`.
  Manifest cũ vẫn hợp lệ. Mã tỉnh/thành được lưu cùng hồ sơ Contest, bên ngoài
  bản đề và bản chụp lượt làm.
- Điểm lưu dưới dạng số nguyên theo hệ số 1, 10 hoặc 100. Ví dụ với hệ số 10,
  25 đơn vị là 2,5 điểm. Tổng điểm và số câu của đề luyện cộng phần lược phải
  bằng số liệu gốc. Mỗi phần lược có tên, lý do, loại, số câu và điểm nguồn.
- Nếu tài liệu chỉ đủ để làm bản luyện, dùng `practiceScoring` với `questions`, `points`,
  `basis` và `scopeNote`. Ghi rõ cách tính và những phần thiếu hoặc chưa xác minh
  để học viên thấy ở phòng thi và kết quả. Giữ trống `originalPoints`,
  `originalQuestions` và danh sách phần lược theo barem. Số câu và điểm luyện
  phải khớp các câu thực tế và tổng điểm tính được.
- Hồ sơ có đơn vị tổ chức, niên khóa hoặc năm thi, lớp, bảng và mã đề nếu có,
  SHA-256 tệp JSON và ít nhất một nguồn có URL bài, URL tệp, SHA-256 của tệp
  gốc, trang đề và trang khóa nếu biết. Ghi rõ `OFFICIAL`, `SUGGESTED`,
  `EDITORIAL` hoặc `MISSING`. Mỗi đề có cấu trúc `mockPaperSchema` với số câu
  in trên đề, ngữ liệu, khóa và rubric theo từng đề.
- Hai đề có cùng slug, cùng định danh kỳ thi hoặc dấu vân tay ngữ liệu trùng
  được báo riêng. Dấu vân tay sử dụng dữ liệu học viên thấy và bỏ qua khóa
  đáp án, mã phiên bản, mã nội bộ và trọng số. Vẫn đối chiếu các bản scan, mã
  đề khác và nguồn thiếu trang trong hồ sơ biên tập.

## Chạy kiểm tra, tạo nháp và mở đề

```powershell
npx tsx scripts/stage-mock-batch.ts <manifest.json>
npx tsx scripts/stage-mock-batch.ts <manifest.json> --check-existing --target-host <host>
npx tsx scripts/stage-mock-batch.ts <manifest.json> --apply-draft --target-host <host>
npx tsx scripts/stage-mock-batch.ts <manifest.json> --publish-draft --target-host <host>
```

Lệnh mặc định chạy không DB. Lệnh có DB đối chiếu hostname đích với
`DIRECT_URL`, hoặc dùng `DATABASE_URL` khi thiếu `DIRECT_URL`. Báo cáo dùng
mã trạng thái theo từng mục và mã thoát khác 0 khi có mục lỗi. Tạo nháp dùng
`DRAFT/UNLISTED`. Lần nhập lại ghi nhận bản trùng mà không tạo bản ghi mới.
Nếu một slug đã có phiên bản hoặc nội dung khác, mục đó dừng để đối soát.

Chỉ mở đề sau khi kiểm tra nháp trên Preview cô lập. Ghi tham chiếu evidence
vào `review.contentAndKey`, `review.sourceRights`, `review.preview` và
`review.listening` nếu đề có audio. Xác minh nhà tổ chức, đúng mã đề, khóa,
trọng số, kết quả tối đa, phương án thay thế, phần lược và quyền sử dụng.
Kiểm tra audio và bản chép lời khi áp dụng. Trước khi ghi Production, xác
nhận DB, snapshot hoặc PITR và bản xuất dữ liệu theo quy trình bàn giao.

Phòng thi đọc metadata phân loại và thang điểm từ đề. Lượt làm giữ bản chụp
của đề và thang điểm lúc bắt đầu. Lệnh `scripts/stage-hsg-mock.ts` vẫn phục
vụ các edition cũ. Các màn hình biên tập Contest phổ thông từ chối thay đổi
cấu trúc hoặc mở trực tiếp một phòng thi timed mock.
