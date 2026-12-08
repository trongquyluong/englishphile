# Diagnostic V2 · Đặc tả và kế hoạch chuẩn hóa

Diagnostic V2 là bài xếp lớp cho Gym. Mỗi lượt ghi nhận riêng Nghe, Nói, Đọc và Viết. Đề pilot, đáp án và rubric tham chiếu CEFR để lấy mẫu năng lực. Mức và khoảng mức hiển thị là ước lượng từ mẫu hiện có. Việc mở công khai từng mức cần bằng chứng thích hợp với quyết định xếp lớp.

## Kiểm kê luồng cũ

- `DiagnosticAttempt.estimatedLevel`, `UserSkillProfile.estimatedLevel` và `UserTopicProfile.estimatedLevel` dùng kiểu `Difficulty`. `diagnostic.ts` lựa chọn câu, chụp đề đang làm, chấm, ghi hồ sơ và tạo gợi ý. `diagnostic-scoring.ts` dùng độ chính xác có trọng số và số câu làm được. `/diagnostic/start` và server action giữ luồng V1. `/diagnostic/result` gắn nhãn V1 và vẫn đọc bản ghi cũ qua DTO kiểm tra chủ sở hữu. Khi Nghe tắt, điều kiện chứng minh kết quả V1 an toàn vẫn áp dụng.
- Các consumer của `estimatedLevel` gồm trang kết quả V1, dashboard, trang analytics và chi tiết kỹ năng, bộ lọc gợi ý `/problems`, `src/lib/recommendations/index.ts` và export portable. Gym hiện dùng gợi ý theo lỗi sai, hồ sơ, chủ đề và mức độ luyện. V2 liên kết Gym với thẻ kết quả riêng và giữ các nguồn luyện V1. Use of English tiếp tục cung cấp tín hiệu bổ trợ từ hoạt động luyện, không tham gia suy mức bốn kỹ năng.
- `Difficulty` của kho có B2, C1, C2, CHUYEN, HSG. CHUYEN và HSG là nhãn luyện thi. `CefrLevel` mới có A1 đến C2. Quản trị chỉ gắn nhãn CEFR của bài luyện sau khi đối chiếu nội dung, dưới cờ pilot. Các cột hồ sơ V1 giữ giá trị và ý nghĩa lịch sử, kể cả khi bài luyện có nhãn CEFR mới.
- Writing hiện có bộ nhận xét luyện tập qua Cloudflare, cùng cơ chế quota và lưu bài. Điểm xếp lớp Viết V2 đến từ hai phiếu chấm người thật và phiếu phân xử nếu cần. Nói được chấm từ âm thanh. Use of English, bộ chấm AI, nhịp nói, transcript tự động và độ giống giọng bản xứ nằm ngoài phép tính xếp lớp.
- Kiểm kê tĩnh ở nhánh làm việc cho thấy hai bản thu của pack Listening PR20 có dữ liệu nguồn và đối chiếu transcript, với nội dung kho vẫn ở trạng thái chờ rà soát. Đề V2 lưu câu hỏi và quyết định phát hành riêng cho pilot cô lập, dùng lại hai tài sản VOA kèm câu hỏi mới. Kho Gym vẫn lọc bài `PUBLISHED` và cờ `LISTENING_LEARNER_ENABLED`. Nghe V2, audio và transcript đều đi qua cờ server này.

## Ma trận 4 kỹ năng × 6 mức

Các tên thang dưới đây là tham chiếu tới Companion Volume. Hành vi, nhiệm vụ và tiêu chí là thiết kế đề pilot, được diễn giải cho mục đích xếp lớp. Mức tối thiểu dùng khi xây dựng đề và chuẩn hóa. Với kỹ năng tiếp nhận, mỗi nguồn của mức phải đóng góp ít nhất một câu đúng. Với kỹ năng sản sinh, cần hai bài dùng được trong tuyến, đối chiếu từng tiêu chí và hai phiếu độc lập. Đối thoại tương tác là ô bằng chứng riêng trong Nói.

### Nghe

| Mức | Thang tham chiếu | Hành vi quan sát | Nhiệm vụ | Tiêu chí | Tối thiểu và điều kiện kết luận |
| --- | --- | --- | --- | --- | --- |
| A1 | Overall oral comprehension · understanding announcements and instructions | Nhận ra người, giờ, địa điểm trong lời nói rõ và chậm | Thông báo ngắn hoặc hội thoại quen thuộc | Chọn thông tin chính xác, dựa vào âm thanh | 4 câu trên 2 bản thu, mỗi bản có câu đúng, mốc pilot 3 câu và kết quả tuyến A2 kèm theo |
| A2 | Understanding conversation between other people · understanding announcements and instructions | Hiểu chỉ đường, mục đích và thay đổi kế hoạch | Hai đoạn hội thoại có tình huống và lượt nói rõ | Xác định ý chính, chi tiết và kết quả của kế hoạch | 4 câu trên 2 bản thu, mỗi bản có câu đúng, mốc pilot 3 câu. Khi sát ranh giới hiện A1–A2 nếu A1 đã được hỗ trợ |
| B1 | Overall oral comprehension · listening to audio media and recordings | Theo dõi ý chính và lý do trong lời kể hoặc lời khuyên rõ chuẩn | Bài nói ngắn, lời khuyên, bản tin quen thuộc | Nhận ý chính, lý do và ứng dụng trực tiếp | Cần 2 bản độc lập và đặt ngưỡng bằng chuyên gia để kết luận riêng. Pilot có 1 bản, chỉ góp vào khoảng B1–B2 |
| B2 | Listening to audio media and recordings · understanding conversation between other people | Liên kết giải thích và tách góc nhìn trong bài nói hoặc thảo luận | Phóng sự nhiều giọng, phỏng vấn hoặc thảo luận | Nối nguyên nhân, hàm ý, thái độ và mục đích ví dụ | Cần 2 bản độc lập với chất liệu giọng đa dạng và ngưỡng đã đặt. Pilot có 1 bản, chỉ góp vào khoảng B1–B2 |
| C1 | Overall oral comprehension · listening as a member of a live audience | Theo lập luận dài khi cấu trúc và quan hệ ít được báo hiệu | Phỏng vấn dài, bài nói có phần dẫn chứng | Phân biệt lập trường, hàm ý và quan hệ lập luận | Cần ít nhất 2 bản độc lập và một cụm xác nhận độ vững qua thể loại. Pilot đang thiếu đề |
| C2 | Overall oral comprehension · listening to audio media and recordings | Bắt được sắc thái, ẩn ý và thay đổi giọng điệu trong diễn ngôn khó | Thảo luận tự nhiên nhiều người hoặc phỏng vấn có phản biện | Giải thích hàm ý dựa trên vị trí, cách nói và ngữ cảnh | Cần ít nhất 2 bản độc lập, thẩm định người nghe có nền giọng khác nhau và xác nhận trần. Pilot đang thiếu đề |

### Nói

| Mức | Thang tham chiếu | Hành vi quan sát | Nhiệm vụ | Tiêu chí | Tối thiểu và điều kiện kết luận |
| --- | --- | --- | --- | --- | --- |
| A1 | Overall oral production · sustained monologue describing experience | Nêu địa điểm hoặc hoạt động bằng cụm câu ngắn | Miêu tả nơi quen và đáp lại đề nghị gặp | Truyền được điều cơ bản, người nghe nhận ra thông tin | 2 bản rõ thuộc tuyến A1–A2, đáp ứng nhiệm vụ và đạt quyết định rubric A1 |
| A2 | Sustained monologue describing experience · spoken interaction | Nối được ý đơn và đề xuất thay đổi dễ hiểu | Kể về hoạt động và để lại lời trả lời có lý do | Mạch ý ngắn, dễ hiểu, vốn mẫu câu quen | 2 bản rõ thuộc tuyến A1–A2, rubric A2 trên hai nhiệm vụ hoặc khoảng giáp ranh |
| B1 | Sustained monologue putting a case · overall oral production | Tổ chức lựa chọn, lý do và phản hồi đúng trọng tâm | Đề xuất hoạt động rồi xử lý quan ngại cụ thể | Trình bày chuỗi ý, giải thích và phản hồi phù hợp | 2 bản rõ thuộc tuyến B1–B2, đáp ứng nhiệm vụ và quyết định rubric B1 |
| B2 | Sustained monologue putting a case · discussion | Phát triển lựa chọn bằng ví dụ và phản hồi có giải pháp | Đề xuất trước nhóm và hồi đáp một ý kiến | Bảo vệ lập trường rõ, vốn ngôn ngữ linh hoạt, dễ theo dõi | 2 bản rõ thuộc tuyến B1–B2, quyết định rubric B2 hoặc khoảng khi lệch một mức |
| C1 | Addressing audiences · sustained monologue putting a case | Xử lý đánh đổi phức tạp và điều chỉnh lập luận theo người nghe | Tóm lược cho ban kế hoạch và trả lời phản biện | Mạch lập luận rõ, trôi chảy và dùng ngôn ngữ chính xác | 2 bản rõ thuộc tuyến C1–C2 và rubric C1. Cần thêm nhiều nhiệm vụ, giọng và thiết bị trước công bố |
| C2 | Overall oral production · phonological control · spoken interaction | Tổng hợp và phản hồi tinh tế, điều tiết trọng âm theo nghĩa | Trình bày chính sách và cân nhắc hai phản đối đối nghịch | Giữ nhất quán các sắc thái và giải thích điều chỉnh | 2 bản rõ thuộc tuyến C1–C2 và rubric C2 cho phần đã lấy mẫu. Cần đối thoại có hỏi tiếp tùy câu trả lời để kết luận tương tác |

Nhiệm vụ phản hồi cố định có lời dẫn tiếng Anh bằng chữ. Nó lấy mẫu khả năng trình bày phản hồi, với đoạn nói liền mạch làm nhiệm vụ thứ nhất. Khi thử nghiệm đối thoại, tổ chức lượt hỏi tiếp dựa trên câu trả lời với giám khảo được huấn luyện. Ghi rõ bằng chứng về luân phiên, phản hồi tại chỗ, yêu cầu làm rõ và sửa hiểu nhầm. Kiểm tra độ nhất quán của cơ hội hỏi tiếp. Kết quả trên màn hình cần tiếp tục giới hạn phạm vi nếu chưa có bằng chứng đó.

### Đọc

| Mức | Thang tham chiếu | Hành vi quan sát | Nhiệm vụ | Tiêu chí | Tối thiểu và điều kiện kết luận |
| --- | --- | --- | --- | --- | --- |
| A1 | Reading for orientation · reading instructions | Tìm được địa điểm, thời gian, thông tin quen hoặc lệnh ngắn | Biển báo và tin nhắn | Khớp chi tiết nói trực tiếp trong văn bản | 2 nguồn, 4 câu, mỗi nguồn có câu đúng. Cụm A1/A2 và xác nhận nếu cần |
| A2 | Reading correspondence · reading instructions | Hiểu thay đổi, điều kiện đơn giản và bước tiếp theo | Tin nhắn, thông báo thư viện hoặc vé | Xác định chỉ dẫn và điều kiện từ ngữ cảnh | 2 nguồn, 4 câu, mốc pilot 3 câu và cụm xác nhận nếu chạm mốc |
| B1 | Reading for information and argument · overall reading comprehension | Theo sự kiện, lý do và hệ quả trong văn bản quen | Bài giới thiệu câu lạc bộ hoặc thông báo có lý do | Nhận ý, chi tiết và nhân quả trực tiếp | 2 nguồn, 4 câu trong chặng theo tuyến. Đối chiếu B2 và xác nhận khi cần |
| B2 | Reading for information and argument · identifying cues and inferring | Nối quan điểm với bằng chứng và phát hiện giả định | Bài giải thích một thay đổi hoặc lập luận ngắn | Nhận mục đích, giả định, lập trường và suy luận | 2 nguồn, 4 câu, mốc pilot 3 câu. Một nguồn xác nhận bổ sung sát ranh giới |
| C1 | Overall reading comprehension · reading for information and argument | Tìm quan hệ hàm ẩn và xác định mức độ tác giả tán thành | Văn bản nhiều đoạn, khuyến nghị có điều kiện | Đối chiếu bằng chứng, mẫu chọn và phạm vi lập luận | 2 nguồn, 4 câu, mốc pilot 3 câu. Cần lấy mẫu dài và nhiều thể loại khi chuẩn hóa |
| C2 | Overall reading comprehension · reading for information and argument | Nhận sắc thái, hàm ý, thủ pháp tu từ và quan hệ tinh tế | Hai văn bản lập luận nhiều đoạn và một văn bản xác nhận | Lý giải sự nhượng bộ, định khung và dụng ý của lựa chọn ngôn ngữ | 2 nguồn và cụm xác nhận độc lập. Cần văn bản dài hơn, nhiều thể loại và bằng chứng trần trước khi mở |

### Viết

| Mức | Thang tham chiếu | Hành vi quan sát | Nhiệm vụ | Tiêu chí | Tối thiểu và điều kiện kết luận |
| --- | --- | --- | --- | --- | --- |
| A1 | Overall written production · correspondence | Chuyển thông tin cá nhân đơn giản bằng cụm hoặc câu ngắn | Tin nhắn hẹn và tường thuật ngắn | Thông tin cốt lõi, trình tự đơn giản, từ và cấu trúc thiết yếu | 2 bài tuyến A1–A2, đáp ứng tối thiểu cả hai và quyết định rubric A1 |
| A2 | Correspondence · creative writing | Nối ý đơn và nêu thay đổi quen thuộc | Hẹn bạn và kể sự kiện câu lạc bộ | Đầy đủ ý chính, từ nối quen, lời nhắn đúng tình huống | 2 bài tuyến A1–A2, chấm A2 hoặc khoảng khi hai bài giáp ranh |
| B1 | Overall written production · correspondence · reports and essays | Nêu vấn đề, lý do, đề xuất thành chuỗi rõ | Email và bài viết ngắn cho tạp chí trường | Bám nhiệm vụ, tổ chức rõ và giải thích có ví dụ | 2 bài tuyến B1–B2, quyết định rubric B1 từ cả hai |
| B2 | Reports and essays · thematic development | Phát triển lập luận, cân nhắc điểm bất lợi | Email kiến nghị và bài viết bảo vệ đề xuất | Giọng văn đúng đối tượng, ý mạch lạc, lập luận có hỗ trợ | 2 bài tuyến B1–B2, quyết định B2 hoặc khoảng giáp ranh |
| C1 | Reports and essays · coherence and cohesion | Làm rõ điểm phức tạp và đánh giá thông tin có giới hạn | Bản tóm lược cho hội đồng và bài xã luận | Tổ chức và lựa chọn giọng văn nhất quán, dẫn chứng và độ chính xác cao | 2 bài tuyến C1–C2, quyết định C1 từ rubric. Cần kiểm định theo thể loại và nhóm người học |
| C2 | Overall written production · reports and essays | Tổng hợp xung đột, điều chỉnh trọng tâm và ngụ ý | Bản phân tích nhiều nguyên nhân và bài xã luận có phản biện | Diễn đạt phân biệt sắc thái, kiểm soát lập luận và ngôn ngữ | 2 bài tuyến C1–C2 và quyết định C2 cho mẫu đề. Cần thêm nhiều văn bản xác nhận trần |

Tham chiếu descriptor, kiểm kê loại nhiệm vụ và xác lập cách dùng thang. [CEFR Companion Volume 2020](https://www.coe.int/en/web/common-european-framework-reference-languages/cefr-companion-volume-and-its-language-versions), [Manual và lưới phân tích bốn kỹ năng của Council of Europe](https://www.coe.int/en/web/common-european-framework-reference-languages/relating-examinations-to-the-cefr), [định dạng Linguaskill](https://www.cambridgeenglish.org/exams-and-tests/linguaskill/information-about-the-exam/exam-formats-and-task-types/).

## Đề, phiên bản và điều kiện dừng

- Đọc 12–20 phút. Chặng đầu gồm bốn câu qua hai văn bản, 0–1 đúng vào tuyến thấp, 2–3 vào tuyến giữa, 4 vào tuyến cao. Chặng hai có tám câu qua bốn văn bản, hai nguồn mỗi mức trong tuyến. Mốc vận hành là 3/4 ở A1–C1 và 4/4 ở C2, với bằng chứng trải qua hai văn bản. Ưu tiên xác nhận mức trên đang gần mốc. Khi cần có chặng xác nhận hai câu ở một văn bản mới. Đúng cả hai hỗ trợ mức xác nhận nếu đã đạt vùng gần mốc trên hai nguồn đầu. Kết quả hỗn hợp ở mức trên có thể cho khoảng nếu mức dưới có bằng chứng. Dừng sau tối đa ba chặng. Thiếu tuyến sử dụng bộ cố định giữa nếu còn đủ cấu trúc, hoặc trả trạng thái thiếu bằng chứng.
- Nghe 10–25 phút. Chặng định tuyến gồm bốn câu qua hai đoạn A1. Từ 0–2 câu đúng làm cụm A2 cố định, 3 đúng làm bộ cân bằng A2–B2, 4 đúng chọn bộ cân bằng do chưa có tuyến cao. Mỗi đoạn tối đa hai lượt phát trong luồng làm bài. Lỗi tải có thể gửi lại cùng mã lượt. Dừng ở chặng hai và công bố phạm vi bằng chứng. Ước lượng riêng A1 hoặc A2 cần vượt mốc 3/4 phân bố trên hai đoạn. Khi sát A2 mà A1 vững có thể trả A1–A2. Bộ cân bằng có thể hỗ trợ B1–B2 nếu A2 vững và mỗi đoạn ở B1 và B2 đạt ít nhất hai câu đúng. Chưa cấp kết luận riêng B1, B2, C1 hoặc C2 từ đề Nghe này. Bản thu ngắn là hội thoại, bản dài là lời tư vấn và phóng sự nhiều người. Thông báo độc lập và thảo luận dài cần bổ sung vào ngân hàng trước mở rộng.
- Nói 5–10 phút, Viết 18–40 phút. Người học tự chọn A1–A2, B1–B2 hoặc C1–C2 cho từng kỹ năng, để chặng định tuyến Đọc hay Nghe không chi phối lựa chọn. Mỗi tuyến gồm hai nhiệm vụ khác chức năng. Phiếu chấm đánh dấu A1–C2 ở từng tiêu chí. Quy tắc pilot lấy mức trung vị trong năm tiêu chí của mỗi nhiệm vụ, giới hạn tối đa bằng mức đáp ứng nhiệm vụ và tối đa một mức trên tiêu chí thấp nhất. Cả hai nhiệm vụ phải hỗ trợ kết luận trong tuyến, với chênh lệch nhiều nhất một mức. Mức kề có thể hiện dưới dạng khoảng. Lỗi âm thanh chuyển sang ghi lại sau khi có hai phiếu đồng thuận hoặc phiếu phân xử. Người chấm độc lập giữ ghi chú bằng chứng và mức từng tiêu chí.
- Mẫu thao tác tách khỏi đề tính điểm. Bản nháp hiện có trên server sau khi bấm lưu. Yêu cầu nộp có mã chống nộp lặp. Khi mất phản hồi mạng, giữ trang mở để gửi lại với cùng mã. Kết quả và bằng chứng lấy từ ảnh chụp phiên bản đề, đáp án, cấu hình ngưỡng, rubric và kết quả từng câu/hai phiếu. Để kiểm tra phiên bản: xem `formVersion`, `form.keyVersion` hoặc `form.rubric.version`, `form.ruleVersion` và `progress` trên `DiagnosticV2Attempt` · phiếu theo `round` trong `DiagnosticV2Review`. Mọi thay đổi nội dung hoặc cách quyết định cần tăng phiên bản. Bản đầu chạy một lượt cho mỗi kỹ năng, tiếp tục bản nháp hoặc kỹ năng đã bỏ qua. Ngưỡng vận hành chỉ phục vụ pilot, có thể thay khi có hội đồng và dữ liệu đủ.
- Thẻ kết quả dùng đầu dưới khi mức là khoảng, lọc bài `PUBLISHED` chưa làm và trùng nhãn CEFR đã được quản trị gắn. Hiện khoảng trống nếu chưa có bài đủ điều kiện. Nói hiện hướng tự luyện vì Gym chưa có kho Nói.

### Pilot pack và quyền sử dụng

`src/lib/diagnostic-v2/pilot/` chứa các form, khóa đáp án, căn cứ từng câu, prompt, rubric và transcript. Đây là nội dung pilot đóng phiên bản, tách khỏi trình nhập kho Gym. Hai MP3 PR20 dùng lại có nguồn, băm và biên bản đối chiếu kỹ thuật trong [sổ pilot Listening 001](PHASE_2_LISTENING_PILOT_001.md). Các bản tiếng Anh do VOA Learning English sản xuất được dùng kèm ghi nguồn theo chính sách sử dụng. Transcript hiển thị sau kết thúc kỹ năng Nghe. [Điều khoản VOA](https://learningenglish.voanews.com/p/6021.html).

| Bản thu | Thời lượng gần đúng | Nguồn |
| --- | ---: | --- |
| Welcome | 30 giây | [VOA Lesson 1](https://learningenglish.voanews.com/a/3111026.html) |
| Where Are You? | 61 giây | [VOA Lesson 5](https://learningenglish.voanews.com/a/3168971.html) |
| Where Is the Gym? | 108 giây | [VOA Lesson 6](https://learningenglish.voanews.com/a/3225958.html) |
| Are You Free on Friday? | 153 giây | [VOA Lesson 17](https://learningenglish.voanews.com/a/3355785.html) |
| How Do I Continue a Conversation in English? | 182 giây | [VOA](https://learningenglish.voanews.com/a/5240355.html) |
| A Living Science Exhibit Grows at a Museum | 237 giây | [VOA](https://learningenglish.voanews.com/a/666856.html) |

Bản Nghe được kiểm đếm lượt cấp trong ứng dụng. Dùng cùng mã lượt để thử lại khi mất mạng hoặc lỗi tải. Đây là cơ chế vận hành pilot trên trình duyệt, với nguồn VOA công khai. Phiên pilot cần rà soát tính hợp lệ và khả năng tiếp cận trên thiết bị thật, kể cả phát audio, tình huống hỗ trợ thiết bị, và đối chiếu transcript đúng với từng MP3 trước phát hành.

## Chuẩn hóa và xác nhận độc lập

1. **Làm quen descriptor.** Hai người chấm, người phân xử và chuyên gia nội dung cùng đối chiếu mô tả CEFR với nhiệm vụ, tiêu chí và ranh giới. Chọn mẫu Viết và ghi âm có đồng ý sử dụng để minh họa mức điển hình, trường hợp sát ranh, và lỗi thiết bị. Dùng đoạn audio gốc cho mẫu Nói. Tách mẫu huấn luyện khỏi mẫu đo độ đồng thuận. Chưa có tập mẫu người học thật trong repo.
2. **Đối chiếu nội dung.** Điền lưới Council of Europe cho từng câu và bài. Ghi dạng văn bản, nguồn, phương thức, mục tiêu giao tiếp, đối tượng, độ dài, giọng, thời lượng, số lượt nghe, thao tác, kỹ năng con và lý do mỗi distractor. Soát các cụm A1, C2 và độ cân bằng giữa các đường đi bằng ma trận ở trên. Đối chiếu khóa/rubric độc lập trước chạy cohort.
3. **Đồng thuận cách chấm.** Chấm mù mẫu neo, họp về bằng chứng quan sát được và thống nhất cách xử lý bài lạc đề hoặc ghi âm bị lỗi. Chấm đôi toàn bộ pilot hiện tại. Ưu tiên lấy mẫu ở các ranh giới nếu cần giảm khối lượng. Theo dõi tỷ lệ trùng mức, chênh đúng một mức, trong phạm vi một mức và kappa có trọng số. Phân xử từng trường hợp lệch quyết định hoặc lỗi thiết bị.
4. **Đặt ngưỡng theo kỹ năng và đề.** Với Nghe/Đọc, hội đồng mô tả người học vừa đạt mức rồi đánh giá xác suất làm đúng từng câu trong từng cụm. Thử nghiệm quy tắc chặng và kiểm tra sai số phần tiếp giáp. Với Nói/Viết, dùng mẫu bài và kỹ thuật đối chiếu bài làm ở ranh giới trước khi khóa rubric, ngưỡng và quy tắc kết hợp hai nhiệm vụ. Ghi biên bản từng phiếu, phương pháp, phiên bản và lý do thay đổi.
5. **Thử trên người học.** Lấy mẫu phù hợp đối tượng học sinh, có đồng ý riêng cho nghiên cứu, phân tầng mức, nhóm giọng và thiết bị, tăng mẫu quanh các mốc và hai đầu A1/C2. Dùng chuẩn đối chiếu độc lập và ghi cả các trường hợp bỏ qua, mất mạng, khiếm khuyết thiết bị, không có kết luận hoặc khoảng mức. Bảo vệ dữ liệu định danh và không gửi bản thu qua công cụ báo cáo.
6. **Kiểm định trên tập khác.** Khóa form, bảng ngưỡng, rubric, mẫu phân chia và phân tích trước khi mở tập kiểm định. Báo số mẫu, tỷ lệ đúng, tương quan câu với phần còn lại trên cùng đường đề ở nguồn khác, độ đồng thuận, tỷ lệ trùng mức, chênh một mức, sai phân loại tăng/giảm quanh từng mốc và khoảng Wilson 95%. Báo tỷ lệ chưa kết luận, độ phủ mức thấp/cao, và kết quả theo điều kiện thu âm. Dữ liệu tổng hợp chỉ kiểm thử phần mềm. Chỉ đánh giá AI xếp mức khi đã có thiết kế so với chuẩn người chấm, bao gồm giọng và chất lượng thiết bị.

Các yêu cầu về mục đích đánh giá, công bằng, giới hạn của tự động hóa và xác thực liên tục dựa trên hướng dẫn phát triển đề và thực hành khảo thí. [Council of Europe và ALTE](https://www.coe.int/en/web/education/-/manual-for-language-test-development-and-examining-1), [ILTA Guidelines for Practice](https://www.iltaonline.com/page/ILTAGuidelinesforPractice2024).

### Chạy công cụ

- `npm run audit:diagnostic-v2` kiểm cấu trúc form, nguồn, số câu, phiên bản, chữ ký SHA-256 và khả năng đọc sáu MP3. Kết quả cho độ phủ nội dung, chưa phải kiểm định psychometric.
- `npm run audit:diagnostic-v2 -- <evidence.json>` đọc hồ sơ đã bỏ định danh và báo theo `skill` × `version` × `split`. JSON gồm `synthetic`, `referenceMethod`, `minimumCellN` (ít nhất 10) và `rows`. Mỗi dòng có `sample` (mã giả dùng nhất quán), `split` (`calibration` hoặc `holdout`), `skill`, `version`, `path` (chuỗi chặng hoặc tuyến). Có thể thêm `reference`, `lower`, `upper`, `items` (mảng `{id,cluster,correct}` với cluster là mã văn bản hoặc bản thu), `independentRatings` (hai mức điểm đơn từ hai phiếu), `accentGroup` và `deviceGroup` (nhóm phổ rộng đã được đồng ý). Cùng mã mẫu không xuất hiện ở hai tập. Công cụ báo quy mô mẫu và hạn chế công bố số liệu với ô mỏng. Phải báo riêng số phiếu chưa ra mức, số khoảng, trường hợp lỗi âm thanh và độ phủ thể loại. Cỡ mẫu báo cáo tối thiểu không phải cỡ mẫu đủ để công bố mức.
- Dùng `npm run evidence:diagnostic-v2 -- <approved.json>` với DB pilot để trích `items`, `cluster`, đường đề và mức từng lượt. Tệp duyệt có `synthetic`, `referenceMethod`, `minimumCellN` và `approvedAttempts` (mỗi phần tử có `attemptId`, `sample`, `split` và tùy chọn `reference`, `accentGroup`, `deviceGroup`). Chỉ đưa vào danh sách lượt được phép dùng cho kiểm định. Công cụ ghi JSON ra stdout, bỏ mã tài khoản, mã lượt, nội dung bài và bản ghi. Giữ `reference` từ đánh giá độc lập, lập tập đường đề trước phân tích và lưu tệp trong vùng nghiên cứu được phân quyền.
- Các lỗi thiết bị cần giữ nhóm riêng ngoài sai số xếp mức. Độ phân biệt tính theo câu và đường đề có phơi bày như nhau, không so sánh trực tiếp cụm đã được phân tuyến cho nhóm khác. Công cụ dùng một mốc mức ở lân cận dựa trên chuẩn đối chiếu. Hội đồng cần phân tích thêm sai số có điều kiện theo điểm thô và tính ổn định của quyết định khi có đủ dữ liệu.

### Điều kiện mở từng mức

Tất cả ô đang ở pilot có kiểm soát. Ký hiệu “chuẩn” trong bảng gồm lưới nội dung, đặt ngưỡng chuyên gia, hiệu chuẩn và tập kiểm định độc lập, và xác nhận chất lượng thiết bị. Chỉ ghi nhận đạt khi có mẫu người thật đủ ở hai phía ranh giới liên quan.

| Mức | Nghe | Nói | Đọc | Viết |
| --- | --- | --- | --- | --- |
| A1 | Bổ sung thông báo và pilot ở sàn | Thu mẫu neo mức sàn, thử độ dễ hiểu nhiều giọng | Thêm biển báo và xác nhận dưới sàn | Thu mẫu tin nhắn và bài ngắn, xác nhận dưới sàn |
| A2 | Thêm bản độc lập để xác nhận A1/A2 | Thu mẫu giáp A1/A2 và đối thoại nếu đánh giá tương tác | Đặt ngưỡng A1/A2 qua mẫu thật | Đặt chuẩn hai chức năng trao đổi và kể |
| B1 | Thêm ít nhất một bản đúng mục tiêu B1 và xác nhận biên | Soát khác biệt theo thiết bị/giọng, mẫu chấm đôi | Bổ sung nhiều thể loại văn bản quen và chuẩn | Thu email, bài kiến nghị giáp B1/B2 |
| B2 | Thêm phỏng vấn/thảo luận đúng mục tiêu và xác nhận B1/B2, B2/C1 | Bổ sung lượt đáp ứng lập luận, chấm đôi | Xác nhận độc lập B1/B2 và B2/C1 | Đối chiếu độ nhất quán giữa hai thể loại |
| C1 | Xây tuyến cao với bản dài nhiều giọng | Kiểm định mẫu neo, chất lượng thiết bị và cấu trúc hỏi tiếp | Bổ sung lập luận dài và hàm ý phức tạp | Bổ sung bài lập luận và tổng hợp dài, có mẫu neo |
| C2 | Cần ngân hàng và cohort trần C2 tách biệt | Thu đủ mẫu trần và chất lượng âm thanh, đo tương tác nếu công bố | Xác thực C1/C2 với văn bản dài và nhiều thể loại | Đối chiếu C1/C2 trên tập khác thể loại và mẫu độc lập |

## Vận hành local và Preview cô lập

1. Chuẩn bị PostgreSQL riêng. Với dữ liệu đã có, sao lưu trước và kiểm tra có thể khôi phục. Cấu hình `DATABASE_URL` và `DIRECT_URL` riêng. Chạy `npm run prisma:deploy` trên đích cô lập. Migration chỉ thêm enum, bảng và chỉ mục. Nhãn CEFR nằm ở bảng riêng để truy vấn Prisma V1 tiếp tục dùng schema hiện hành khi V2 tắt.
2. Tạo tài khoản học viên và ba admin có định danh riêng, dùng công cụ phân quyền hiện có. Bật `DIAGNOSTIC_V2_PILOT_ENABLED=1` và đặt `DIAGNOSTIC_V2_FIRST_REVIEWER_ID`, `DIAGNOSTIC_V2_SECOND_REVIEWER_ID`, `DIAGNOSTIC_V2_ADJUDICATOR_ID`. Đặt `LISTENING_LEARNER_ENABLED=1` khi thử Nghe và cấu hình `NEXT_PUBLIC_APP_URL` trùng origin truy cập. `npm run dev` rồi mở `/diagnostic`. Người chấm truy cập `/admin/diagnostic-v2`. Preview dùng DB riêng và HTTPS · thiết lập DB, cờ pilot và biến admin trong phạm vi Preview. Cờ được kiểm tra server và từ chối trong Vercel Production.
3. Thu âm qua trình duyệt trên localhost hoặc HTTPS, tối đa 2 MiB mỗi nhiệm vụ, hai bản mỗi lượt. Bản ghi riêng trong bảng PostgreSQL, xác thực người đọc và cấm cache. Người chấm có quyền truy cập bài đã nộp trong hàng pilot. Sau 30 ngày ứng dụng từ chối đọc bản ghi, và bài đang chờ chấm sẽ yêu cầu ghi lại. Người học có thể xóa bản ghi ngay trên trang Nói. Đặt lịch vận hành hàng ngày với `npm run retention:diagnostic-v2 -- --apply` trong môi trường pilot để xóa vật lý · bỏ `--apply` để xem số bản ghi quá hạn. Cài thời hạn riêng hoặc loại bảng bản ghi khỏi bản sao lưu dài hạn của pilot.
4. Nếu muốn gợi ý bài luyện thật, mở trang sửa bài quản trị, xác nhận CEFR từ lưới và chọn mức ở ô “Mức CEFR đã đối chiếu”. Chỉ bài đã xuất bản, đúng kỹ năng và chưa làm xuất hiện trong thẻ. Khi cần tắt tính năng, đặt cờ V2 về 0. Route cũ có thể đọc hồ sơ cũ theo quyền và công tắc Nghe hiện hành.
