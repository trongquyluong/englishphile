import type { WikiArticle } from "../wiki-content";

export const sentenceTransformationGuide: WikiArticle = {
  title: "Cách làm bài viết lại câu tiếng Anh: Giữ nghĩa, đúng cấu trúc",
  seoTitle: "Cách làm bài viết lại câu tiếng Anh và 16 câu luyện",
  description: "Hướng dẫn làm Sentence Transformation: nhận diện cấu trúc, giữ đúng nghĩa, dùng từ khóa và tự chữa lỗi. Có 16 câu luyện kèm đáp án và nguồn ôn tập.",
  slug: "cach-lam-bai-viet-lai-cau-tieng-anh",
  category: "writing",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "10 phút",
  publishedAt: "2026-12-27",
  sections: [
    {
      id: "intro",
      blocks: [
        {
          type: "paragraph",
          text: "*You didn’t need to print the handouts* và *You needn’t have printed the handouts* đều nói việc in tài liệu là không cần thiết. Câu thứ nhất tự nó chưa cho biết em có in hay không. Câu thứ hai cho biết em **đã in**, dù không cần. Khi viết lại câu, một chi tiết như vậy đủ để làm đổi nghĩa dù câu mới đúng ngữ pháp.",
          englishExamples: true,
        },
        {
          type: "paragraph",
          text: "Vì vậy, hãy làm theo thứ tự **xác định nghĩa cần giữ → đọc khung câu mới → chọn cấu trúc → kiểm tra nghĩa lần nữa**.",
          englishExamples: true,
        },
      ],
    },
    {
      id: "hai-dang-bai-viet-lai-cau-thuong-gap",
      heading: "Hai dạng bài viết lại câu thường gặp",
      blocks: [
        {
          type: "table",
          headers: [
            "Dạng",
            "Đề cho gì?",
            "Việc cần kiểm tra",
          ],
          rows: [
            [
              "**Sentence rewriting**",
              "Câu gốc và phần mở đầu câu mới, chẳng hạn *Only after …*",
              "Giữ phần cho sẵn. Hoàn thành câu theo đúng cấu trúc và ý gốc.",
            ],
            [
              "**Key Word Transformation**",
              "Câu gốc, từ khóa và một câu có chỗ trống",
              "Dùng nguyên dạng từ khóa. Đọc hai bên chỗ trống, tuân thủ giới hạn từ và cách ghi đáp án theo đề.",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "Cambridge B2 First Part 4 yêu cầu **2–5 từ**, còn C1 Advanced Part 4 yêu cầu **3–6 từ**, đều tính cả từ khóa. Đây là hai định dạng để luyện thêm. Khi làm đề Chuyên Anh hoặc HSG, đọc quy định ngay trên đề em đang làm, kể cả việc ghi riêng phần điền hay viết cả câu. [Hướng dẫn B2 First Part 4](https://www.cambridgeenglish.org/images/168044-b2-first-and-b2-first-for-schools-teaching-tips.pdf#page=7) · [Đặc tả và mẫu C1 Advanced Part 4](https://englishpages.cambridge.org/hubfs/C1%20Advanced%20test%20specification%20and%20mark%20scheme.pdf?hsLang=en#page=5)",
          englishExamples: true,
        },
      ],
    },
    {
      id: "quy-trinh-lam-bai-trong-nam-buoc",
      heading: "Quy trình làm bài trong năm bước",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "**Gạch các chi tiết phải giữ.** Ai làm gì, lúc nào, có thực sự xảy ra không, mức độ chắc chắn ra sao? Từ *only*, *never*, *almost* hay *might* có thể quyết định nghĩa.",
            "**Đọc cả phần trước và sau ô trống.** Với *The chair warned us ___ the file*, có thể cần *not to open* hoặc *against opening*. Với *The chair warned us against ___ the file*, khung đã có *against* nên em cần dạng *-ing* ở động từ theo sau.",
            "**Viết nháp cụm chính trước.** Chẳng hạn *(had) difficulty finding*, *objected to paying*, *is believed to have left*. Sau đó mới chỉnh thì, đại từ và bổ ngữ để ghép với phần đề cho.",
            "**Đọc câu mới như một câu độc lập.** Kiểm trợ động từ, chủ ngữ, giới từ và phần đề đã in sẵn. Sau *did* dùng nguyên mẫu. Sau *despite* có thể dùng cụm danh từ hoặc dạng *-ing*. Nếu cần giữ cả mệnh đề, có thể dùng *despite the fact that* khi khung và số từ cho phép.",
            "**Diễn giải ngược về câu gốc.** Câu mới có giữ kết quả, thời gian, phạm vi và mức độ không? Với dạng từ khóa, kiểm nguyên dạng từ và số từ ở chính ô trống.",
          ],
        },
      ],
    },
    {
      id: "bon-vi-du-giai-tung-buoc",
      heading: "Bốn ví dụ giải từng bước",
      blocks: [
        {
          type: "subheading",
          text: "1. Only after và vị trí đảo ngữ",
        },
        {
          type: "quote",
          lang: "en",
          text: "We did not realise how much data was missing until the backup was checked.\nOnly after ____________________________________________________________.",
        },
        {
          type: "paragraph",
          text: "*Until* cho biết thời điểm nhận ra. Đưa sự kiện kiểm bản sao lên sau *Only after* rồi đảo **mệnh đề chính** *we realised*: dùng *did we realise*. Bản sao là đối tượng được kiểm, nên giữ bị động ở vế đầu.",
          englishExamples: true,
        },
        {
          type: "paragraph",
          text: "**Đáp án:** *Only after the backup was checked did we realise how much data was missing.*",
          englishExamples: true,
        },
        {
          type: "subheading",
          text: "2. Thể bị động tường thuật và thời điểm hành động",
        },
        {
          type: "quote",
          lang: "en",
          text: "Investigators believe the driver left before dawn. (**HAVE**)\nThe driver is believed __________________ before dawn.",
        },
        {
          type: "paragraph",
          text: "Niềm tin được nêu ở hiện tại, việc rời đi được cho là đã xảy ra trước đó. Khung đã có *is believed*, nên dùng động từ nguyên mẫu hoàn thành *to have left*. *To leave* không biểu thị rõ quan hệ thời gian này.",
          englishExamples: true,
        },
        {
          type: "paragraph",
          text: "**Phần điền:** *to have left* (3 từ).",
          englishExamples: true,
        },
        {
          type: "subheading",
          text: "3. Động từ tường thuật và điều người nói phủ nhận",
        },
        {
          type: "quote",
          lang: "en",
          text: "“I didn’t take the spare key,” Mai said. (**DENIED**)\nMai __________________ the spare key.",
        },
        {
          type: "paragraph",
          text: "Câu gốc cho biết Mai phủ nhận hành động. Sau *deny* có thể dùng *-ing*. Dạng *having taken* làm rõ hành động bị phủ nhận có trước lời nói. Sắc thái xác định đúng người nói và đúng người thực hiện hành động.",
          englishExamples: true,
        },
        {
          type: "paragraph",
          text: "**Phần điền:** *denied taking* hoặc *denied having taken*.",
          englishExamples: true,
        },
        {
          type: "subheading",
          text: "4. Phân biệt điều cấm, việc không bắt buộc và việc đã làm thừa",
        },
        {
          type: "table",
          headers: [
            "Câu gốc",
            "Dạng viết lại phù hợp",
            "Nghĩa cần giữ",
          ],
          rows: [
            [
              "*It is forbidden to enter this room.*",
              "*You must not enter this room.*",
              "Có lệnh cấm.",
            ],
            [
              "*You are not required to attend the second meeting.*",
              "*You do not have to attend the second meeting.*",
              "Việc tham dự là tùy chọn.",
            ],
            [
              "*You printed the handouts, but it was unnecessary.*",
              "*You need not have printed the handouts.*",
              "Việc in đã xảy ra và không cần thiết.",
            ],
          ],
        },
      ],
    },
    {
      id: "hoc-theo-nhom-nghia-va-cau-truc",
      heading: "Học theo nhóm nghĩa và cấu trúc",
      blocks: [
        {
          type: "table",
          headers: [
            "Khi câu gốc nói về…",
            "Mẫu nên học",
            "Chi tiết hay mất khi đổi",
          ],
          rows: [
            [
              "**Mốc bắt đầu, thời lượng, lần gần nhất**",
              "*started … and still … → have/has been … since …* · *last … in May → have/has not … since May*",
              "Phân biệt mốc với độ dài. Chỉ dùng mẫu kéo đến hiện tại nếu ý gốc hỗ trợ.",
            ],
            [
              "**Mức độ dẫn tới một kết quả**",
              "*so + adj + that …* · *such + noun phrase + that …* · *too + adj + for somebody + to V*",
              "Giữ đúng người bị ảnh hưởng và vế kết quả. *Very* chỉ mức độ, còn *too* nói về mức độ vượt ngưỡng cần thiết.",
            ],
            [
              "**Giả định và hệ quả**",
              "*If it had not been for … → Had it not been for …*",
              "Giữ thời gian ở cả hai vế. *Would have missed* là hệ quả giả định trong quá khứ.",
            ],
            [
              "**Ý kiến hoặc thông tin được tường thuật**",
              "*is said/believed to V* · *is said/believed to have V3* · *warn somebody not to V* · *deny V-ing*",
              "Giữ nguồn tường thuật nếu quan trọng. Không biến một nhận định thành sự kiện đã được xác nhận.",
            ],
            [
              "**Tình huống tương phản**",
              "*although + clause* · *despite + noun phrase/V-ing* · *despite the fact that + clause*",
              "Giữ cả ý nhượng bộ và điều thật sự xảy ra.",
            ],
            [
              "**Diễn đạt bằng cụm từ**",
              "*tolerate → put up with* · *be surprised by → be taken aback by* · *it is pointless to V → there is no point in V-ing*",
              "Học cả giới từ, bổ ngữ, mức độ và ngữ cảnh. Từ gần nghĩa có thể khác sắc thái.",
            ],
          ],
        },
      ],
    },
    {
      id: "cach-hoc-de-nho-cau-truc-va-dung-duoc-khi-thi",
      heading: "Cách học để nhớ cấu trúc và dùng được khi thi",
      blocks: [
        {
          type: "paragraph",
          text: "Mỗi buổi có thể dành khoảng 15–20 phút cho một nhóm. Chọn hai mẫu, tự viết hai **cặp câu tương đương** cho mỗi mẫu rồi làm 4–6 câu ngắn. Học *warn somebody not to do something* cùng một câu có người được cảnh báo sẽ dễ áp dụng hơn việc ghi riêng *warn = cảnh báo*.",
          englishExamples: true,
        },
        {
          type: "list",
          ordered: false,
          items: [
            "**Ngày đầu:** Làm câu theo nhóm. Khi sai, ghi mã lỗi như **N** (đổi nghĩa), **K** (sai khung), **T** (sai thì) hoặc **F** (sai chỉ dẫn về từ khóa hay số từ). Ghi đúng phần gây lỗi.",
            "**Sau một ngày:** Che đáp án và làm lại câu sai từ đầu. Giải thích một chi tiết phải giữ trước khi ghi đáp án.",
            "**Sau vài ngày:** Trộn các nhóm vào một set ngắn có bấm giờ. Khi gặp câu khó, gạch mốc và khung trước, rồi quay lại nếu chưa tìm được từ. Khi chữa, thử một câu mới cùng mẫu để kiểm tra khả năng áp dụng.",
          ],
        },
        {
          type: "paragraph",
          text: "Ví dụ mục ghi lỗi: *denied to take → denied taking* (**K**) · *deny + V-ing* · *He denied copying the figures*. Với lỗi nghĩa, ghi rõ chi tiết bị mất, chẳng hạn *đã in* hoặc *chỉ nhận ra sau lúc kiểm tra*.",
        },
      ],
    },
    {
      id: "bai-luyen-viet-lai-cau-gom-16-cau",
      heading: "Bài luyện viết lại câu gồm 16 câu",
      blocks: [
        {
          type: "subheading",
          text: "A. Hoàn thành câu theo phần mở đầu đã cho",
        },
        {
          type: "paragraph",
          text: "Viết câu thứ hai sao cho giữ nghĩa của câu thứ nhất. Giữ nguyên phần mở đầu đã cho.",
        },
        {
          type: "list",
          ordered: true,
          items: [
            "I last spoke to Linh in early May.\nI have _________________________________________________________________.",
            "The application form was so complicated that none of us could complete it without help.\nIt was such _____________________________________________________________.",
            "The volunteers spotted the duplicate entry only when they compared the two lists.\nOnly when ______________________________________________________________.",
            "It is believed that someone leaked the report before the meeting.\nThe report is believed ___________________________________________________.",
            "The guard held the doors open, so we caught the last train.\nBut for _________________________________________________________________.",
            "Although it was raining heavily, the match started on time.\nDespite ________________________________________________________________.",
          ],
          lang: "en",
          preserveLines: true,
        },
        {
          type: "subheading",
          text: "B. Viết lại với từ khóa",
        },
        {
          type: "paragraph",
          text: "Điền **2–7 từ**, tính cả từ khóa. Giữ nguyên dạng của từ khóa và chỉ ghi phần điền. Giới hạn này áp dụng cho bài luyện dưới đây. Bài luyện không cần dùng dạng rút gọn.",
          englishExamples: true,
        },
        {
          type: "list",
          ordered: true,
          items: [
            "Arguing about who made the mistake is pointless. (**POINT**)\nThere is ______________________________ about who made the mistake.",
            "“I did not delete the folder,” the assistant said. (**DENIED**)\nThe assistant ______________________________ the folder.",
            "You printed an extra set of copies, but it was not necessary. (**NEED**)\nYou ______________________________ an extra set of copies.",
            "If we had not received the late warning, we would have crossed the bridge. (**HAD**)\n______________________________ the late warning, we would have crossed the bridge.",
            "The instructions were very unclear to the new volunteers. (**FAR**)\nThe instructions were ______________________________ to the new volunteers.",
            "The residents could no longer tolerate the noise. (**UP**)\nThe residents ______________________________ the noise any longer.",
            "People think the curator left the building before dawn. (**IS**)\nThe curator ______________________________ the building before dawn.",
            "We did not count the votes until after the doors had closed. (**UNTIL**)\nIt ______________________________ the doors had closed that we counted the votes.",
            "Under no circumstances are visitors permitted to remove documents from this room. (**ACCOUNT**)\n______________________________ visitors remove documents from this room.",
            "I was very surprised by how bluntly she rejected the proposal. (**TAKEN**)\nI was ______________________________ how bluntly she rejected the proposal.",
          ],
          start: 7,
          lang: "en",
          preserveLines: true,
        },
        {
          type: "disclosure",
          text: "Xem đáp án và giải thích từng câu",
          blocks: [
            {
              type: "list",
              ordered: true,
              items: [
                "**I have not spoken to Linh since early May.** *Early May* là mốc lần cuối. *Since* nối mốc đó với hiện tại.",
                "**It was such a complicated application form that none of us could complete it without help.** Dùng *such + a + adjective + singular noun + that …*. Giữ cả *none of us* và điều kiện *without help*.",
                "**Only when the volunteers compared the two lists did they spot the duplicate entry.** Đảo ở vế chính. Sau *did* dùng *spot*.",
                "**The report is believed to have been leaked before the meeting.** *To have been leaked* giữ cả hành động xảy ra trước lẫn bị động. Chủ ngữ mới là báo cáo.",
                "**But for the guard holding the doors open, we would have missed the last train.** *But for* đưa nguyên nhân có thật vào giả định ngược. Vế sau dùng *would have missed* để nói kết quả đã có thể xảy ra trong quá khứ.",
                "**Despite the heavy rain, the match started on time.** Đổi mệnh đề *it was raining heavily* thành cụm danh từ *the heavy rain*. *Despite the fact that it was raining heavily* cũng có thể dùng.",
                "**no point in arguing** (4 từ). Mẫu *there is no point in V-ing*. Sau ô đã có *about*.",
                "**denied deleting** (2 từ) hoặc **denied having deleted** (3 từ). Cả hai diễn đạt việc trợ lý phủ nhận đã xóa thư mục.",
                "**need not have printed** (4 từ). Câu gốc xác nhận việc in đã xảy ra. *Did not need to print* tự nó không giữ được hàm ý ấy.",
                "**Had it not been for** (5 từ). Đây là đảo ngữ của *If it had not been for*. Vế kết quả đã được cho.",
                "**far from clear** (3 từ). *Far from* nhấn mạnh rằng hướng dẫn rất thiếu rõ ràng. Khung đã có *were*.",
                "**could not put up with** (5 từ). *Put up with* nghĩa là chịu đựng. Cụm *any longer* đã in sẵn, nên dùng *not* và tránh lặp *no longer*.",
                "**is thought to have left** (5 từ). *Is thought* giữ ý người ta cho rằng. *To have left* đặt việc rời đi trước thời điểm nhận định.",
                "**was not until after** (4 từ). Dùng *It was not until … that …* và giữ *after*. Vì đây là cấu trúc nhấn mạnh với *it*, viết *that we counted*, giữ trật tự chủ ngữ–động từ.",
                "**On no account may** (4 từ). Đảo *may* lên trước *visitors*. Từ khóa nằm trong cụm *on no account*, giữ nghĩa cấm.",
                "**taken aback by** (3 từ). *Be taken aback by* diễn đạt sự ngạc nhiên mạnh. Giữ từ chỉ cách thức *bluntly*, đã có trong câu mới.",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "tai-lieu-hoc-va-luyen-them",
      heading: "Tài liệu học và luyện thêm",
      blocks: [
        {
          type: "list",
          ordered: false,
          items: [
            "**[Cambridge English – B2 First Preparation](https://www.cambridgeenglish.org/exams-and-tests/qualifications/first/preparation/).** Mở bộ đề mẫu Reading and Use of English, làm Part 4 rồi đối chiếu đáp án. Phù hợp khi cần luyện viết lại với từ khóa và giới hạn ngắn.",
            "**[Cambridge English – C1 Advanced Preparation](https://www.cambridgeenglish.org/exams-and-tests/qualifications/advanced/preparation/).** Chọn Part 4 trong đề mẫu để luyện cấu trúc dài hơn và cụm từ gần nghĩa. Chữa theo từng phần chuyển đổi thay vì chỉ chép đáp án.",
            "**[British Council LearnEnglish – Reported speech: reporting verbs](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/reported-speech-reporting-verbs).** Ôn khung theo sau các động từ như *deny*, *admit*, *warn* rồi làm bài luyện có sẵn.",
            "**[Contests Englishphile](/contests?level=thcs).** Chọn đề đúng kỳ thi và đọc chỉ dẫn ở phần viết lại. Dùng đề thật để kiểm cách ra câu và quy ước ghi đáp án.",
            "**[Gym Writing Englishphile](/gym/writing?level=THCS&format=transformation).** Tìm dạng Viết lại câu để luyện xen kẽ các nhóm cấu trúc.",
            "**[Ôn chuyên đề Đảo ngữ trong Wiki](/wiki/dao-ngu-trong-tieng-anh).** Xem thêm cách đảo trợ động từ sau *Only after* và trong câu điều kiện.",
          ],
        },
        {
          type: "paragraph",
          text: "Toàn bộ ví dụ và 16 câu luyện trên trang do Englishphile biên soạn.",
        },
      ],
    },
  ]
};
