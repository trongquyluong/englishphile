import type { WikiArticle } from "../wiki-content";

const writingGuidesDate = "2026-12-27";

export const paragraphWritingGuide: WikiArticle = {
  title: "Cách viết đoạn văn tiếng Anh: Topic sentence và phát triển ý",
  seoTitle: "Cách viết đoạn văn tiếng Anh: Cấu trúc và bài mẫu",
  description: "Học cách viết đoạn văn tiếng Anh có câu chủ đề rõ, giải thích cơ chế và ví dụ sát đề. Xem đoạn mẫu 120–150 từ và hai đề luyện cho Chuyên Anh, HSG.",
  slug: "cach-viet-doan-van-tieng-anh",
  category: "writing",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "5 phút",
  publishedAt: writingGuidesDate,
  sections: [
    {
      id: "intro",
      blocks: [
        {
          type: "paragraph",
          text: "*Group projects teach students useful skills.* Đây là một câu đúng ngữ pháp, nhưng học sinh có thể viết tiếp theo nhiều hướng đến mức đoạn văn dễ thành danh sách. Hãy thu hẹp câu chủ đề: *Group projects teach students to negotiate when their preferred solutions conflict.* Bây giờ em biết cần giải thích cách học sinh thương lượng và chọn một ví dụ có bất đồng thật sự.",
          englishExamples: true,
        },
      ],
    },
    {
      id: "cau-truc-mot-doan-van-tieng-anh",
      heading: "Cấu trúc một đoạn văn tiếng Anh",
      blocks: [
        {
          type: "table",
          headers: [
            "Phần",
            "Câu cần làm gì?",
            "Cách tự kiểm",
          ],
          rows: [
            [
              "**Topic sentence**",
              "Nêu ý chính và giới hạn phần sẽ phân tích.",
              "Sau khi đọc, người khác có đoán được đoạn sẽ giải thích điều gì không?",
            ],
            [
              "**Explanation**",
              "Làm rõ nguyên nhân, cơ chế hoặc hệ quả của ý chính.",
              "Em đã trả lời được *how* hoặc *why* chưa?",
            ],
            [
              "**Example**",
              "Đưa một tình huống cụ thể để thử luận điểm.",
              "Chi tiết nào trong ví dụ cho thấy luận điểm đúng?",
            ],
            [
              "**Link back**",
              "Nối kết quả của ví dụ với tranh luận trong đề.",
              "Câu này rút ra điều gì ngoài việc lặp lại câu mở?",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "Đây là cách tự kiểm chức năng của câu. Trong đoạn ngắn, một câu có thể vừa minh họa vừa giải thích. Câu kết riêng hữu ích khi ví dụ cần được nối lại với đề.",
        },
      ],
    },
    {
      id: "cach-phat-trien-y-khi-de-chi-cho-mot-doan",
      heading: "Cách phát triển ý khi đề chỉ cho một đoạn",
      blocks: [
        {
          type: "paragraph",
          text: "Đề:",
        },
        {
          type: "quote",
          lang: "en",
          text: "In 120–150 words, explain one reason why schools should let students revise an assignment after receiving feedback.",
        },
        {
          type: "list",
          ordered: true,
          items: [
            "**Khoanh yêu cầu về số ý.** *One reason* cho phép dành phần lớn số từ cho một lý do có chiều sâu. Ở đây, lý do là học sinh phải dùng nhận xét để giải quyết một vấn đề trong bài của mình.",
            "**Viết hai bước trung gian.** Giáo viên chỉ rõ chỗ lập luận yếu → học sinh thử chỉnh lại → học sinh thấy sửa chỗ đó tác động đến người đọc thế nào.",
            "**Chọn chi tiết mà người đọc có thể hình dung.** “Sửa ví dụ trong bài” còn rộng. “Thay một khẳng định chung về việc đi xe buýt bằng tình huống người đi làm phải đổi tuyến hai lần” cho người đọc thấy cụ thể học sinh đã sửa gì.",
            "**Kiểm soát phạm vi.** Nếu câu cuối chuyển sang giảm căng thẳng do điểm số, em đã bắt đầu một lý do mới. Hãy kết bằng một hệ quả rút được từ việc sửa bài.",
          ],
        },
      ],
    },
    {
      id: "doan-van-mau-120-150-tu",
      heading: "Đoạn văn mẫu 120–150 từ",
      blocks: [
        {
          type: "disclosure",
          text: "Đọc đoạn mẫu và phân tích",
          blocks: [
            {
              type: "paragraph",
              text: "Schools should allow students to revise an assignment because revision gives them a reason to act on feedback. When a grade is final, students may read comments once and move on before testing whether they understand them. A second draft makes that understanding visible. Suppose a teacher writes that an essay about public transport relies on a vague example. In a revision, the student could describe a commuter who must change buses twice and explain why more frequent services would shorten the journey. The teacher can then see whether the student has learned to connect evidence to a claim. The student can apply the same principle to a different topic next time, even without a teacher’s reminder. This is how a comment on one assignment can improve the next one.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "**Câu mở** trả lời đúng một lý do. Hai câu sau giải thích vì sao cơ hội sửa bài thay đổi cách học sinh đọc và dùng feedback. **Ví dụ** xác định lỗi, thay đổi cụ thể và dấu hiệu để giáo viên kiểm tra. Hai câu cuối chuyển từ kết quả của bản sửa sang kỹ năng dùng lại ở bài sau.",
            },
          ],
        },
      ],
    },
    {
      id: "hai-loi-thuong-gap-khi-viet-doan-van",
      heading: "Hai lỗi thường gặp khi viết đoạn văn",
      blocks: [
        {
          type: "list",
          ordered: false,
          items: [
            "**Câu giải thích lặp ý chính.** *Volunteering develops responsibility because it makes students more responsible* chưa thêm thông tin. Có thể viết *When a student agrees to open the stall every Saturday, missing a shift leaves the rest of the team without cover*. Bây giờ người đọc thấy trách nhiệm phát sinh từ việc người khác phụ thuộc vào cam kết đó.",
            "**Ví dụ có tên riêng nhưng chưa có chi tiết.** *For example, Nam learned teamwork during a project* vẫn quá chung. Hãy chỉ ra Nam phải thống nhất tiêu chí nào với nhóm, xử lý bất đồng nào hoặc đổi phần việc ra sao.",
          ],
        },
      ],
    },
    {
      id: "bai-luyen-viet-doan",
      heading: "Bài luyện viết đoạn",
      blocks: [
        {
          type: "paragraph",
          text: "**A.** *In 120–150 words, explain one way a school library can encourage students to read more regularly.*",
          lang: "en",
        },
        {
          type: "paragraph",
          text: "**B.** *In 120–150 words, explain one disadvantage of relying on group grades to assess individual students.*",
          lang: "en",
        },
        {
          type: "disclosure",
          text: "Xem hướng triển khai",
          blocks: [
            {
              type: "list",
              ordered: false,
              items: [
                "**A.** Dành một khoảng đọc cố định trong tuần. Giải thích cách một lịch đều đặn giúp học sinh quay lại cuốn sách đang đọc. Ví dụ một học sinh thường dừng ở vài trang đầu có cơ hội hoàn thành một chương ở buổi tiếp theo, rồi chủ động mượn sách về.",
                "**B.** Điểm chung có thể che khuất mức độ hiểu của từng người. Cho một tình huống hai thành viên phân công chuẩn bị slide và phân tích dữ liệu. Khi thuyết trình trôi chảy, giáo viên vẫn khó biết cả hai có thể giải thích kết luận hay không. Nối hệ quả với độ chính xác của việc đánh giá.",
              ],
            },
          ],
        },
        {
          type: "paragraph",
          text: "[Luyện viết trong Gym Writing](/gym/writing).",
        },
        {
          type: "paragraph",
          text: "[Đọc tiếp cách viết Discussion Essay](/wiki/cach-viet-discussion-essay) để áp dụng cách phát triển một ý vào hai đoạn thân bài.",
        },
      ],
    },
  ],
};

export const discussionEssayGuide: WikiArticle = {
  title: "Cách viết Discussion Essay: Discuss Both Views and Give Your Opinion",
  seoTitle: "Cách viết Discussion Essay: Dàn ý và bài mẫu",
  description: "Hướng dẫn viết Discuss Both Views and Give Your Opinion. Học cách phân tích hai quan điểm, nêu tiêu chí so sánh và viết bài mẫu có lập trường rõ.",
  slug: "cach-viet-discussion-essay",
  category: "writing",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "6 phút",
  publishedAt: writingGuidesDate,
  sections: [
    {
      id: "intro",
      blocks: [
        {
          type: "paragraph",
          text: "Khi đề yêu cầu *Discuss both views and give your own opinion*, bài viết cần giải thích vì sao mỗi bên có lý, rồi nêu bên nào thuyết phục hơn và trong điều kiện nào. Một phía được viết đầy đủ còn phía kia chỉ xuất hiện trong một câu ở kết bài sẽ khiến phần *discuss both views* bị thiếu.",
          englishExamples: true,
        },
      ],
    },
    {
      id: "nhan-dien-de-discussion-essay",
      heading: "Nhận diện đề Discussion Essay",
      blocks: [
        {
          type: "quote",
          lang: "en",
          text: "Some people believe local councils should prioritise safe walking and cycling routes. Others think improving public transport should come first. Discuss both views and give your own opinion.",
        },
        {
          type: "paragraph",
          text: "Gạch chân **hai đề xuất** và từ chỉ phạm vi. *Prioritise* và *come first* cho thấy đề đang hỏi về thứ tự ưu tiên khi chưa thể làm mọi việc cùng lúc. Em có thể công nhận cả hai đều có ích, rồi chọn tiêu chí để quyết định khoản đầu tư nào đáng làm trước.",
          englishExamples: true,
        },
      ],
    },
    {
      id: "dan-y-discussion-essay",
      heading: "Dàn ý Discussion Essay",
      blocks: [
        {
          type: "table",
          headers: [
            "Phần",
            "Việc cần làm với đề mẫu",
          ],
          rows: [
            [
              "**Mở bài**",
              "Nêu lựa chọn giữa hạ tầng đi bộ, đi xe đạp và giao thông công cộng. Chốt ưu tiên của em và điều kiện đi kèm.",
            ],
            [
              "**Thân bài 1**",
              "Giải thích lý do đầu tư cho đi bộ, đi xe đạp. Chọn một lợi ích và minh họa bằng chuyến đi ngắn cụ thể.",
            ],
            [
              "**Thân bài 2**",
              "Giải thích lý do ưu tiên xe buýt, tàu. So sánh theo tiêu chí khoảng cách, số người được phục vụ hoặc khả năng đi lại khi thời tiết xấu.",
            ],
            [
              "**Kết bài**",
              "Nêu lại phương án ưu tiên theo cùng tiêu chí. Nếu lập trường phụ thuộc vào địa phương, giữ điều kiện đó.",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "Cách chia hai đoạn thân bài giúp theo dõi hai quan điểm. Em có thể nêu ý kiến ở mở bài và củng cố ở cuối thân bài thứ hai để người đọc thấy tiêu chí đã được áp dụng thế nào.",
        },
      ],
    },
    {
      id: "cach-trinh-bay-cong-bang-ca-hai-phia",
      heading: "Cách trình bày công bằng cả hai phía",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "**Viết lý do mạnh nhất mà người ủng hộ thực sự có thể đưa ra.** Với đường đi bộ và xe đạp, đó có thể là khả năng thay thế các chuyến đi ngắn bằng ô tô nếu cả tuyến đủ an toàn.",
            "**Thêm một điều kiện giới hạn.** Làn đường có thể đem lại lợi ích lớn ở nơi trường học, cửa hàng và nhà ở nằm gần nhau. Cùng giải pháp ấy khó thay thế chuyến đi làm xa.",
            "**Đặt hai phía lên một tiêu chí.** Nếu tiêu chí là giảm số người buộc phải đi ô tô mỗi ngày, hãy giải thích nhóm nào có thể đổi cách di chuyển nhờ mỗi khoản đầu tư.",
            "**Diễn đạt ý kiến thành một quyết định.** *Both are important* nêu được sự công nhận. *I would improve public transport first in towns where most people live far from their workplaces* trả lời rõ hơn vì có thứ tự ưu tiên và phạm vi.",
          ],
        },
      ],
    },
    {
      id: "bai-mau-discussion-essay",
      heading: "Bài mẫu Discussion Essay",
      blocks: [
        {
          type: "disclosure",
          text: "Đọc bài mẫu và phân tích",
          blocks: [
            {
              type: "paragraph",
              text: "Local councils can make everyday travel safer by improving walking and cycling routes or by investing in public transport. Both can reduce reliance on cars. In towns where many residents live several kilometres from work or school, I would give public transport the larger share of the initial budget.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "Supporters of walking and cycling routes have a strong case for short journeys. A parent may drive a child to a school nearby because the route includes a dangerous junction. A protected crossing and a continuous cycle lane can make that trip manageable without a car. Several such improvements may be possible within a modest budget, and the resulting network can also make local shops easier to reach. This approach is particularly attractive in neighbourhoods where many destinations are already close together.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "Better buses, however, can serve people whose journeys are too long to walk or cycle every day. For example, a worker who must travel across town may keep driving if an infrequent service makes a missed connection costly. Running buses more often and coordinating transfers can make the whole journey predictable enough for that worker to leave the car at home. This matters most when long commutes account for much of the traffic.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "I would therefore improve the routes that serve longer daily journeys first, while maintaining safe crossings and paths in each neighbourhood. In a compact town with fewer long trips, the balance of spending could reasonably be different.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "**Đoạn 1** nêu tiêu chí địa phương có nhiều chuyến đi xa. **Đoạn 2** giải thích vì sao một gia đình có thể đổi phương tiện cho chuyến ngắn. **Đoạn 3** dùng cơ chế tương tự cho chuyến dài và giải thích giá trị của một dịch vụ đáng tin cậy. **Kết bài** đưa ra thứ tự ưu tiên và giữ phạm vi đã nêu.",
            },
          ],
        },
      ],
    },
    {
      id: "bai-luyen-discuss-both-views",
      heading: "Bài luyện Discuss Both Views",
      blocks: [
        {
          type: "quote",
          lang: "en",
          text: "Some people think schools should assess students mainly through final examinations. Others believe regular coursework gives a more accurate picture of students’ abilities. Discuss both views and give your own opinion.",
        },
        {
          type: "disclosure",
          text: "Xem hướng lập dàn ý",
          blocks: [
            {
              type: "list",
              ordered: false,
              items: [
                "**Thi cuối kỳ:** Cùng đề và điều kiện làm bài giúp so sánh khả năng vận dụng kiến thức độc lập tại một thời điểm. Cho ví dụ một bài phân tích mới mà tất cả học sinh đều gặp lần đầu.",
                "**Bài làm trong quá trình học:** Nhiều sản phẩm cho thấy khả năng lập kế hoạch, viết lại và tiến bộ, nhưng mức hỗ trợ ngoài lớp có thể khác nhau. Nêu cách nộp bản nháp và giải thích chỉnh sửa để giáo viên có thêm căn cứ đánh giá.",
                "**Quan điểm:** Có thể chọn coursework làm phần chính đối với môn cần đánh giá tiến bộ qua nhiều lần, kèm một bài thi chung để kiểm tra năng lực độc lập. Xác định rõ phương án nào chiếm tỷ trọng chính.",
              ],
            },
          ],
        },
        {
          type: "paragraph",
          text: "[Luyện viết trong Gym Writing](/gym/writing).",
        },
        {
          type: "paragraph",
          text: "[Ôn cách viết đoạn văn và phát triển ý](/wiki/cach-viet-doan-van-tieng-anh).",
        },
        {
          type: "paragraph",
          text: "Nếu đề yêu cầu nêu mức độ đồng ý với một nhận định, xem [cách viết Agree or Disagree Essay](/wiki/cach-viet-agree-or-disagree-essay).",
        },
      ],
    },
  ],
};

export const summaryWritingGuide: WikiArticle = {
  title: "Cách viết Summary tiếng Anh: Chọn ý và tóm tắt đúng nghĩa",
  seoTitle: "Cách viết Summary tiếng Anh: Các bước và bài mẫu",
  description: "Học cách viết Summary tiếng Anh: chọn ý chính, gộp chi tiết, diễn đạt lại và giữ đúng quan hệ ý. Có văn bản luyện và bài mẫu 75–90 từ để đối chiếu.",
  slug: "cach-viet-summary-tieng-anh",
  category: "writing",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "6 phút",
  publishedAt: writingGuidesDate,
  sections: [
    {
      id: "intro",
      blocks: [
        {
          type: "paragraph",
          text: "Nếu bài gốc viết *Some pupils may benefit from a later start*, câu *A later start improves results for pupils* làm đổi nghĩa ở hai chỗ. *Some* giới hạn nhóm học sinh và *may* giới hạn mức độ chắc chắn. Một câu tóm tắt vẫn cần giữ những giới hạn ấy, ngay cả khi em phải cắt nhiều từ.",
          englishExamples: true,
        },
      ],
    },
    {
      id: "summary-tieng-anh-can-giu-nhung-y-nao",
      heading: "Summary tiếng Anh cần giữ những ý nào?",
      blocks: [
        {
          type: "paragraph",
          text: "Đọc yêu cầu về phạm vi trước. Nếu đề hỏi *summarise the barriers and the proposed solutions*, hãy tìm rào cản và giải pháp. Nếu đề yêu cầu tóm tắt toàn bài, cần xác định mạch chính của văn bản rồi chia số từ cho các ý lớn.",
          englishExamples: true,
        },
        {
          type: "table",
          headers: [
            "Thông tin trong bài gốc",
            "Cách xử lý",
          ],
          rows: [
            [
              "Kết luận hoặc nhận định trung tâm",
              "Giữ, kể cả điều kiện hoặc giới hạn làm thay đổi kết luận.",
            ],
            [
              "Nguyên nhân hoặc bước dẫn đến kết quả",
              "Giữ khi cần để người đọc hiểu mạch chính.",
            ],
            [
              "Nhiều ví dụ cùng minh họa một loại vấn đề",
              "Gộp bằng tên nhóm nếu đề không yêu cầu nêu ví dụ cụ thể.",
            ],
            [
              "Số liệu, tên người, thời điểm",
              "Giữ khi chúng cần để phân biệt nhóm, xác định xu hướng hoặc trả lời đúng phạm vi đề.",
            ],
            [
              "Ý kiến cá nhân của người viết summary",
              "Để ngoài bài tóm tắt trừ khi đề yêu cầu phần nhận xét riêng.",
            ],
          ],
        },
      ],
    },
    {
      id: "cach-viet-summary-trong-bon-buoc",
      heading: "Cách viết Summary trong bốn bước",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "**Ghi chú chức năng mỗi đoạn.** Ví dụ *vấn đề của số liệu → hai cách thử → kết luận về cách đo*. Viết bằng cụm ngắn để tránh chép nguyên câu.",
            "**Gạch chi tiết trùng chức năng.** *A drill, a saw and a sander* có thể gộp thành *power tools* khi mục đích là rút gọn danh sách.",
            "**Đổi cách tổ chức câu.** Chuyển *People without flexible working hours found the service difficult to use* thành *Inflexible collection times limited access for some workers*. Kiểm lại đối tượng, phạm vi và quan hệ nguyên nhân sau khi viết.",
            "**Đếm từ rồi so với bài gốc.** Cắt những câu chỉ nhắc lại chủ đề. Giữ các từ giới hạn có ý nghĩa như *some*, *may*, *initially* và quan hệ như *although*. Tuân theo quy tắc đếm từ nếu đề có quy định riêng.",
          ],
        },
      ],
    },
    {
      id: "bai-luyen-summary-75-90-tu",
      heading: "Bài luyện Summary 75–90 từ",
      blocks: [
        {
          type: "paragraph",
          text: "**Read the text and summarise why the library changed its lending system and how it assessed the changes. Write 75–90 words.**",
          lang: "en",
        },
        {
          type: "subheading",
          text: "Measuring access to a library’s lending service",
          lang: "en",
        },
        {
          type: "paragraph",
          text: "A public library began lending household equipment such as drills and sewing machines. The staff initially judged the scheme by the number of items borrowed each week. Loans increased, but conversations with residents revealed two groups largely absent from the figures. Some could not collect or return equipment during opening hours. Others were interested in unfamiliar tools but worried about damaging them because they had never been shown how to use them.",
          lang: "en",
        },
        {
          type: "paragraph",
          text: "The library tested evening collections and short demonstrations. Evening collections were particularly useful to shift workers who had previously struggled to visit. Demonstrations helped some first-time borrowers feel more confident. Demand for demonstrations varied, and running a session for every item would have taken staff away from the lending desk.",
          lang: "en",
        },
        {
          type: "paragraph",
          text: "In its next report, the library kept the loan totals and also recorded which items residents had tried to borrow but could not obtain, and why. Staff found this more informative than counting successful loans alone. They recommended keeping evening collections and targeting demonstrations at equipment that repeatedly prompted questions. They also noted that success depended on whether the extra work could fit into the library’s staffing budget.",
          lang: "en",
        },
        {
          type: "disclosure",
          text: "Đọc bài mẫu và cách chọn ý",
          blocks: [
            {
              type: "paragraph",
              text: "Rising loan figures concealed two barriers: inconvenient collection times and uncertainty about using unfamiliar equipment. The library trialled evening collections, which improved access for shift workers, and demonstrations, which reassured some beginners. To assess access more accurately, staff tracked unsuccessful requests and the reasons residents could not obtain equipment, alongside completed loans. They recommended retaining evening collections and offering demonstrations for equipment that regularly prompted questions, provided the additional work remained manageable within the staffing budget.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "**Giữ:** Hai rào cản, hai thay đổi và cách đánh giá mới. Ghi nhận giới hạn số nhân sự vì nó ảnh hưởng đến việc duy trì giải pháp.",
            },
            {
              type: "paragraph",
              text: "**Gộp:** Gộp các món đồ thành *unfamiliar equipment*. Gộp sự khác nhau về nhu cầu hướng dẫn và thời gian nhân viên phải bỏ ra vào đề xuất hướng dẫn có chọn lọc.",
              englishExamples: true,
            },
            {
              type: "paragraph",
              text: "**Kiểm nghĩa:** *Reassured some beginners* giữ đúng phạm vi. *Alongside completed loans* cho thấy thư viện bổ sung chỉ số, vẫn giữ số liệu lượt mượn.",
              englishExamples: true,
            },
          ],
        },
      ],
    },
    {
      id: "bai-luyen-lai-cung-van-ban",
      heading: "Bài luyện lại cùng văn bản",
      blocks: [
        {
          type: "paragraph",
          text: "Viết đúng hai câu để trả lời: *What were the limitations of the original measure, and how was it improved?*",
          englishExamples: true,
        },
        {
          type: "disclosure",
          text: "Xem đáp án tham khảo",
          blocks: [
            {
              type: "paragraph",
              text: "Completed loans revealed how often items were lent but left out residents who could not access the service. The library therefore added a record of unsuccessful requests and their causes, alongside the original loan totals.",
              lang: "en",
            },
          ],
        },
        {
          type: "paragraph",
          text: "[Luyện thêm bài đọc trong Gym Reading](/gym/reading) và thử ghi một câu tóm tắt cho từng đoạn trước khi gộp lại.",
        },
        {
          type: "paragraph",
          text: "[Xem cách tìm bằng chứng cho câu hỏi suy luận](/wiki/cach-lam-cau-hoi-suy-luan-reading) khi cần luyện đọc kỹ quan hệ giữa các ý.",
        },
      ],
    },
  ],
};

export const problemSolutionEssayGuide: WikiArticle = {
  title: "Cách viết Problem–Solution Essay: Phân tích vấn đề và chọn giải pháp",
  seoTitle: "Cách viết Problem–Solution Essay: Dàn ý và bài mẫu",
  description: "Học cách viết Problem Solution Essay: phân biệt vấn đề, nguyên nhân và hệ quả, rồi chọn giải pháp có người thực hiện và cơ chế rõ. Có bài mẫu và đề luyện.",
  slug: "cach-viet-problem-solution-essay",
  category: "writing",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "6 phút",
  publishedAt: writingGuidesDate,
  sections: [
    {
      id: "intro",
      blocks: [
        {
          type: "paragraph",
          text: "Với đề hỏi cách giảm lượng thức ăn thừa ở trường, câu *Schools should raise awareness* chưa cho người đọc biết việc gì sẽ thay đổi. Nếu nhiều học sinh bỏ lại thức ăn vì suất ăn quá lớn, cho phép các em chọn suất nhỏ rồi lấy thêm khi cần là giải pháp nhắm đúng nguyên nhân. Bài viết cần giải thích cơ chế đó và xem nhà trường có thực hiện được hay không.",
          englishExamples: true,
        },
      ],
    },
    {
      id: "phan-biet-problem-solution-voi-causes-solutions",
      heading: "Phân biệt Problem–Solution với Causes–Solutions",
      blocks: [
        {
          type: "table",
          headers: [
            "Câu hỏi trong đề",
            "Nội dung cần viết",
          ],
          rows: [
            [
              "*What problems does this cause, and how can they be addressed?*",
              "Nêu hệ quả của hiện tượng rồi giải thích cách giảm từng hệ quả quan trọng.",
            ],
            [
              "*Why does this happen, and what can be done about it?*",
              "Nêu nguyên nhân của hiện tượng rồi chọn biện pháp tác động vào nguyên nhân đó.",
            ],
            [
              "*What is the main problem, and what is the most effective solution?*",
              "Chọn một vấn đề chính và một giải pháp ưu tiên. Giải thích tiêu chí như mức tác động hoặc khả năng thực hiện.",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "Ví dụ, **thức ăn thừa** là hiện tượng. **Suất ăn cố định quá lớn** có thể là nguyên nhân. **Chi phí nguyên liệu tăng và nhiều thức ăn còn dùng được bị bỏ đi** là hệ quả. Cùng một chủ đề nhưng câu hỏi trong đề quyết định phần nào cần phân tích.",
        },
      ],
    },
    {
      id: "cach-ghep-nguyen-nhan-voi-giai-phap",
      heading: "Cách ghép nguyên nhân với giải pháp",
      blocks: [
        {
          type: "paragraph",
          text: "Dùng bốn câu hỏi khi lập dàn ý: **Ai chịu trách nhiệm? Họ làm gì? Hành động đó tác động vào đâu? Kiểm tra kết quả bằng cách nào?**",
        },
        {
          type: "table",
          headers: [
            "Nguyên nhân",
            "Hành động",
            "Điều có thể kiểm tra",
          ],
          rows: [
            [
              "Suất ăn cố định lớn hơn nhu cầu của một số học sinh.",
              "Căng tin cho chọn suất nhỏ, giữ lựa chọn lấy thêm.",
              "Thức ăn thừa trên đĩa và thời gian xếp hàng.",
            ],
            [
              "Nhà bếp nấu theo ước lượng cũ dù số học sinh ăn thay đổi.",
              "Nhà bếp dùng đăng ký trước và dự trù một lượng nhỏ cho người chưa đặt.",
              "Khẩu phần chưa được phục vụ và số học sinh không mua được bữa.",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "Nếu muốn thêm câu về hạn chế, chọn một khó khăn đi kèm chính giải pháp đó. Suất nhỏ có thể làm tăng số lượt quay lại quầy. Câu tiếp theo có thể giải thích việc bố trí quầy lấy thêm sẽ xử lý vấn đề ra sao.",
        },
      ],
    },
    {
      id: "bai-mau-problem-solution-essay",
      heading: "Bài mẫu Problem–Solution Essay",
      blocks: [
        {
          type: "paragraph",
          text: "**Đề:**",
        },
        {
          type: "quote",
          lang: "en",
          text: "Many school canteens throw away food every day. Why does this happen, and what can schools do to reduce the waste?",
        },
        {
          type: "disclosure",
          text: "Đọc bài mẫu và phân tích",
          blocks: [
            {
              type: "paragraph",
              text: "School canteens often discard food because they prepare more meals than pupils buy and serve portions larger than some pupils want. Schools can address these two sources of waste by planning production around demand and giving pupils more control over serving sizes.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "One source of waste is the difficulty of predicting how many pupils will buy lunch. Attendance may be lower on the day of a school trip, while demand may rise when a popular dish is available. If the kitchen prepares the same number of portions each day, the mismatch leaves edible food unsold. A simple booking system would give staff a better starting point. They could still prepare a small reserve for pupils who decide to buy lunch on the day. Comparing bookings with actual sales would help the kitchen adjust that reserve over time.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "Food is also wasted after it has been served. A standard portion may suit a pupil who has just finished sports practice but be excessive for another pupil. Offering a smaller serving with the option of a second helping would let pupils make an initial choice without the risk of going hungry. A separate station for second helpings could keep the main queue moving. Staff should compare the amount left on plates before and after the change, since fewer servings alone would tell them little about what pupils had eaten.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "Together, these changes would address waste both before and after food is served. They would also give schools a way to check whether the savings were achieved without reducing access to lunch.",
              lang: "en",
            },
            {
              type: "paragraph",
              text: "**Cặp 1** xử lý thức ăn chưa bán. Bài giải thích vì sao nhu cầu dao động, rồi cho nhà bếp một cách dự đoán và điều chỉnh lượng dự phòng.",
            },
            {
              type: "paragraph",
              text: "**Cặp 2** xử lý thức ăn còn lại trên đĩa. Bài nêu một vướng mắc khi thực hiện và đề xuất chỉ số đo đúng phần cần giảm.",
            },
          ],
        },
      ],
    },
    {
      id: "bai-luyen-problem-solution",
      heading: "Bài luyện Problem–Solution",
      blocks: [
        {
          type: "quote",
          lang: "en",
          text: "Many students are reluctant to ask questions in class, even when they do not understand the lesson. Why does this happen, and what can teachers do about it?",
        },
        {
          type: "disclosure",
          text: "Xem hướng triển khai hai cặp nguyên nhân và giải pháp",
          blocks: [
            {
              type: "list",
              ordered: false,
              items: [
                "**Sợ lộ mình chưa hiểu.** Giáo viên cho học sinh nộp câu hỏi ẩn tên ở cuối một phần bài học, rồi dành vài phút giải đáp theo nhóm lỗi. Điều này giúp các em hỏi mà không phải phát biểu trước lớp.",
                "**Chưa biết diễn đạt chỗ vướng.** Cho học sinh đối chiếu hai lời giải ngắn theo cặp và chỉ ra bước đầu tiên mình không theo kịp. Một khung câu như *I understand why …, but I am unsure how …* giúp biến sự lúng túng chung thành câu hỏi cụ thể.",
                "**Kiểm tra:** So số câu hỏi có chỉ ra bước vướng và câu trả lời trong bài vận dụng sau khi giải thích lại.",
              ],
            },
          ],
        },
        {
          type: "paragraph",
          text: "[Luyện thêm trong Gym Writing](/gym/writing).",
        },
        {
          type: "paragraph",
          text: "[Ôn cách viết đoạn văn và phát triển ý](/wiki/cach-viet-doan-van-tieng-anh).",
        },
      ],
    },
  ],
};
