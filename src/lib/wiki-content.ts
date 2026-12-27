import {
  inversionGuide, opinionEssayGuide, readingInferenceGuide, studyGuidesDate,
  wordFormationFurtherPractice, wordFormationGuide,
} from "./wiki/study-guides";
import { twelveTenses } from "./wiki/twelve-tenses";
import { sentenceTransformationGuide } from "./wiki/sentence-transformation-guide";
import {
  discussionEssayGuide, paragraphWritingGuide, problemSolutionEssayGuide, summaryWritingGuide,
} from "./wiki/writing-guides";

export type WikiCategoryId = "use-of-english" | "reading" | "writing" | "listening" | "exam-strategy";

export type WikiBlock =
  | { type: "paragraph"; text: string; lang?: string; englishExamples?: boolean; preserveLines?: boolean }
  | { type: "subheading"; text: string; lang?: string }
  | { type: "quote"; text: string; lang: string }
  | { type: "list"; ordered: boolean; items: string[]; lang?: string; start?: number; preserveLines?: boolean }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "disclosure"; text: string; blocks: WikiBlock[]; aliases?: string[] };

export type WikiSection = { id: string; heading?: string; aliases?: string[]; blocks: WikiBlock[] };

export type WikiArticle = {
  slug: string;
  title: string;
  seoTitle: string;
  description: string;
  category: WikiCategoryId;
  readingTime: string;
  level?: string;
  author?: string;
  publishedAt?: string;
  updatedAt?: string;
  sections: WikiSection[];
};

export const wikiCategoryLabels: Record<WikiCategoryId, string> = {
  "use-of-english": "Use of English",
  reading: "Reading",
  writing: "Writing",
  listening: "Listening",
  "exam-strategy": "Chiến thuật thi",
};

export const wikiCategoryOrder: WikiCategoryId[] = [
  "use-of-english",
  "reading",
  "writing",
  "listening",
  "exam-strategy",
];

export const wikiArticles: WikiArticle[] = [
  twelveTenses,
  inversionGuide,
  readingInferenceGuide,
  opinionEssayGuide,
  paragraphWritingGuide,
  discussionEssayGuide,
  summaryWritingGuide,
  problemSolutionEssayGuide,
  sentenceTransformationGuide,
  {
    slug: "cach-lam-gapped-text",
    title: "Cách làm Gapped Text: 5 bước điền câu, đoạn văn",
    seoTitle: "Cách làm Gapped Text trong đề Chuyên Anh và HSG",
    description: "Học cách làm Gapped Text trong đề chuyên Anh và HSG: đọc hai phía ô trống, lần theo mạch lập luận, loại đáp án nhiễu và luyện 5 câu có giải thích.",
    category: "reading",
    level: "THCS và THPT",
    author: "Englishphile",
    readingTime: "8 phút",
    publishedAt: "2026-12-20",
    sections: [
      {
        id: "intro",
        blocks: [
          {
            type: "paragraph",
            text: "Gapped Text là dạng đọc hiểu yêu cầu chọn câu hoặc đoạn văn để điền vào chỗ trống trong một văn bản. Muốn điền đúng, hãy đọc **cả câu trước lẫn câu sau ô trống**. Một phương án có thể nối rất mượt với câu trước, nhưng nếu câu sau đột nhiên nhắc đến một việc chưa hề xảy ra thì bạn cần thử phương án khác.",
          },
        ],
      },
      {
        id: "gapped-text-la-gi",
        heading: "Gapped Text là gì?",
        blocks: [
          {
            type: "paragraph",
            text: "Đề có thể bỏ một câu ở giữa đoạn hoặc bỏ cả một đoạn ở giữa bài. Bạn chọn từ danh sách phương án và dùng mỗi phương án theo chỉ dẫn của đề. Số phương án thừa cũng tùy đề.",
          },
          {
            type: "list",
            ordered: false,
            items: [
              "**Điền câu:** Quan sát đại từ, từ chỉ định, cụm danh từ được nhắc lại và quan hệ giữa các câu liền kề.",
              "**Điền đoạn:** Xác định nhiệm vụ của cả đoạn. Đoạn đó đưa ví dụ, giải thích một kết quả, kể bước tiếp theo hay chuyển từ lợi ích sang hạn chế? Sau đó kiểm tra hai đầu đoạn.",
            ],
          },
        ],
      },
      {
        id: "nam-buoc-lam-bai",
        heading: "Cách làm Gapped Text trong 5 bước",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "**Đọc lướt bài để biết mạch chính.** Tóm tắt mỗi đoạn bằng vài từ như *kế hoạch ban đầu → vấn đề → thử cách mới → kết quả*. Bạn sẽ dễ phát hiện một phương án kể kết quả quá sớm.",
              "**Đọc hai phía ô trống rồi dự đoán nội dung cần điền.** Nếu sau ô có *this second trial*, hãy hỏi lần thử thứ hai là gì. Nếu câu sau bắt đầu bằng *Nevertheless*, hãy xác định điều mà câu đó nhượng bộ hoặc đối lập.",
              "**Đọc phương án và gạch dấu hiệu nối.** Chú ý cụm như *both*, *the latter*, *a second attempt* và *such a change*. Mỗi cụm đặt ra một câu hỏi cụ thể: hai đối tượng nào, đối tượng sau là gì, lần đầu xảy ra khi nào, thay đổi nào?",
              "**Điền ô có bằng chứng rõ trước.** Khi hai phương án cùng chủ đề, đọc thành chuỗi **trước → phương án → sau**. Ưu tiên phương án vừa giải thích được câu kế tiếp vừa đưa bài tiến đúng hướng. Với ô còn phân vân, ghi hai ứng viên rồi quay lại sau.",
              "**Đọc lại cả bài đã điền.** Kiểm tra trình tự thời gian, người thực hiện, thông tin được giới thiệu lần đầu và các cụm quy chiếu. So lại quy tắc dùng phương án trong đề trước khi chốt.",
            ],
          },
        ],
      },
      {
        id: "dau-hieu-loai-phuong-an-nhieu",
        heading: "Bốn dấu hiệu giúp loại phương án nhiễu",
        blocks: [
          {
            type: "table",
            headers: ["Dấu hiệu", "Câu hỏi cần đặt ra"],
            rows: [
              [
                "**Quy chiếu** (*this change, both versions, the latter*)",
                "Trước đó có đúng thay đổi, hai phiên bản hoặc cặp đối tượng mà cụm này nhắc tới không?",
              ],
              [
                "**Từ nối** (*however, therefore, for instance*)",
                "Hai ý có thật sự đối lập, có quan hệ nguyên nhân–kết quả hay một ý đang minh họa cho ý kia?",
              ],
              ["**Diễn đạt lại** (*a ban on cars → the restriction*)", "Hai cụm đang gọi cùng một sự việc, hay chỉ tình cờ có từ vựng cùng chủ đề?"],
              ["**Trình tự** (*at first, a second trial, by then*)", "Sự kiện này đã xảy ra ở thời điểm đó chưa? Phương án có nhảy mất một bước không?"],
            ],
          },
          {
            type: "paragraph",
            text: "**Ví dụ.** Đọc ba dòng sau và thử điền A hoặc B.",
          },
          {
            type: "quote",
            text: "The first survey asked residents how often they visited the park.\n[Ô trống]\nThe revised questionnaire therefore separated organised events from everyday visits.",
            lang: "en",
          },
          {
            type: "list",
            ordered: false,
            items: [
              "**A.** Several residents said they had counted only visits to festivals, while others had included their daily walks.",
              "**B.** Several residents asked whether the park would host more festivals in the summer.",
            ],
            lang: "en",
          },
          {
            type: "paragraph",
            text: "**Chọn A.** Cả hai phương án đều nói về người dân và lễ hội. A chỉ ra rằng mỗi người hiểu *visit* theo một cách, nên việc tách hai kiểu lượt ghé thăm là hợp lý. B đặt ra câu hỏi về lịch lễ hội và để từ *therefore* ở câu sau thiếu một nguyên nhân thuyết phục.",
            englishExamples: true,
          },
        ],
      },
      {
        id: "dien-doan-van",
        heading: "Khi đề bỏ cả một đoạn văn",
        blocks: [
          {
            type: "paragraph",
            text: "Hãy đọc **câu cuối đoạn trước và câu đầu đoạn sau**, rồi xác định đoạn bị bỏ cần làm việc gì. Ví dụ, trước chỗ trống tác giả kể rằng thư viện chuyển hộp trả sách ra ngoài cổng. Sau chỗ trống, tác giả viết *Those mixed results prompted a second trial*. Đoạn cần điền phải cho thấy kết quả lần thử đầu có hai mặt. Một đoạn nói số sách trả đúng hạn tăng nhưng sách dễ bị ẩm khi mưa giải thích được *mixed results*. Một đoạn chỉ mô tả hộp trả sách làm bằng gì thì chưa đủ. Khi hai phương án có câu mở đầu cùng nói về chiếc hộp, hãy so cả câu kết để xem đoạn nào dẫn được sang lần thử thứ hai.",
            englishExamples: true,
          },
        ],
      },
      {
        id: "bai-luyen-gapped-text",
        heading: "Bài luyện Gapped Text",
        blocks: [
          {
            type: "paragraph",
            text: "**Five sentences have been removed from the text. Choose the sentence (A–F) that fits each gap (1–5). There is one extra sentence.**",
            lang: "en",
          },
          {
            type: "subheading",
            text: "The map that began with a disagreement",
            lang: "en",
          },
          {
            type: "paragraph",
            text: "For a local history project, a group of students asked older residents to draw the neighbourhood as they remembered it. One resident placed the Saturday market beside the railway bridge. Another drew it several streets away, outside the old swimming pool. The dates on their drawings suggested that both were describing the same decade. **[1]** On the new layer, the students marked each memory with the speaker’s name and the year they thought it referred to.",
            lang: "en",
          },
          {
            type: "paragraph",
            text: "Even with those labels, a visitor looking at the draft could easily mistake the most precise drawing for the most reliable one. The group therefore invited the residents back and showed them the two drawings side by side. **[2]** Once they made that distinction, the two locations no longer contradicted each other.",
            lang: "en",
          },
          {
            type: "paragraph",
            text: "The group was tempted to settle other disagreements in the same way. But when two residents remembered different years for the closure of the cinema, neither could give a date for a visit that might anchor their story. **[3]** Those records established when the last advertised screening took place, although they could not tell the students when the building was finally locked.",
            lang: "en",
          },
          {
            type: "paragraph",
            text: "The students wanted visitors to see the difference between what they had established and what they were still trying to establish. Yet the first printed draft showed every location as an identical black dot. **[4]** The key explained that the outline meant a date or location was still being checked.",
            lang: "en",
          },
          {
            type: "paragraph",
            text: "By the time the map went on display, some residents were still offering new details. Instead of replacing existing notes whenever a new story came in, the team recorded each proposed correction separately. **[5]** That record made it possible to see why a label had changed and which piece of evidence had prompted the change.",
            lang: "en",
          },
          {
            type: "subheading",
            text: "Phương án",
          },
          {
            type: "list",
            ordered: false,
            items: [
              "**A.** They kept solid dots for entries backed by evidence and switched to outlined dots for unresolved ones.",
              "**B.** The students turned instead to local newspapers, where they found weekly cinema listings.",
              "**C.** To avoid having to choose between the drawings, the students scanned them both at the same resolution.",
              "**D.** Each entry logged the new information, its source and whether it changed the public map.",
              "**E.** In conversation, they realised that one resident meant the row of stalls and the other meant the yard where the traders unloaded their vans.",
              "**F.** The disagreement persuaded the students to add a separate layer for memories, alongside the layer showing current streets.",
            ],
            lang: "en",
          },
          {
            type: "disclosure",
            text: "Xem đáp án và giải thích",
            blocks: [
              {
                type: "paragraph",
                text: "**Đáp án: 1F · 2E · 3B · 4A · 5D. Phương án thừa: C.**",
              },
              {
                type: "table",
                headers: ["Ô", "Vì sao khớp với cả hai phía"],
                rows: [
                  [
                    "**1 — F**",
                    "*The disagreement* chỉ hai vị trí chợ khác nhau. F giới thiệu một lớp bản đồ riêng cho ký ức, nên *On the new layer* có đối tượng rõ ràng.",
                  ],
                  [
                    "**2 — E**",
                    "Sau khi xem hai bản vẽ, cư dân phân biệt nơi bán hàng và nơi dỡ hàng. Đó là *that distinction* ở câu sau và cũng là lý do cả hai vị trí đều có thể đúng.",
                  ],
                  [
                    "**3 — B**",
                    "Ký ức về rạp phim thiếu một mốc đáng tin để kiểm tra. B chuyển sang lịch chiếu trên báo. *Those records* chỉ các lịch chiếu ấy, vốn xác nhận được buổi chiếu cuối có đăng báo nhưng chưa xác nhận được ngày khóa cửa.",
                  ],
                  [
                    "**4 — A**",
                    "Bản in ban đầu dùng một ký hiệu cho mọi trường hợp. A tạo hai loại chấm, giúp câu sau giải thích chính xác *the outline* có nghĩa gì.",
                  ],
                  [
                    "**5 — D**",
                    "Nhóm ghi riêng từng đề xuất sửa. D nêu thông tin được lưu trong từng mục, nên câu sau có thể giải thích vì sao hồ sơ này cho biết nhãn nào đổi và đổi dựa vào bằng chứng nào.",
                  ],
                ],
              },
              {
                type: "paragraph",
                text: "**Vì sao loại C?** Hai bản vẽ thật sự xuất hiện ở đầu bài, nên phương án nghe hợp chủ đề. Nhưng việc quét chúng cùng độ phân giải không tạo ra *the new layer* ở ô 1 và cũng không giải thích được *that distinction* ở ô 2.",
                englishExamples: true,
              },
            ],
          },
          {
            type: "paragraph",
            text: "Khi chữa bài, hãy ghi một dấu hiệu ở **mỗi phía ô trống**. Nếu lời giải của bạn chỉ là “đoạn này cũng nói về bản đồ”, hãy tìm thêm một cụm quy chiếu hoặc một quan hệ ý nghĩa cụ thể trước khi chọn.",
          },
        ],
      },
    ],
  },
  {
    slug: "cach-lam-phrasal-verbs-thi-chuyen-anh-hsg",
    title: "Phrasal verbs là gì? Cách làm bài cụm động từ thi Chuyên Anh và HSG",
    seoTitle: "Phrasal verbs thi Chuyên Anh và HSG | Cách làm bài",
    description: "Học cách chọn phrasal verbs trong đề Chuyên Anh và HSG. Nắm vị trí tân ngữ, ôn 16 cụm động từ và làm 15 câu có lời giải.",
    category: "use-of-english",
    level: "THCS và THPT",
    author: "Englishphile",
    readingTime: "9 phút",
    publishedAt: process.env.PHRASAL_VERBS_PUBLISHED_AT,
    sections: [
      {
        id: "intro",
        blocks: [
          {
            type: "paragraph",
            text: "Hai câu *They called off the debate* và *They put off the debate* đều đúng ngữ pháp. Nếu ban tổ chức thông báo cuộc tranh biện sẽ diễn ra vào thứ Sáu tuần sau, em cần chọn **put off** vì sự kiện được dời lịch. **Call off** có nghĩa là hủy. Đọc đúng chi tiết ấy thường giúp em loại được phương án nhiễu trước khi phải nhớ hết nghĩa của từng cụm."
          }
        ]
      },
      {
        id: "phrasal-verbs-la-gi",
        heading: "Phrasal verbs là gì?",
        blocks: [
          {
            type: "paragraph",
            text: "Phrasal verb là cụm gồm một động từ và một tiểu từ (*particle*) như *up*, *off*, *out* hoặc *down*. Chẳng hạn, *turn down* có thể có nghĩa là từ chối một lời đề nghị. Nhiều tài liệu ôn thi dùng tên *phrasal verbs* theo nghĩa rộng, gồm cả những cụm như *look after* và *put up with*. Khi làm bài, em cần biết **nghĩa trong câu, cụm có nhận tân ngữ hay không và tân ngữ đứng ở đâu**."
          },
          {
            type: "table",
            headers: ["Kiểu dùng", "Câu mẫu", "Vị trí tân ngữ"],
            rows: [
              ["Có tân ngữ, tách được", "*Please turn down the music.* / *Please turn the music down.*", "Với danh từ, cả hai vị trí đều dùng được ở nghĩa này. Với đại từ như *it* hoặc *them*, dùng *Please turn it down.*"],
              ["Có tân ngữ, giữ nguyên cụm", "*Mai looks after the twins.* → *Mai looks after them.*", "Đặt danh từ hoặc đại từ sau *after*."],
              ["Cụm ba từ thông dụng", "*I can put up with the noise.* → *I can put up with it.*", "Đặt tân ngữ sau *with*. Học theo mẫu của từng cụm."],
              ["Không có tân ngữ ở nghĩa đang dùng", "*The printer broke down during the test.*", "*During the test* cho biết thời điểm máy hỏng. *Broke down* đã diễn đạt trọn ý."]
            ]
          },
          {
            type: "paragraph",
            text: "Học vị trí tân ngữ **theo từng nghĩa**. *The plane took off* mang nghĩa máy bay cất cánh. Trong *She took her jacket off*, *take off* mang nghĩa cởi ra và có thể tách. Thay *her jacket* bằng *it* thì viết *She took it off*."
          },
          {
            type: "paragraph",
            text: "Với *look forward to*, **to** là giới từ. Sau cụm này dùng danh từ hoặc dạng *-ing*. Ví dụ *I’m looking forward to the final* và *I’m looking forward to seeing the final*."
          }
        ]
      },
      {
        id: "ba-buoc-chon-dap-an",
        heading: "Ba bước chọn đáp án trong đề thi",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: ["**Nói lại nghĩa cần điền.** Trong câu *Because the hall was flooded, the club moved the final to next month*, cụm *to next month* cho biết trận chung kết vẫn diễn ra vào dịp khác. Nghĩa cần tìm là “hoãn”, nên *put off* phù hợp.", "**Kiểm tra cả cụm và vị trí tân ngữ.** Nếu cần diễn đạt “tra từ đó”, *look it up* phù hợp vì *it* đứng trước *up*. Với “điều tra việc đó”, dùng *look into it*. Em có thể thay danh từ bằng *it* hoặc *them* để thử lại trật tự từ.", "**Đọc lại để kiểm thì và nghĩa trong cả câu.** Xem ai làm gì, câu có từ phủ định hoặc mốc thời gian nào cần giữ. Nếu đề cho từ khóa viết lại, giữ đúng từ khóa và đọc lại câu mới như một câu hoàn chỉnh."]
          },
          {
            type: "table",
            headers: ["Dạng bài", "Nên kiểm gì trước"],
            rows: [
              ["**Multiple Choice**", "Tìm một chi tiết giúp phân biệt hai cụm gần nghĩa. *Turn down an offer* là từ chối lời đề nghị. *Put off a decision* là lùi thời điểm ra quyết định."],
              ["**Open Cloze**", "Đọc cả phía sau chỗ trống. Trong *run ___ of batteries*, cặp *of batteries* và ngữ cảnh hết sạch pin dẫn đến *out*."],
              ["**Error Identification**", "Kiểm tra đại từ đứng đúng vị trí chưa. Trong *They put off it until Friday*, sửa *put off it* thành *put it off*."],
              ["**Sentence Transformation**", "Xác định phần nghĩa phải giữ rồi mới chọn cụm. *She discovered why it failed* có thể viết lại với *found out why it failed*. Cả hai câu đều cần giữ thì quá khứ và phần *why it failed*."]
            ]
          }
        ]
      },
      {
        id: "16-cum-theo-ngu-canh",
        heading: "16 cụm nên học theo ngữ cảnh",
        blocks: [
          {
            type: "paragraph",
            text: "Học cả cụm kèm một tân ngữ điển hình hoặc một câu ngắn. Khi hai cụm trông giống nhau, đặt chúng cạnh nhau để nhìn rõ chỗ khác về nghĩa."
          },
          {
            type: "table",
            headers: ["Cụm", "Nghĩa trong ví dụ", "Câu mẫu"],
            rows: [
              ["**put off**", "hoãn", "*The organisers put off the match until Sunday.*"],
              ["**call off**", "hủy", "*The organisers called off the match because the pitch was unsafe.*"],
              ["**turn down**", "từ chối", "*Ella turned down an offer of a summer job.*"],
              ["**look up**", "tra cứu", "*If you need the exact meaning, look the term up.*"],
              ["**look into**", "xem xét, điều tra", "*The school is looking into a complaint about the exam timetable.*"],
              ["**look after**", "chăm sóc, trông nom", "*My cousin looks after the dog on Mondays.*"],
              ["**look up to**", "kính trọng, ngưỡng mộ", "*The younger runners look up to their captain.*"],
              ["**look forward to**", "mong chờ", "*I’m looking forward to hearing the finalists speak.*"],
              ["**carry out**", "thực hiện", "*The students carried out a survey on travel habits.*"],
              ["**break down**", "hỏng, ngừng hoạt động", "*Our bus broke down on the way to the museum.*"],
              ["**run out of**", "dùng hết, cạn", "*The team ran out of tape before the final round.*"],
              ["**come up with**", "nghĩ ra", "*They came up with a way to reuse the old stage lights.*"],
              ["**catch up with**", "bắt kịp", "*I took an extra class to catch up with the rest of the group.*"],
              ["**put up with**", "chịu đựng", "*The neighbours had to put up with the noise for two weeks.*"],
              ["**make up for**", "bù đắp", "*The extra lesson made up for the time we lost.*"],
              ["**account for**", "giải thích nguyên nhân hoặc lý do", "*A fault in the sensor accounted for the unusual readings.*"]
            ]
          },
          {
            type: "paragraph",
            text: "Ở đề THPT, một cụm quen có thể xuất hiện với nghĩa khác. *Account for* trong *Online orders account for half of the shop’s sales* có nghĩa là “chiếm”. Hãy đọc cả chủ ngữ lẫn phần sau cụm động từ trước khi chọn nghĩa."
          }
        ]
      },
      {
        id: "bai-tap",
        heading: "Bài tập phrasal verbs có đáp án",
        blocks: [
          {
            type: "subheading",
            text: "A. Multiple Choice"
          },
          {
            type: "paragraph",
            text: "Chọn phương án phù hợp nhất."
          },
          {
            type: "list",
            ordered: true,
            lang: "en",
            preserveLines: true,
            items: [
              "The debate will still take place, but the hall is unavailable tonight, so the organisers have decided to ______ until next Friday.\nA. put off it · B. call it off · C. put it off · D. put it out",
              "The club’s receipts do not match the amounts recorded. A teacher will ______ the discrepancy to find out where the money went.\nA. look into · B. look up · C. look after · D. look forward to",
              "The label printer ______ halfway through the job. Its motor had overheated, so we had to finish by hand.\nA. took off · B. broke down · C. turned up · D. ran out",
              "The committee voted unanimously against the proposal and told the students it had been ______.\nA. held up · B. put forward · C. drawn up · D. turned down",
              "After comparing their schedules, the volunteers ______ a solution that allowed both groups to use the room.\nA. came up with · B. caught up with · C. put up with · D. looked up to",
              "Before approving the filter design, technicians must ______ three tests under identical conditions and record the results.\nA. bring up · B. turn down · C. carry out · D. come across",
              "The drilling made it hard to concentrate, but we had to ______ the noise until the builders finished.\nA. look forward to · B. put up with · C. come across · D. make up for",
              "The tutors scheduled two extra sessions to ______ the teaching time lost when the centre closed.\nA. run out of · B. come down with · C. get away with · D. make up for"
            ]
          },
          {
            type: "subheading",
            text: "B. Open Cloze"
          },
          {
            type: "paragraph",
            text: "Điền **một từ** vào mỗi chỗ trống."
          },
          {
            type: "list",
            ordered: true,
            start: 9,
            lang: "en",
            items: [
              "Nam looks ______ his younger cousins every Wednesday while their parents are at work.",
              "The robotics club has run ______ of batteries. The drawer is completely empty.",
              "We found a word we didn’t know, so we looked it ______ in a learner’s dictionary.",
              "Everyone in the group is looking forward ______ seeing the finished film."
            ]
          },
          {
            type: "subheading",
            text: "C. Sentence Transformation"
          },
          {
            type: "paragraph",
            text: "Điền phần còn thiếu sao cho câu sau giữ nguyên nghĩa. Dùng đúng từ trong ngoặc."
          },
          {
            type: "list",
            ordered: true,
            start: 13,
            lang: "en",
            preserveLines: true,
            items: [
              "The coach postponed the final trial until Monday. **(OFF)**\n→ The coach ____________________ until Monday.",
              "After being ill for a week, Mia worked to reach the same point in the course as her classmates. **(WITH)**\n→ After being ill for a week, Mia worked to ____________________ her classmates.",
              "The lack of funding explains most of the delays. **(ACCOUNTS)**\n→ The lack of funding ____________________ most of the delays."
            ]
          }
        ]
      },
      {
        id: "dap-an-va-loi-giai",
        heading: "Đáp án và lời giải",
        blocks: [
          {
            type: "disclosure",
            text: "Xem đáp án và lời giải 15 câu",
            blocks: [
              {
                type: "list",
                ordered: true,
                items: [
                  "**C — put it off.** *Still take place* và *until next Friday* cho biết cuộc tranh biện được dời lịch. Đại từ *it* đứng giữa *put* và *off*.",
                  "**A — look into.** Thầy cô cần điều tra vì sao số tiền trên biên lai và sổ ghi khác nhau. *Look up* thường dùng khi tra một mục thông tin.",
                  "**B — broke down.** Động cơ quá nóng làm máy ngừng hoạt động. *Break down* ở nghĩa này tự đứng sau chủ ngữ.",
                  "**D — turned down.** *Voted unanimously against* cho biết đề xuất bị bác. *Held up* chỉ việc bị trì hoãn.",
                  "**A — came up with.** Nhóm nghĩ ra một giải pháp sau khi đối chiếu lịch. Tân ngữ *a solution* đứng sau *with*.",
                  "**C — carry out.** *Carry out tests* là thực hiện các phép thử. *Must* đi với động từ nguyên mẫu.",
                  "**B — put up with.** Họ phải chịu tiếng khoan cho đến lúc thợ làm xong.",
                  "**D — make up for.** Hai buổi thêm bù cho thời gian dạy đã mất. Cụm giữ đủ *up for* trước tân ngữ.",
                  "**after.** *Look after someone* là trông nom người đó. *His younger cousins* đứng sau *after*.",
                  "**out.** Cụm đầy đủ là *run out of batteries*. Chi tiết ngăn kéo trống cho biết pin đã hết.",
                  "**up.** *Look up* là tra cứu. Đại từ *it* đứng giữa *looked* và *up*.",
                  "**to.** *Look forward to* đi với *seeing*. Ở đây *to* là giới từ.",
                  "**put off the final trial** hoặc **put the final trial off**. Cả hai vị trí đều được với tân ngữ danh từ. *Put* giữ nguyên hình thức ở quá khứ.",
                  "**catch up with.** *Catch up with her classmates* diễn đạt việc bắt kịp tiến độ của các bạn. *Worked to* đi với dạng nguyên mẫu *catch*.",
                  "**accounts for.** *Account for* mang nghĩa giải thích nguyên nhân trong câu này. Chủ ngữ *the lack of funding* hòa hợp với *accounts*."
                ]
              }
            ]
          }
        ]
      },
      {
        id: "on-lai-theo-loi-da-mac",
        heading: "Ôn lại theo lỗi đã mắc",
        blocks: [
          {
            type: "paragraph",
            text: "Sau mỗi lượt, ghi cạnh câu sai một lý do cụ thể, chẳng hạn “nhầm hoãn với hủy” hoặc “đặt *it* sau *off*”. Hôm sau, làm lại câu đó rồi đổi một chi tiết. Nếu đã viết được *The club put off the match*, thử đổi *the match* thành *it* và tự viết lại cả câu. Nếu sai vì chọn nhầm nghĩa, tự đặt hai câu có bối cảnh phân biệt được hai cụm."
          },
          {
            type: "paragraph",
            text: "[Luyện Use of English](/gym/use-of-english) · [Ôn cụm động từ trong kho Từ vựng](/vocabulary) · [Đọc thêm về Open Cloze và Guided Cloze](/wiki/cach-lam-cloze-test-open-cloze-guided-cloze)"
          },
          {
            type: "subheading",
            text: "Tham khảo"
          },
          {
            type: "list",
            ordered: false,
            items: ["[Cambridge Grammar — Phrasal verbs and multi-word verbs](https://dictionary.cambridge.org/uk/grammar/british-grammar/phrasal-verbs)", "[British Council LearnEnglish — Word order in phrasal verbs](https://learnenglish.britishcouncil.org/free-resources/grammar/c1/word-order-phrasal-verbs)"]
          }
        ]
      }
    ]
  },
  {
    "slug": "cach-lam-reading-thi-hsg-tieng-anh",
    "title": "Cách làm Reading trong đề thi HSG tiếng Anh",
    "seoTitle": "Cách làm Reading thi HSG tiếng Anh và Chuyên Anh",
    "description": "Cách làm Reading thi HSG tiếng Anh cho THCS và THPT. Tìm dẫn chứng, loại bẫy suy luận, làm Matching Headings và Gapped Text, rồi thử 8 câu có lời giải.",
    "category": "reading",
    "level": "THCS và THPT",
    "author": "Englishphile",
    "readingTime": "10 phút",
    publishedAt: process.env.READING_HSG_PUBLISHED_AT,
    "sections": [
      {
        "id": "intro",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Khi đề hỏi *Why did the school change its plan?*, tìm câu nói về lý do đổi kế hoạch. Câu có chữ *plan* có thể chỉ cho biết kế hoạch mới là gì. Đọc thêm một câu trước hoặc sau, rồi thử nói lại lý do bằng lời của em trước khi nhìn phương án."
          },
          {
            "type": "paragraph",
            "text": "Cách đó dùng được cho phần đọc hiểu trong đề HSG tiếng Anh và thi Chuyên Anh. Số đoạn, dạng câu và thang điểm tùy đề. Trước lúc làm, xem mỗi nhóm yêu cầu chọn phương án, điền từ hay ghép đoạn. Với phần điền, ghi nhớ giới hạn từ và quy định dùng lại lựa chọn nếu đề có nêu."
          }
        ]
      },
      {
        "id": "doc-bai-theo-ba-luot",
        "heading": "Đọc bài theo ba lượt",
        "blocks": [
          {
            "type": "list",
            "ordered": true,
            "items": [
              "**Đọc lướt để biết mỗi đoạn làm việc gì.** Ghi hai đến năm từ bên lề, chẳng hạn “lý do đổi giờ” hoặc “số liệu bị lệch”. Đọc qua chỗ có *however* hoặc *yet*. Câu đầu có thể nêu ý mà phần còn lại của đoạn sẽ bác bỏ.",
              "**Đọc đề và tìm vùng có dẫn chứng.** Tên riêng, mốc thời gian và thuật ngữ hiếm giúp xác định đoạn. Khi tìm từ khóa, nghĩ cả đến từ đồng nghĩa. *A drop in attendance* có thể khớp với *fewer people came*.",
              "**Đọc sát rồi đối chiếu với lựa chọn.** Kiểm tra ai làm, làm lúc nào, ở phạm vi nào và chắc tới mức nào. Nếu phân vân giữa hai đáp án, gạch dưới cụm khiến một đáp án đi quá lời tác giả. Để câu hỏi bao quát lại sau nếu các câu chi tiết giúp em hiểu mạch bài."
            ]
          },
          {
            "type": "paragraph",
            "text": "Gặp từ lạ, thử đọc tiếp hết câu. Nếu động từ, chủ ngữ và quan hệ giữa các ý đã rõ, em có thể làm câu hỏi mà chưa cần biết nghĩa chính xác của từ ấy. Quay lại tra nghĩa bằng ngữ cảnh khi từ đó nằm trong vùng dẫn chứng."
          }
        ]
      },
      {
        "id": "cach-xu-ly-tung-dang-reading",
        "heading": "Cách xử lý từng dạng Reading",
        "blocks": [
          {
            "type": "table",
            "headers": [
              "Dạng",
              "Việc cần làm"
            ],
            "rows": [
              [
                "Main Idea / Title",
                "Viết một câu tóm bài, nêu chủ đề và điều tác giả nói về chủ đề ấy. Đáp án đúng phải bao quát các đoạn chính, kể cả đoạn cuối."
              ],
              [
                "Detail / EXCEPT",
                "Tìm câu chứa dẫn chứng, kể cả khi đề diễn đạt lại. Với EXCEPT, đánh dấu từng lựa chọn đã có căn cứ rồi chọn mục còn lại theo yêu cầu của đề."
              ],
              [
                "Inference / Author’s Attitude",
                "Khoanh từ thể hiện mức độ hoặc thái độ như *may*, *surprisingly* và *only*. Chọn kết luận có thể rút ra từ bài mà không cần thêm giả định."
              ],
              [
                "Vocabulary in Context / Reference",
                "Thử thay từ bằng nghĩa của từng lựa chọn. Với *this*, *they* hoặc *such measures*, đọc cả câu trước và kiểm tra đối tượng hoặc ý được nhắc lại."
              ],
              [
                "True / False / Not Given",
                "Dùng True khi bài xác nhận, False khi có căn cứ bác bỏ và Not Given khi thiếu mẩu thông tin quyết định. Áp dụng ba nhãn này khi đề có đủ ba lựa chọn."
              ],
              [
                "Matching Headings",
                "Tóm chức năng của cả đoạn trước khi đọc danh sách tiêu đề. Một con số hoặc ví dụ xuất hiện trong đoạn chưa đủ để chọn heading."
              ],
              [
                "Gapped Text",
                "Đọc một câu trước và một câu sau ô trống. So đại từ, thì, từ nối và chủ đề ở cả hai mép. Làm các ô có dấu hiệu rõ trước, rồi rà lại cả đoạn sau khi ghép."
              ]
            ]
          },
          {
            "type": "subheading",
            "text": "Bẫy suy luận thường nằm ở một cụm từ"
          },
          {
            "type": "quote",
            "text": "The later bus helped some pupils stay for clubs, although the school did not record how many used it.",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "Bài xác nhận có một số học sinh ở lại sinh hoạt câu lạc bộ nhờ chuyến xe muộn. Chọn *helped some pupils*. Bỏ *helped most pupils* vì từ *most* đòi hỏi một tỷ lệ mà bài chưa cho. Nếu mệnh đề hỏi *At least twenty pupils used the later bus*, dữ kiện còn thiếu là số người đi xe."
          },
          {
            "type": "subheading",
            "text": "Ghép câu vào đoạn bằng hai dấu nối"
          },
          {
            "type": "quote",
            "text": "The market used to open at seven. [___] That change made it easier for office workers to shop on their way home.",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "Nếu có lựa chọn *In June, the traders switched to a late-afternoon opening time*, thử đặt nó vào ô. *Switched* tiếp nối giờ mở cửa cũ. *That change* ở câu sau trỏ được về giờ mới. Một lựa chọn nói chợ có thêm quầy cá cũng cùng chủ đề, nhưng thiếu mối nối giải thích vì sao người đi làm có thể ghé mua trên đường về."
          }
        ]
      },
      {
        "id": "bai-luyen-reading-hsg",
        "heading": "Bài luyện Reading HSG có 8 câu và lời giải",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Đoạn đọc sau do Englishphile biên soạn. Có thể đặt 12 phút cho lượt đầu, sau đó chữa bài ngoài giờ. Với mỗi câu chọn, gạch chân phần văn bản làm căn cứ."
          },
          {
            "type": "subheading",
            "text": "What a Bike Trial Can Tell Us",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "**A.** When Brookdale lent bicycles from three public buildings, the council wanted to find out whether short car journeys could be replaced. Anyone with a library card could borrow a bike for up to two hours. In the first six weeks, the council counted each loan, but the booking form did not ask how the borrower would otherwise have travelled.",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "**B.** Borrowing rose by 43 percent from the first fortnight to the last. An early report described the trial as a success, yet a follow-up survey complicated that conclusion. Of the 120 borrowers who replied, just 18 said a bike ride had replaced a car journey. Others reported that they would have walked, taken a bus or stayed at home. The survey reached only those who chose to reply, so the team treated it as a clue to what the booking figures had missed.",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "**C.** The three sites were also busy at different times. Bikes outside the library were often back before noon, while borrowers at the clinic regularly asked for one in mid-afternoon. The original schedule sent a van to collect all the bikes at one o’clock. The team began leaving several at the clinic until four and moving spare library bikes there when demand was high. This change reduced the number of people turned away at the clinic.",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "**D.** The council decided to keep the library and clinic sites open for another term. The new booking form would ask borrowers about the journey they would otherwise have made. A rise in bike loans and a fall in car journeys describe two different outcomes. That distinction will matter when the council compares the trial sites with a nearby area without a loan station. The team has yet to estimate how much fuel the scheme saved.",
            "lang": "en"
          },
          {
            "type": "subheading",
            "text": "Questions",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "Choose the best answer for questions 1–2 and 5–8. For 3–4, write **True**, **False** or **Not Given** based on the passage.",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "**1. Which heading best fits paragraph B?**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "A. Reasons for opening more loan stations\nB. A delay in publishing the survey results\nC. How the council encouraged people to reply\nD. What the rise in borrowing could not prove",
            "lang": "en",
            "preserveLines": true
          },
          {
            "type": "paragraph",
            "text": "**2. What did borrowers need during the first six weeks?**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "A. Proof that they normally travelled by car\nB. A booking for the following fortnight\nC. A library card\nD. A note from one of the three public buildings",
            "lang": "en",
            "preserveLines": true
          },
          {
            "type": "paragraph",
            "text": "**3. The council decided to close all three loan sites at the end of the trial.**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "**4. The van used in the trial cost less to run than the one used by the council the previous year.**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "**5. What can be inferred from paragraph B?**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "A. The increase in bike loans alone is insufficient to measure how many car journeys were avoided.\nB. Most Brookdale residents would have used a car if they had been unable to borrow a bike.\nC. More people switched from cars than switched from buses.\nD. The survey responses account for every loan in the first six weeks.",
            "lang": "en",
            "preserveLines": true
          },
          {
            "type": "paragraph",
            "text": "**6. What does “that distinction” in paragraph D refer to?**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "A. The difference between the library and the clinic\nB. The difference between two-hour and all-day bike loans\nC. The difference between more bike loans and fewer car journeys\nD. The difference between the original booking form and the new one",
            "lang": "en",
            "preserveLines": true
          },
          {
            "type": "paragraph",
            "text": "**7. The word “replaced” in paragraph A is closest in meaning to**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "A. counted twice.\nB. made by another means instead.\nC. postponed until later.\nD. made easier to arrange by car.",
            "lang": "en",
            "preserveLines": true
          },
          {
            "type": "paragraph",
            "text": "**8. What is the main purpose of the passage?**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "A. To argue that every public building should lend bicycles\nB. To explain how to borrow bicycles from Brookdale’s libraries\nC. To calculate the fuel saved by a local bike scheme\nD. To show what a bike trial revealed and why more evidence was needed",
            "lang": "en",
            "preserveLines": true
          },
          {
            "type": "disclosure",
            "text": "Đáp án và lời giải",
            "aliases": [
              "dap-an-va-loi-giai"
            ],
            "blocks": [
              {
                "type": "table",
                "headers": [
                  "Câu",
                  "Đáp án",
                  "Dẫn chứng và cách loại bẫy"
                ],
                "rows": [
                  [
                    "1",
                    "D",
                    "Đoạn B nêu mức tăng 43%, rồi dùng khảo sát để chỉ ra điều số lượt mượn chưa cho biết. Việc người mượn tự chọn trả lời là một hạn chế của khảo sát, nên C lệch ý chính."
                  ],
                  [
                    "2",
                    "C",
                    "Đoạn A ghi *Anyone with a library card could borrow a bike*. Mục tiêu giảm chuyến đi bằng ô tô là của hội đồng, nên A nhầm mục tiêu với điều kiện mượn."
                  ],
                  [
                    "3",
                    "False",
                    "Đoạn D cho biết điểm thư viện và phòng khám sẽ mở thêm một kỳ. Hai điểm vẫn mở đã đủ để bác bỏ *all three*."
                  ],
                  [
                    "4",
                    "Not Given",
                    "Đoạn C nói lịch xe tải thu xe đạp. Bài không đưa chi phí vận hành hoặc dữ liệu của chiếc xe năm trước."
                  ],
                  [
                    "5",
                    "A",
                    "Trong nhóm trả lời khảo sát, nhiều chuyến xe đạp thay cho cách đi khác hoặc cho việc ở nhà. Bài cũng không cho số riêng của nhóm từng định đi xe buýt, nên chưa thể kết luận như C."
                  ],
                  [
                    "6",
                    "C",
                    "Câu ngay trước *that distinction* nêu hai kết quả khác nhau: số lượt mượn tăng và số chuyến ô tô giảm."
                  ],
                  [
                    "7",
                    "B",
                    "Hội đồng muốn biết người dân có thể thực hiện chuyến đi ngắn bằng phương tiện khác thay vì ô tô hay không."
                  ],
                  [
                    "8",
                    "D",
                    "Các đoạn đi từ mục tiêu, phát hiện ban đầu và cách vận hành tới dữ liệu còn thiếu. Con số nhiên liệu vẫn chưa được ước tính, nên C quá hẹp và sai với đoạn cuối."
                  ]
                ]
              }
            ]
          }
        ]
      },
      {
        "id": "chia-thoi-gian-va-chua-bai",
        "heading": "Chia thời gian và chữa bài",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Với một đoạn và tám câu như bài trên, thử dành khoảng 2 phút đọc lướt, 8 phút làm và 2 phút kiểm tra. Khi luyện nguyên đề, điều chỉnh theo số điểm, độ dài và dạng bài. Nếu một câu đã đọc lại hai lần mà vẫn chưa tìm ra dẫn chứng, đánh dấu rồi chuyển tiếp. Lúc quay lại, tìm đúng mẩu thông tin còn thiếu thay vì đọc lại từ đầu."
          },
          {
            "type": "paragraph",
            "text": "Sau khi chấm, ghi hai dòng cho mỗi câu sai. Dòng đầu chép cụm từ đáng lẽ em phải chú ý. Dòng sau gọi tên lỗi, chẳng hạn “nhầm điều kiện với mục tiêu” ở câu 2 hoặc “tự suy ra chi phí” ở câu 4. Làm lại câu sai vào buổi sau, che lời giải và tự nói vì sao phương án gần đúng bị loại."
          }
        ]
      },
      {
        "id": "luyen-tiep",
        "heading": "Luyện tiếp trên Englishphile",
        "blocks": [
          {
            "type": "list",
            "ordered": false,
            "items": [
              "Chọn bài theo cấp trong [Gym Reading](/gym/reading) và thử áp dụng cách ghi dẫn chứng sau mỗi lượt.",
              "Làm thêm sáu câu trong bài [cách làm câu hỏi suy luận trong Reading](/wiki/cach-lam-cau-hoi-suy-luan-reading).",
              "Với câu hỏi yêu cầu điền từ vào đoạn, xem thêm [cách làm Open Cloze và Guided Cloze](/wiki/cach-lam-cloze-test-open-cloze-guided-cloze).",
              "Khi đã quen làm từng đoạn, thử phân bổ thời gian trong [một đề thi HSG hoặc Chuyên Anh](/contests)."
            ]
          }
        ]
      }
    ]
  },
  {
    ...wordFormationGuide,
    publishedAt: process.env.WORD_FORMATION_PUBLISHED_AT,
    updatedAt: studyGuidesDate,
    sections: [
      ...wordFormationGuide.sections,
      {
        "id": "intro",
        "heading": "Các kiểu đề Word Formation",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Ở **Word Formation**, em điền dạng đúng của từ gốc cho sẵn. Để chọn đúng đáp án, hãy xác định từ loại mà chỗ trống cần, kiểm tra nghĩa theo cả câu rồi mới chọn tiền tố, hậu tố và chính tả. Ví dụ, `RELY` có thể thành `reliable` hoặc `unreliable`. Cả hai đều là tính từ, nên chỉ nhìn vào vị trí chỗ trống sẽ chưa đủ."
          },
          {
            "type": "paragraph",
            "text": "Trong đề luyện Chuyên Anh và HSG, em có thể gặp câu riêng lẻ, đoạn văn có từ gốc cạnh từng chỗ trống, hoặc đoạn có hộp từ gốc dùng chung. Cambridge B2 First cũng có một phần Word Formation dạng đoạn văn. Hãy đọc chỉ dẫn của từng đề để biết số từ được điền, cách dùng từ trong hộp và liệu mỗi từ có được dùng lại hay không."
          }
        ]
      },
      {
        "id": "khoanh-cau-truc",
        "heading": "1. Khoanh cấu trúc quanh chỗ trống",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Lấy cả cụm làm đơn vị, thường từ hai đến bốn từ ở mỗi bên. Hỏi “Chỗ trống đang làm nhiệm vụ gì trong câu?” trước khi nghĩ đến các hậu tố."
          },
          {
            "type": "table",
            "headers": [
              "Tín hiệu",
              "Cách kiểm tra",
              "Ví dụ"
            ],
            "rows": [
              [
                "Sau `a/an`, trước `of` hoặc sau từ sở hữu",
                "Tìm danh từ trung tâm. Nhìn tiếp xem cần số ít, số nhiều hay danh từ không đếm được.",
                "`a reduction in waste`, `their involvement in the project`"
              ],
              [
                "Trước danh từ, hoặc sau `seem`, `remain`, `become`",
                "Thử một tính từ mô tả danh từ hoặc chủ ngữ.",
                "`an accessible entrance`, `the findings remain inconclusive`"
              ],
              [
                "Bổ nghĩa cho động từ, tính từ hoặc trạng từ khác",
                "Thử trạng từ. Xác định nó mô tả cách làm hay mức độ.",
                "`responded cautiously`, `highly selective`"
              ],
              [
                "Sau động từ khuyết thiếu, hoặc sau `to` chỉ mục đích",
                "Tìm động từ nguyên mẫu. Kiểm tra xem `to` có phải giới từ trong một cụm cố định hay không.",
                "`could simplify the form`, `to widen the entrance`, `committed to improving access`"
              ]
            ]
          },
          {
            "type": "paragraph",
            "text": "Đừng áp dụng máy móc theo một từ đứng cạnh ô. `A ___` có thể cần tính từ nếu danh từ đã đứng sau ô, như `a reliable source`. `Be` còn đi với phân từ bị động (`was misinterpreted`) hoặc một cụm danh từ (`is a concern`)."
          }
        ]
      },
      {
        "id": "chon-nghia",
        "heading": "2. Chọn nghĩa trước khi chốt đuôi",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Đọc tiếp qua `but`, `although`, `because` hoặc sang câu sau. Đề hay đặt bằng chứng quyết định ở đó."
          },
          {
            "type": "table",
            "headers": [
              "Cần diễn đạt",
              "Thành tố thường gặp",
              "Ví dụ"
            ],
            "rows": [
              [
                "Phủ định hoặc thiếu tính chất",
                "`un-`, `in-`, `im-`, `il-`, `ir-`, `dis-`",
                "`unreliable`, `incomplete`, `impossible`, `illegal`, `irregular`, `dishonest`"
              ],
              [
                "Làm sai hoặc hiểu sai",
                "`mis-`",
                "`misread`, `misinterpret`, `misleading`"
              ],
              [
                "Làm lại, làm quá mức hoặc chưa đủ",
                "`re-`, `over-`, `under-`",
                "`rebuild`, `overestimate`, `underfunded`"
              ],
              [
                "Chuyển thành danh từ hoặc tính từ",
                "`-tion`, `-ment`, `-ness`, `-ity`, `-able`, `-ive`",
                "`reduction`, `improvement`, `awareness`, `reliability`, `adaptable`, `selective`"
              ]
            ]
          },
          {
            "type": "paragraph",
            englishExamples: true,
            "text": "**Ví dụ 1.** *The figures look precise, but a fault in the sensor makes them ________. (RELY)*"
          },
          {
            "type": "paragraph",
            "text": "Sau `makes them` cần một tính từ mô tả `figures`. Lỗi cảm biến làm số liệu thiếu đáng tin, nên điền **unreliable**. `Reliable` đúng từ loại nhưng ngược ý của cả câu."
          },
          {
            "type": "paragraph",
            englishExamples: true,
            "text": "**Ví dụ 2.** *The chart was ________ because it omitted the months with the lowest sales. (LEAD)*"
          },
          {
            "type": "paragraph",
            "text": "Biểu đồ tạo ấn tượng sai do bỏ mất số liệu, nên điền **misleading**. `Led` và `leading` thuộc cùng họ từ nhưng diễn đạt ý khác. Hậu tố `-ing` có thể tạo tính từ. Dùng ngữ cảnh để phân biệt với `-ed`."
          },
          {
            "type": "paragraph",
            englishExamples: true,
            "text": "**Ví dụ 3.** *Staff had already been assigned to branches for the term. When two branches closed, the network had to arrange a temporary ________ of staff among the remaining sites. (DISTRIBUTE)*"
          },
          {
            "type": "paragraph",
            "text": "`A temporary ... of staff` cần một danh từ số ít. Nhân viên đã được bố trí từ trước, nay phải phân bổ lại, nên dùng **redistribution**. Nghĩa “lại” đến từ `re-`, còn vị trí cần danh từ dẫn đến `-tion` trong họ từ `distribute → distribution → redistribution`."
          }
        ]
      },
      {
        "id": "kiem-tra-ho-tu",
        "heading": "3. Kiểm tra họ từ, chính tả và số nhiều",
        "blocks": [
          {
            "type": "table",
            "headers": [
              "Từ gốc",
              "Dạng hay gặp",
              "Điều cần nhớ"
            ],
            "rows": [
              [
                "`rely`",
                "`reliable`, `reliability`, `unreliable`",
                "Nhớ viết `reli-` trong các dạng này."
              ],
              [
                "`decide`",
                "`decision`, `decisive`, `indecisive`",
                "`decision` có `-sion`. `Decisive` có thể chỉ tính dứt khoát hoặc yếu tố mang tính quyết định."
              ],
              [
                "`permit`",
                "`permission`, `permissible`",
                "Danh từ `permission` thường không đếm được khi mang nghĩa sự cho phép."
              ],
              [
                "`receive`",
                "`reception`, `recipient`, `receivable`",
                "Chọn danh từ theo nghĩa. `Recipient` là người nhận. `Reception` có thể chỉ sự đón tiếp hoặc khả năng bắt tín hiệu."
              ],
              [
                "`economy`",
                "`economic`, `economical`, `economics`",
                "`Economic policy` liên quan đến nền kinh tế. `An economical car` ít tốn nhiên liệu hoặc chi phí. `Economics` là môn kinh tế học."
              ],
              [
                "`succeed`",
                "`success`, `successful`, `successfully`",
                "`Successful` có một chữ `l` ở đuôi `-ful`, còn `successfully` có hai chữ `l` ở phần `-fully`."
              ]
            ]
          },
          {
            "type": "paragraph",
            englishExamples: true,
            "text": "Khi gặp `a series of`, `several` hoặc `one of the`, kiểm tra danh từ theo cả cụm. *One of the main disadvantages* cần số nhiều dù câu có `one`. Xem thêm từ đi cùng, ví dụ *awareness of*, *access to*, và *responsibility for*."
          }
        ]
      },
      {
        "id": "ba-dang-de",
        "heading": "4. Đổi cách làm theo ba dạng đề",
        "blocks": [
          {
            "type": "list",
            "ordered": true,
            "items": [
              "**Câu lẻ.** Gạch cụm quanh ô, rồi đọc hết câu để tìm tín hiệu đổi nghĩa. Làm trước các câu đã chắc từ loại và họ từ.",
              "**Đoạn văn có từ gốc cạnh từng ô.** Đọc lướt cả đoạn để biết chủ đề, đối tượng được nhắc và hướng lập luận. Sau khi điền, đọc lại hai câu liền nhau để kiểm tra đại từ, ý đối lập và số nhiều.",
              "**Đoạn văn có hộp từ.** Ghi từ loại dự kiến bên cạnh từng ô trước. Ghép các ô có từ đi cùng rõ nhất, rồi dùng những lựa chọn còn lại để kiểm tra ô khó. Đánh dấu từ đã dùng nếu chỉ dẫn nói mỗi từ dùng một lần. Nếu có từ dư, giải thích được tại sao nó không hợp với ô em chọn."
            ]
          },
          {
            "type": "paragraph",
            "text": "Trước khi nộp, rà theo thứ tự **từ loại → nghĩa → chính tả → số nhiều và giới hạn số từ**. Khi chữa bài, ghi cả lý do em sai. Ví dụ `inconclusive` ghi “sau `remain` cần tính từ, kết quả chưa đủ căn cứ để kết luận”. Lần sau gặp họ `CONCLUDE`, em sẽ biết lúc nào dùng `conclusion`, `conclusive` hay `inconclusive`."
          }
        ]
      },
      {
        "id": "bai-tap",
        "heading": "5. Bài tập Word Formation có đáp án",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Điền **một từ** vào mỗi chỗ trống. Các câu và đoạn dưới đây do Englishphile biên soạn."
          },
          {
            "type": "subheading",
            "text": "A. Câu lẻ"
          },
          {
            "type": "list",
            "ordered": true,
            "items": [
              "Replacing the old lighting led to a ________ reduction in the library's electricity bill. **(CONSIDER)**",
              "The two official totals for the same week are internally ________: one lists 48 applications and the other 61. **(CONSIST)**",
              "The notice promised a discount. Readers who thought it meant free transport had ________ the offer, so the organisers issued a correction. **(INTERPRET)**",
              "The samples were contaminated, so the findings remain ________ and the team cannot yet choose between the two explanations. **(CONCLUDE)**",
              "Before approving a design, the engineers compared the long-term ________ of three materials under repeated exposure to salt water. **(DURABLE)**",
              "Calling the witness a liar before hearing the evidence was deeply ________ and violated the board's code of conduct. **(PROFESSION)**"
            ],
            "lang": "en"
          },
          {
            "type": "subheading",
            "text": "B. Đoạn văn có từ gốc cạnh từng ô"
          },
          {
            "type": "paragraph",
            "text": "*A Community Repair Café*",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "When a neighbourhood repair café opened, its organisers lacked basic (7) ________ **(EQUIP)**, especially screwdrivers and pliers. The first venue was so (8) ________ **(NOISE)** that visitors struggled to hear safety instructions. After a month, the volunteers made the (9) ________ **(DECIDE)** to move to a quieter hall. They also began publishing a monthly breakdown of costs to improve financial (10) ________ **(TRANSPARENT)**. With a cheaper venue and more predictable donations, the project became financially (11) ________ **(SUSTAIN)** without charging visitors for repairs.",
            "lang": "en"
          },
          {
            "type": "subheading",
            "text": "C. Đoạn văn có hộp từ gốc"
          },
          {
            "type": "paragraph",
            "text": "Dùng mỗi từ gốc tối đa một lần. Có một từ dư."
          },
          {
            "type": "paragraph",
            "text": "**AVAILABLE · CONNECT · INVOLVE · DISTRIBUTE · LIMIT**",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "*Sharing Library Resources*",
            "lang": "en"
          },
          {
            "type": "paragraph",
            "text": "When the council received its first shipment of donated books, it arranged the initial (12) ________ of the books across two new reading centres. To assess the (13) ________ of suitable reading materials, staff checked how many titles people could actually borrow each week. The (14) ________ of local teachers helped the council choose titles that pupils would read. The new online catalogue requires an internet (15) ________, but printed lists are also available at each site.",
            "lang": "en"
          },
          {
            "type": "disclosure",
            "text": "Xem đáp án và giải thích",
            "blocks": [
              {
                "type": "table",
                "headers": [
                  "Câu",
                  "Đáp án",
                  "Vì sao"
                ],
                "rows": [
                  [
                    "1",
                    "**considerable**",
                    "Tính từ trước `reduction`. `Considerable` nghĩa là đáng kể."
                  ],
                  [
                    "2",
                    "**inconsistent**",
                    "Tính từ sau `are`. Hai con số cho cùng một tuần mâu thuẫn."
                  ],
                  [
                    "3",
                    "**misinterpreted**",
                    "`Had` đi với phân từ trong quá khứ hoàn thành. Thêm `mis-` vì người đọc hiểu sai lời đề nghị."
                  ],
                  [
                    "4",
                    "**inconclusive**",
                    "Sau `remain` cần tính từ. Chưa thể chọn một cách giải thích."
                  ],
                  [
                    "5",
                    "**durability**",
                    "Sau `the long-term` và trước `of` cần danh từ. `Durability` chỉ độ bền."
                  ],
                  [
                    "6",
                    "**unprofessional**",
                    "`Deeply` bổ nghĩa cho tính từ. Hành vi vi phạm chuẩn mực nghề nghiệp."
                  ],
                  [
                    "7",
                    "**equipment**",
                    "Danh từ chỉ dụng cụ sau `basic`. `Equipment` không đếm được."
                  ],
                  [
                    "8",
                    "**noisy**",
                    "Tính từ trong cấu trúc `so ... that`. Viết `noisy` từ `noise`."
                  ],
                  [
                    "9",
                    "**decision**",
                    "Cụm `make the decision to do something`."
                  ],
                  [
                    "10",
                    "**transparency**",
                    "`Financial` bổ nghĩa cho danh từ. Việc công bố chi phí giúp minh bạch."
                  ],
                  [
                    "11",
                    "**sustainable**",
                    "Tính từ sau `became`. Thu và chi có thể duy trì ổn định."
                  ],
                  [
                    "12",
                    "**distribution**",
                    "Danh từ sau `the initial`, chỉ lần phân bổ đầu tiên."
                  ],
                  [
                    "13",
                    "**availability**",
                    "Cụm `the availability of ...` nói đến mức độ có sẵn để mượn."
                  ],
                  [
                    "14",
                    "**involvement**",
                    "`The involvement of local teachers` chỉ sự tham gia của giáo viên."
                  ],
                  [
                    "15",
                    "**connection**",
                    "Cụm danh từ `an internet connection`. Từ dư là `LIMIT`."
                  ]
                ]
              }
            ],
            "aliases": [
              "dap-an"
            ]
          }
        ]
      },
      {
        "id": "luyen-tiep",
        "heading": "Luyện tiếp trên Englishphile",
        "blocks": [
          ...wordFormationFurtherPractice,
          {
            "type": "paragraph",
            "text": "Mở [Gym Từ vựng và Ngữ pháp](/gym/use-of-english), chọn **THCS** hoặc **THPT**, rồi lọc **Word Formation** ([THCS](/gym/use-of-english?level=THCS&format=wordForm) · [THPT](/gym/use-of-english?level=THPT&format=wordForm)). Nếu muốn phân biệt dạng cho từ gốc với dạng tự tìm từ điền, đọc [Cách làm Open Cloze và Guided Cloze](/wiki/cach-lam-cloze-test-open-cloze-guided-cloze)."
          },
          {
            "type": "paragraph",
            "text": "*Tham khảo cách mô tả dạng bài* [Cambridge English · B2 First, Reading and Use of English Part 3](https://www.cambridgeenglish.org/exams-and-tests/qualifications/first/format/)."
          }
        ]
      }
    ]
  },
  {
    slug: "cach-lam-cloze-test-open-cloze-guided-cloze",
    updatedAt: process.env.CLOZE_WIKI_UPDATED_AT,
    category: "use-of-english",
    level: "Chuyên / HSG",
    title: "Cách làm Cloze Test thi HSG và chuyên Anh: Open Cloze, Guided Cloze",
    seoTitle: "Cách làm Open Cloze và Guided Cloze thi HSG, chuyên Anh",
    description: "Phân biệt Open Cloze và Guided Cloze, học cách tìm manh mối quanh chỗ trống, loại đáp án nhiễu và luyện hai đoạn có lời giải.",
    readingTime: "6 phút",
    sections: [
      {
        id: "intro",
        blocks: [
          {
            type: "paragraph",
            text: "Ở Open Cloze, em tự điền từ theo giới hạn của đề. Đoán chức năng của từ còn thiếu trước khi điền. Guided Cloze cho sẵn lựa chọn. So từng đáp án với cụm từ, cấu trúc và nghĩa của đoạn. Cả hai dạng đều cần đọc qua cả đoạn để nắm chủ đề và mối quan hệ giữa các ý."
          }
        ],
        aliases: [
          "section-2"
        ]
      },
      {
        heading: "Open Cloze và Guided Cloze khác nhau thế nào?",
        id: "open-cloze-va-guided-cloze-khac-nhau-the-nao",
        blocks: [
          {
            type: "table",
            headers: [
              "",
              "Guided Cloze",
              "Open Cloze"
            ],
            rows: [
              [
                "Đề cho gì?",
                "Một số lựa chọn cho mỗi ô, thường là A–D.",
                "Một ô trống, không có lựa chọn."
              ],
              [
                "Thường kiểm tra gì?",
                "Cụm từ cố định, cụm động từ, sắc thái nghĩa, từ nối.",
                "Mạo từ, giới từ, đại từ, trợ động từ, từ nối hoặc một phần của cụm cố định."
              ],
              [
                "Quyết định đầu tiên",
                "Từ này phải đi với cụm nào và mang nghĩa gì trong câu?",
                "Ô trống đang thiếu thành phần ngữ pháp nào?"
              ],
              [
                "Trước khi chốt",
                "Thử cả cụm và giải thích vì sao phương án gần nhất sai.",
                "Đọc lại giới hạn từ và xem có phương án tự nhiên khác không."
              ]
            ]
          },
          {
            type: "paragraph",
            text: "Tên dạng và giới hạn từ có thể khác theo đề. Hai bài luyện dưới đây dùng A–D cho Guided Cloze và một từ cho mỗi ô Open Cloze."
          }
        ],
        aliases: [
          "section-3"
        ]
      },
      {
        heading: "Quy trình bốn bước khi gặp một chỗ trống",
        id: "quy-trinh-bon-buoc-khi-gap-mot-cho-trong",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "**Đọc lướt cả đoạn.** Tìm đối tượng chính và hướng triển khai. Ví dụ, câu đầu đưa ra một nhận định rồi câu sau giới thiệu ngoại lệ.",
              "**Xác định vai trò của chỗ trống.** Nhìn từ trước và sau. Sau *interested* và trước một danh từ, thường cần giới từ. Đầu một mệnh đề chỉ thời điểm có thể cần liên từ.",
              "**Thử đáp án trong cả cụm.** Với Guided Cloze, loại lựa chọn sai kết hợp từ trước khi so sắc thái. Với Open Cloze, tự điền rồi đọc trọn câu. Nếu ô nằm ở điểm chuyển ý, đọc thêm câu liền trước và liền sau.",
              "**Đọc lại cả đoạn.** Kiểm tra chủ ngữ và động từ, sở chỉ của đại từ, nghĩa của từ nối và giới hạn từ. Nếu chưa quyết được ở lượt đầu, đánh dấu để quay lại sau khi hiểu rõ hơn phần còn lại."
            ]
          }
        ],
        aliases: [
          "section-4",
          "section-5",
          "section-6",
          "section-7",
          "section-8",
          "section-20"
        ]
      },
      {
        heading: "Cách làm Guided Cloze",
        id: "cach-lam-guided-cloze",
        blocks: [
          {
            type: "paragraph",
            text: "Trong câu *The organisers _____ the deadline by two days*, cụm *by two days* cho biết người tổ chức kéo dài thời hạn. *Extended* hợp cả cụm và nghĩa. *Expanded* có thể nói về việc mở rộng quy mô, còn *enlarged* thường nói về việc làm vật gì lớn hơn."
          },
          {
            type: "paragraph",
            text: "Với cụm động từ, đọc cả phần sau động từ. Trong *The outdoor event was called _____ when strong winds were forecast*, *off* tạo thành *call off*, nghĩa là hủy. *Called for* có thể mang nghĩa kêu gọi hoặc cần đến, không diễn tả việc sự kiện bị hủy."
          },
          {
            type: "paragraph",
            text: "Với các lựa chọn cùng nghĩa gần nhau, gạch dưới từ quyết định sự khác biệt. Đáp án có thể phụ thuộc vào mức độ chắc chắn, đối tượng của động từ hoặc văn phong của cả đoạn."
          }
        ],
        aliases: [
          "section-9",
          "section-10",
          "section-11",
          "section-12"
        ]
      },
      {
        heading: "Cách làm Open Cloze",
        id: "cach-lam-open-cloze",
        blocks: [
          {
            type: "table",
            headers: [
              "Dấu hiệu",
              "Ví dụ",
              "Cách suy luận"
            ],
            rows: [
              [
                "Có tính từ và danh từ sau ô trống",
                "*responsible _____ equipment*",
                "*for* đi với *responsible*."
              ],
              [
                "Có dấu phẩy và danh từ chỉ vật",
                "*The printer, _____ was repaired on Monday, works again.*",
                "*which* mở mệnh đề quan hệ không xác định."
              ],
              [
                "Cụm đã xác định",
                "*at _____ end of the session*",
                "*the* hoàn chỉnh *at the end of…*."
              ],
              [
                "Mệnh đề phía trước cần cấu trúc song song",
                "*They not only cleaned the room _____ also labelled the boxes.*",
                "*but* hoàn chỉnh cặp *not only … but also*."
              ]
            ]
          },
          {
            type: "paragraph",
            text: "Nếu ô trống cần từ nối, gọi tên quan hệ trước khi điền, chẳng hạn nguyên nhân, nhượng bộ, kết quả hay điều kiện. Sau đó nhìn cấu trúc. *Although* dẫn một mệnh đề. *Despite* thường theo sau bởi cụm danh từ hoặc V-ing. Chúng cùng diễn tả nhượng bộ nhưng yêu cầu phần theo sau khác nhau."
          }
        ],
        aliases: [
          "section-13",
          "section-14",
          "section-15",
          "section-16",
          "section-17"
        ]
      },
      {
        heading: "Hai bài luyện Cloze có lời giải",
        id: "hai-bai-luyen-cloze-co-loi-giai",
        blocks: [
          {
            type: "subheading",
            text: "Bài A — Guided Cloze"
          },
          {
            type: "paragraph",
            text: "Choose the best option for each gap.",
            lang: "en"
          },
          {
            type: "paragraph",
            text: "When our school began lending board games at lunchtime, the library agreed to **(1) _____** responsibility for keeping a record of the pieces. The volunteers soon had to **(2) _____** a recurring problem: counters from different games were ending up in the same box. Their first idea was to charge a deposit, but a teacher **(3) _____** out that it might discourage younger pupils from borrowing. In the end, colour-coded trays made it easier to **(4) _____** track of small items without creating extra paperwork.",
            lang: "en"
          },
          {
            type: "table",
            headers: [
              "Câu",
              "A",
              "B",
              "C",
              "D"
            ],
            rows: [
              [
                "1",
                "do",
                "make",
                "take",
                "get"
              ],
              [
                "2",
                "stand for",
                "deal with",
                "wait on",
                "turn into"
              ],
              [
                "3",
                "set",
                "brought",
                "carried",
                "pointed"
              ],
              [
                "4",
                "keep",
                "hold",
                "carry",
                "leave"
              ]
            ]
          },
          {
            type: "subheading",
            text: "Bài B — Open Cloze"
          },
          {
            type: "paragraph",
            text: "Write **one word** in each gap.",
            lang: "en"
          },
          {
            type: "paragraph",
            text: "The school garden is open only during lessons. This means some pupils rarely see the plants that they are responsible **(1) _____** watering. The teachers decided to set up a rota, **(2) _____** would give every class a weekly slot. At **(3) _____** end of each session, one pupil records any changes. This not only helps the next group plan its work **(4) _____** also gives the teachers a record of how the garden develops.",
            lang: "en"
          },
          {
            type: "disclosure",
            text: "Đáp án và giải thích",
            blocks: [
              {
                type: "table",
                headers: [
                  "Câu",
                  "Guided Cloze",
                  "Open Cloze"
                ],
                rows: [
                  [
                    "1",
                    "**C — take.** *Take responsibility for* nghĩa là nhận trách nhiệm.",
                    "**for.** Cấu trúc *be responsible for + V-ing*."
                  ],
                  [
                    "2",
                    "**B — deal with.** Tình nguyện viên cần xử lý vấn đề đang tái diễn.",
                    "**which.** Sau dấu phẩy, đại từ quan hệ bổ sung thông tin về *a rota*."
                  ],
                  [
                    "3",
                    "**D — pointed.** *Point out that* dùng để chỉ ra một điều.",
                    "**the.** Cụm chỉ thời điểm *at the end of*."
                  ],
                  [
                    "4",
                    "**A — keep.** *Keep track of* là theo dõi để biết đồ ở đâu hoặc tình trạng ra sao.",
                    "**but.** *Not only … but also* nối hai động từ có cùng chủ ngữ."
                  ]
                ]
              }
            ],
            aliases: [
              "section-22"
            ]
          }
        ],
        aliases: [
          "section-21"
        ]
      },
      {
        heading: "Cách chữa bài để lần sau ít mắc lỗi",
        id: "cach-chua-bai-de-lan-sau-it-mac-loi",
        blocks: [
          {
            type: "paragraph",
            text: "Ghi mỗi câu sai bằng một nhãn cụ thể, ví dụ *đọc thiếu mạch văn*, *sai cụm động từ*, *chọn liên từ sai cấu trúc*. Bên cạnh đáp án đúng, ghi manh mối mà em đã bỏ qua. Với câu Guided Cloze, giải thích vì sao phương án em chọn trượt về nghĩa hoặc cụm từ. Với Open Cloze, viết lại cả câu để nhớ vị trí của đáp án."
          },
          {
            type: "paragraph",
            text: "Trong tuần, làm xen kẽ hai dạng rồi quay lại câu sai sau vài ngày. Khi kiểm tra tiến bộ, đếm số lỗi em đã sửa được theo từng nhóm. Hai bài ở trên là đoạn luyện ngắn để tập cách suy luận trước khi chuyển sang đoạn dài của đề HSG hoặc chuyên Anh."
          },
          {
            type: "list",
            ordered: false,
            items: [
              "[Luyện Use of English trong Gym](/gym/use-of-english)",
              "[cách tìm dẫn chứng khi làm Reading HSG](/wiki/cach-lam-reading-thi-hsg-tieng-anh)",
              "[Xem cách viết Letter thi HSG tiếng Anh THCS](/wiki/cach-viet-letter-hsg-thcs)"
            ]
          },
          {
            type: "paragraph",
            text: "**Nguồn tham chiếu về dạng bài:** [Cấu trúc đề B2 First của Cambridge English](https://www.cambridgeenglish.org/exams-and-tests/qualifications/first/format/). Hai bài luyện và lời giải trên trang do Englishphile biên soạn."
          }
        ],
        aliases: [
          "section-18",
          "section-19",
          "section-23",
          "section-24"
        ]
      }
    ]
  },
  {
    slug: "cach-viet-letter-hsg-thcs",
    updatedAt: process.env.LETTER_WIKI_UPDATED_AT,
    category: "writing",
    level: "HSG THCS",
    title: "Cách viết Letter thi HSG tiếng Anh THCS: dàn ý và bài mẫu",
    seoTitle: "Cách viết Letter thi HSG tiếng Anh THCS",
    description: "Ôn Letter tiếng Anh HSG THCS theo từng bước. Xem cách chọn giọng thư, triển khai gạch đầu dòng, bài mẫu có phân tích và hai đề tự luyện.",
    readingTime: "7 phút",
    sections: [
      {
        id: "intro",
        blocks: [
          {
            type: "paragraph",
            text: "Khi đề thi yêu cầu viết thư tiếng Anh, hãy xác định ba điều trước khi viết: **người nhận, mục đích và những ý phải trả lời**. Một lá thư gửi hiệu trưởng cần đi thẳng vào lời đề nghị và giải thích lý do. Một lá thư gửi bạn cần tạo cảm giác đang nối tiếp một cuộc trò chuyện. Với cả hai, mỗi gạch đầu dòng trong đề nên có ít nhất một thông tin cụ thể để người đọc hiểu và phản hồi được."
          }
        ]
      },
      {
        heading: "Đọc đề trước khi lập dàn ý",
        id: "doc-de-letter-trong-mot-phut",
        blocks: [
          {
            type: "paragraph",
            text: "Gạch chân người nhận, khoanh động từ chỉ yêu cầu như *describe*, *explain*, *suggest* và *ask*. Đánh số từng ý phải viết. Nếu đề đã cho tên người gửi hoặc câu mở đầu, dùng đúng phần đó. Kiểm tra cả quy định về tên thật và địa chỉ. Ghi giới hạn từ bên cạnh dàn ý. Đề HSG lớp 9 Nghệ An bảng A năm 2024–2025 từng yêu cầu viết 80–100 từ cho hiệu trưởng. Khi đi thi, lấy yêu cầu trên đề đang làm làm chuẩn."
          },
          {
            type: "table",
            headers: [
              "Đề yêu cầu",
              "Người đọc cần thấy",
              "Một cách triển khai"
            ],
            rows: [
              [
                "Describe a problem",
                "Vấn đề cụ thể và lúc nó xảy ra",
                "Thư viện đóng trước khi giờ sinh hoạt câu lạc bộ kết thúc."
              ],
              [
                "Explain why it matters",
                "Ảnh hưởng đến ai và ảnh hưởng thế nào",
                "Học sinh chờ xe mất chỗ học yên tĩnh."
              ],
              [
                "Suggest a solution",
                "Hành động khả thi, có chi tiết",
                "Thử mở thêm 30 phút vào hai buổi cố định."
              ],
              [
                "Ask for information",
                "Một câu hỏi mà người nhận có thể trả lời",
                "Hỏi thành viên mới nên mang gì vào buổi đầu."
              ]
            ]
          }
        ]
      },
      {
        heading: "Chọn cách xưng hô và giọng thư",
        id: "chon-cach-xung-ho-va-giong-thu",
        blocks: [
          {
            type: "table",
            headers: [
              "Người nhận",
              "Mở thư",
              "Câu hữu ích",
              "Kết thư"
            ],
            rows: [
              [
                "Bạn quen",
                "*Dear Sam,* / *Hi Sam,*",
                "*How about coming along on Friday?*",
                "*Best wishes,* / *Write soon,*"
              ],
              [
                "Giáo viên hoặc người phụ trách có tên",
                "*Dear Ms Brown,*",
                "*I am writing to ask whether we could…*",
                "*Kind regards,* / *Yours sincerely,*"
              ],
              [
                "Người phụ trách chưa biết tên",
                "*Dear Sir or Madam,*",
                "*I would be grateful if you could let me know…*",
                "*Yours faithfully,* theo quy ước Anh-Anh khi dùng lời chào này."
              ]
            ]
          },
          {
            type: "paragraph",
            text: "Với thư thân mật, *I’m*, *we’ve* và một câu hỏi trực tiếp thường tự nhiên. Với thư trang trọng, *Could you let me know when the club meets?* lịch sự và dễ trả lời. Trong câu hỏi gián tiếp, viết *when the club meets* theo trật tự câu trần thuật."
          }
        ]
      },
      {
        heading: "Lập dàn ý cho thư ngắn",
        id: "lap-dan-y-cho-thu-ngan",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "**Mở thư:** Nêu lý do viết trong một câu. Với thư trả lời bạn, có thể phản hồi một chi tiết bạn vừa kể trước khi chuyển sang việc chính.",
              "**Thân thư:** Gom các ý có quan hệ gần nhau. Nêu tình huống rồi giải thích ảnh hưởng. Nếu đề yêu cầu đề xuất, cho biết ai làm gì, khi nào hoặc trong điều kiện nào.",
              "**Cuối thư:** Gợi bước tiếp theo. Hỏi người nhận có thể phản hồi trước khi nào, hoặc cho biết em có thể giúp gì.",
              "**Soát bài:** Đối chiếu từng gạch đầu dòng, độ dài, tên nếu đề quy định và cách kết thư. Đọc lại phần câu hỏi gián tiếp, giới từ và chia động từ."
            ]
          }
        ]
      },
      {
        heading: "Đề luyện và bài mẫu Letter HSG lớp 9",
        id: "de-luyen-va-bai-mau-letter-hsg-lop-9",
        blocks: [
          {
            type: "subheading",
            text: "Đề luyện do Englishphile biên soạn"
          },
          {
            type: "paragraph",
            text: "Your school library closes at 4 p.m. Several students have to wait at school for a late bus. Write an **80–100-word letter** to your headteacher, Ms Brown. In your letter:",
            lang: "en"
          },
          {
            type: "list",
            ordered: false,
            items: [
              "describe the problem students face",
              "suggest a change to the library’s opening hours",
              "explain how students could help make the change work"
            ],
            lang: "en"
          },
          {
            type: "paragraph",
            text: "Sign your letter **Minh Tran**.",
            lang: "en"
          },
          {
            type: "subheading",
            text: "Bài mẫu"
          },
          {
            type: "quote",
            text: "Dear Ms Brown,\n\nI am writing to suggest keeping the school library open later on two afternoons a week. At present, students waiting for the late bus have nowhere quiet to study after four, and the corridor often becomes crowded.\n\nCould the library stay open until half past four on Tuesdays and Thursdays for a two-week trial? Two student volunteers could help the librarian check books in and tidy the desks. I would be happy to organise a rota and collect feedback at the end of the trial.\n\nKind regards,  \nMinh Tran",
            lang: "en"
          },
          {
            type: "table",
            headers: [
              "Đề đòi gì?",
              "Bài mẫu xử lý thế nào?"
            ],
            rows: [
              [
                "Mô tả vấn đề",
                "Chỉ rõ nhóm học sinh phải đợi xe và hành lang đông sau 4 giờ."
              ],
              [
                "Đề xuất thay đổi",
                "Nêu giờ đóng cửa mới, hai ngày cụ thể và thời gian chạy thử."
              ],
              [
                "Giải thích học sinh có thể giúp gì",
                "Đưa ra hai việc nhẹ dưới sự phụ trách của thủ thư và đề nghị tự lập lịch hỗ trợ."
              ]
            ]
          },
          {
            type: "paragraph",
            text: "Phần thân có **85 từ** khi coi *two-week* là một từ. Tính cả lời chào và chữ ký theo cùng cách là **92 từ**. Cách tính có thể khác giữa các kỳ thi. Hãy làm theo hướng dẫn của đề nếu có."
          }
        ]
      },
      {
        heading: "Ba lỗi làm thư mất điểm",
        id: "ba-loi-lam-thu-mat-diem",
        blocks: [
          {
            type: "list",
            ordered: false,
            items: [
              "**Thiếu một yêu cầu.** Nếu đề bảo *suggest a change and explain how students could help*, câu *Please change the opening hours* mới đề cập một phần. Bổ sung ai hỗ trợ và hỗ trợ việc gì.",
              "**Sai giọng vì dùng một mẫu cho mọi thư.** Với bạn cùng tuổi, *It would be great to see you there* hợp ngữ cảnh. Khi đề nghị hiệu trưởng đổi giờ mở cửa, *Could the library stay open until half past four?* rõ và lịch sự.",
              "**Viết dài ở đoạn mở.** *My name is… and today I would like to tell you about…* dễ tốn từ. Đi thẳng vào việc bằng *I am writing to suggest…* và dành dung lượng cho lý do, ví dụ hoặc phương án."
            ]
          }
        ]
      },
      {
        heading: "Tự luyện thư thân mật và thư hỏi thông tin",
        id: "tu-luyen-thu-than-mat-va-thu-hoi-thong-tin",
        blocks: [
          {
            type: "subheading",
            text: "Đề 1 — Mời một người bạn"
          },
          {
            type: "paragraph",
            text: "Your English-speaking friend Jamie enjoys making videos. Write an **80–100-word letter** inviting Jamie to help your class make a short video about your school. Explain what the video is for, suggest a job for Jamie and give the time and place of your first meeting.",
            lang: "en"
          },
          {
            type: "paragraph",
            text: "Khi tự chữa, gạch chân mục đích của video, vai trò của Jamie và **cả giờ lẫn địa điểm**. Đọc câu mời thành tiếng để kiểm tra xem nó có tự nhiên khi nói với bạn hay không."
          },
          {
            type: "subheading",
            text: "Đề 2 — Hỏi thông tin về hoạt động tình nguyện"
          },
          {
            type: "paragraph",
            text: "Your local library is looking for students to help with a Saturday reading club. Write an **80–100-word letter** to Ms Patel, the club coordinator. Explain why you would like to help, describe one relevant experience and ask about the duties of new volunteers.",
            lang: "en"
          },
          {
            type: "paragraph",
            text: "Khi tự chữa, kiểm tra xem kinh nghiệm có chứng minh em làm được việc ở câu lạc bộ không. Ví dụ, từng hướng dẫn học sinh nhỏ tuổi chọn sách thuyết phục hơn câu chung chung *I am very hard-working*."
          }
        ]
      },
      {
        heading: "Luyện tiếp trên Englishphile",
        id: "luyen-tiep-tren-englishphile",
        blocks: [
          {
            type: "list",
            ordered: false,
            items: [
              "[Luyện Letter / Email trong Gym](/gym/writing?level=THCS&format=letter) để làm thêm đề Letter và xem tiêu chí chấm.",
              "[Cách làm Open Cloze và Guided Cloze](/wiki/cach-lam-cloze-test-open-cloze-guided-cloze) để luyện thêm những cấu trúc ngắn thường sai khi viết, như giới từ và liên từ."
            ]
          },
          {
            type: "paragraph",
            text: "**Nguồn tham chiếu:** [Đề HSG tiếng Anh lớp 9 Nghệ An bảng A 2024–2025, trang 12](https://springboard.vn/wp-content/uploads/2025/05/DE-THI-HSG-9-NGHE-AN-BANG-A-24-25.pdf#page=12) và [hướng dẫn dạy viết thư/email của Cambridge, trang 13](https://www.cambridgeenglish.org/Images/168044-b2-first-and-b2-first-for-schools-teaching-tips.pdf#page=13). Các đề và bài mẫu trên trang do Englishphile biên soạn."
          }
        ]
      }
    ]
  }
];

export function getWikiArticles(): WikiArticle[] {
  return [...wikiArticles].sort((a, b) => (b.updatedAt ?? b.publishedAt ?? "").localeCompare(a.updatedAt ?? a.publishedAt ?? ""));
}

export function getWikiArticle(slug: string): WikiArticle | null {
  return wikiArticles.find((article) => article.slug === slug) ?? null;
}

export function getRelatedWikiArticles(slug: string, limit = 3): WikiArticle[] {
  const current = getWikiArticle(slug);
  if (!current) return [];
  const others = getWikiArticles().filter((article) => article.slug !== slug);
  const sameCategory = others.filter((article) => article.category === current.category);
  const rest = others.filter((article) => article.category !== current.category);
  return [...sameCategory, ...rest].slice(0, limit);
}

export function formatWikiDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

export function normalizeWikiSearch(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
}
