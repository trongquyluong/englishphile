export type WikiCategoryId = "use-of-english" | "reading" | "writing" | "listening" | "exam-strategy";

export type WikiBlock =
  | { type: "paragraph"; text: string; lang?: string; englishExamples?: boolean }
  | { type: "subheading"; text: string }
  | { type: "quote"; text: string; lang: string }
  | { type: "list"; ordered: boolean; items: string[]; lang?: string }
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
  {
    "slug": "cach-lam-word-formation",
    "category": "use-of-english",
    "title": "Cách làm Word Formation trong đề thi Chuyên Anh và HSG",
    "seoTitle": "Cách làm Word Formation thi Chuyên Anh và HSG",
    "description": "Cách làm Word Formation cho đề Chuyên Anh và HSG: nhận diện từ loại, chọn tiền tố theo nghĩa, kiểm tra chính tả và luyện 15 câu có giải thích.",
    "readingTime": "9 phút",
    "level": "THCS và THPT",
    "author": "Englishphile",
    publishedAt: process.env.WORD_FORMATION_PUBLISHED_AT,
    "sections": [
      {
        "id": "intro",
        "blocks": [
          {
            "type": "paragraph",
            "text": "**Word Formation** là dạng điền từ tạo từ một từ gốc cho sẵn. Để chọn đúng đáp án, hãy xác định từ loại mà chỗ trống cần, kiểm tra nghĩa theo cả câu rồi mới chọn tiền tố, hậu tố và chính tả. Ví dụ, `RELY` có thể thành `reliable` hoặc `unreliable`. Cả hai đều là tính từ, nên chỉ nhìn vào vị trí chỗ trống sẽ chưa đủ."
          },
          {
            "type": "paragraph",
            "text": "Trong đề luyện Chuyên Anh và HSG, bạn có thể gặp câu riêng lẻ, đoạn văn có từ gốc cạnh từng chỗ trống, hoặc đoạn có hộp từ gốc dùng chung. Cambridge B2 First cũng có một phần Word Formation dạng đoạn văn. Hãy đọc chỉ dẫn của từng đề để biết số từ được điền, cách dùng từ trong hộp và liệu mỗi từ có được dùng lại hay không."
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
            "text": "**Ví dụ 3.** *Two prolonged closures forced a temporary ________ of staff across the network. (DISTRIBUTE)*"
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
              "**Đoạn văn có hộp từ.** Ghi từ loại dự kiến bên cạnh từng ô trước. Ghép các ô có từ đi cùng rõ nhất, rồi dùng những lựa chọn còn lại để kiểm tra ô khó. Đánh dấu từ đã dùng nếu chỉ dẫn nói mỗi từ dùng một lần. Nếu có từ dư, giải thích được tại sao nó không hợp với ô bạn chọn."
            ]
          },
          {
            "type": "paragraph",
            "text": "Trước khi nộp, rà theo thứ tự **từ loại → nghĩa → chính tả → số nhiều và giới hạn số từ**. Khi chữa bài, ghi cả lý do mình sai. Ví dụ `inconclusive` ghi “sau `remain` cần tính từ, kết quả chưa đủ căn cứ để kết luận”. Lần sau gặp họ `CONCLUDE`, bạn sẽ biết lúc nào dùng `conclusion`, `conclusive` hay `inconclusive`."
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
            text: "**Guided Cloze** cho sẵn lựa chọn. Hãy so từng đáp án với cụm từ, cấu trúc và nghĩa của đoạn. **Open Cloze** để trống đáp án. Hãy đoán chức năng của từ còn thiếu trước khi điền. Cả hai dạng đều cần đọc qua cả đoạn để nắm chủ đề và mối quan hệ giữa các ý."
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
        heading: "Đọc đề Letter trong một phút",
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
              "[Luyện Writing trong Gym](/gym/writing) để làm thêm đề Letter và xem tiêu chí chấm.",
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
