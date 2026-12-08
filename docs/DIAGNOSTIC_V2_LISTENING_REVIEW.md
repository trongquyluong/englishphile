# Diagnostic V2 · Kiểm kê đề Nghe và hàng duyệt dải trên

## Bộ tính điểm hiện hành

| Bản thu | Câu | Mức thiết kế | Bằng chứng trong câu hỏi |
| --- | ---: | --- | --- |
| Welcome | 2 | A1 | Tên người và nơi ở mới |
| Where Are You? | 2 | A1 | Phòng người nói đang ở và công dụng của một phòng |
| Where Is the Gym? | 2 | A2 | Định vị theo hướng dẫn và xác định mục đích xuyên suốt hội thoại |
| Are You Free on Friday? | 2 | A2 | Lý do vướng lịch và nhận ra cách hai người đổi kế hoạch |
| How Do I Continue a Conversation in English? | 3 | B1 | Vấn đề của người hỏi, áp dụng lời khuyên và thái độ với cách phát âm |
| A Living Science Exhibit Grows at a Museum | 3 | B2 | Suy luận cách tham gia, quan hệ nhân quả và mục đích của ví dụ |
| Tổng | 14 | 6 bản | Bốn câu A1, bốn A2, ba B1 và ba B2. C1/C2 chưa có câu tính điểm |

### Khoảng trống dải trên

- **B2** có ba câu trên một phóng sự. Chưa đo lập luận qua hai nguồn độc lập, thay đổi lập trường qua lượt nói, hay quan hệ giữa lập luận chính và ví dụ trái chiều.
- **C1** chưa có mẫu tính điểm. Cần thêm phỏng vấn hoặc thảo luận dài có lập luận phát triển gián tiếp, điều kiện và nhượng bộ. Cần đối chiếu với B2 bằng nhiều nguồn tương đương.
- **C2** chưa có mẫu tính điểm. Cần bằng chứng từ nhiều người nói và thể loại cho hàm ý thực dụng, thái độ tinh tế và tín hiệu sửa hoặc mở rộng ý. Cần kiểm định phân biệt với C1, điểm trần, nhóm giọng và tác động của kiến thức chuyên ngành.

## Bộ chờ duyệt

| Ranh giới | Nguồn và trích đoạn gốc | Bằng chứng |
| --- | --- | --- |
| B2/C1 | NASA, Houston, We Have a Podcast, Spacesuits. 833,2–971,6 giây. Les Padilla và Gary Jordan | Bốn câu về ví dụ đeo găng, áp suất và oxy, bằng chứng từ so sánh hai bộ đồ và điều kiện giới hạn nhận định. [Tập gốc và transcript](https://www.nasa.gov/podcasts/houston-we-have-a-podcast/spacesuits/) |
| C1/C2 | NASA, Small Steps, Giant Leaps, Science in the 2020s. 132,3–239,9 giây. Michelle Thaller và Deana Nunley | Bốn câu về cách phản biện sự đánh đổi giữa dễ hiểu và chính xác, vai trò của ví dụ, thái độ với chi tiết khoa học và hàm ý của việc đổi cách giao tiếp. [Tập gốc và transcript](https://www.nasa.gov/podcasts/small-steps-giant-leaps/small-steps-giant-leaps-episode-34-science-in-the-2020s/) |

Các đoạn trích dùng cho mục đích giáo dục thuộc hướng dẫn sử dụng tư liệu của NASA, kèm ghi công từng tập và người nói. Đã cắt và mã hóa lại audio, giữ thứ tự lời nói và bỏ phần ngoài clip. Mốc mỗi đáp án trong hàng duyệt là số giây ở bản gốc. Người duyệt cần đối chiếu audio và transcript, kiểm tra sai lệch mốc, giọng, quyền tái sử dụng, khả năng chọn đáp án dựa trên bài nghe và độ phân biệt qua mẫu thật. [Hướng dẫn tư liệu NASA](https://www.nasa.gov/nasa-brand-center/images-and-media/).

Kho tài liệu chờ duyệt nằm ở `/admin/diagnostic-v2/listening`. Route audio cần quyền người duyệt pilot. Phần chấm vẫn dùng bộ 14 câu cũ và trả tối đa khoảng B1–B2. Hàng duyệt bổ sung 8 câu đề xuất, chưa đủ độc lập để kết luận C1 hoặc C2. Cần thêm nhiệm vụ, đối chiếu chuyên gia và kiểm định trên tập riêng theo [quy trình pilot kín](DIAGNOSTIC_V2_CLOSED_PILOT.md).
