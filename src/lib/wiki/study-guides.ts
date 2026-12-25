import type { WikiArticle, WikiBlock } from "../wiki-content";

export const studyGuidesDate = "2026-12-25";

export const inversionGuide: WikiArticle = {
  title: "Đảo ngữ trong tiếng Anh: Cách làm bài Inversion",
  seoTitle: "Đảo ngữ trong tiếng Anh: Công thức và bài tập nâng cao",
  description: "Học đảo ngữ với Only after, Not until, No sooner và câu điều kiện. Có ví dụ phân tích mệnh đề và 8 câu luyện Chuyên Anh, HSG kèm lời giải.",
  slug: "dao-ngu-trong-tieng-anh",
  category: "use-of-english",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "6 phút",
  publishedAt: studyGuidesDate,
  sections: [
    {
      id: "intro",
      blocks: [
        {
          type: "paragraph",
          text: "Trong câu *Only after the alarm stopped did we reopen the lab*, cụm *Only after* mở đầu câu. Chỗ cần đảo là *we reopened the lab*, tức **mệnh đề chính**. Cụm *the alarm stopped* vẫn giữ trật tự bình thường. Muốn làm đúng dạng này, hãy xác định **đảo ở vế nào**, rồi mới chọn trợ động từ.",
          englishExamples: true
        }
      ]
    },
    {
      id: "khi-nao-dung-dao-ngu-trong-tieng-anh",
      heading: "Khi nào dùng đảo ngữ trong tiếng Anh?",
      blocks: [
        {
          type: "paragraph",
          text: "Trong các mẫu ôn ở bài này, đảo ngữ đưa trợ động từ hoặc động từ khuyết thiếu lên trước chủ ngữ. Nếu mệnh đề cần đảo đang có *be* làm động từ chính, đưa *be* lên. Nếu mệnh đề dùng động từ thường ở hiện tại đơn hoặc quá khứ đơn, thêm *do/does/did* rồi đưa động từ chính về nguyên mẫu.",
          englishExamples: true
        },
        {
          type: "quote",
          lang: "en",
          text: "The archive had never been open to the public.\n→ Never **had** the archive **been** open to the public."
        },
        {
          type: "quote",
          lang: "en",
          text: "The archive rarely opens on Sundays.\n→ Rarely **does** the archive **open** on Sundays."
        }
      ]
    },
    {
      id: "bang-cong-thuc-dao-ngu-thuong-gap",
      heading: "Bảng công thức đảo ngữ thường gặp",
      blocks: [
        {
          type: "table",
          headers: [
            "Cụm mở đầu",
            "Cách dùng",
            "Ví dụ"
          ],
          rows: [
            [
              "**Never, Rarely, Seldom, Little**",
              "Đảo trong mệnh đề theo sau. *Little* ở đây chỉ mức độ hầu như không biết hoặc không ngờ.",
              "*Little did we know how long the repairs would take.*"
            ],
            [
              "**Under no circumstances, On no account**",
              "Đảo ngay sau cụm phủ định.",
              "*Under no circumstances should visitors open the cabinet.*"
            ],
            [
              "**Only after, Only when, Only if, Not until**",
              "Xác định phần chỉ thời gian hoặc điều kiện rồi đảo mệnh đề chính.",
              "*Not until the mist cleared did we see the bridge.*"
            ],
            [
              "**Not only … but also**",
              "Khi *Not only* đưa cả mệnh đề đầu lên đầu câu, đảo vế đó.",
              "*Not only did she find the missing file, but she also restored two earlier versions.*"
            ],
            [
              "**No sooner … than**",
              "Mẫu viết lại thường gặp là *No sooner had + S + V3 + than + S + V2*.",
              "*No sooner had we locked the door than the alarm sounded.*"
            ],
            [
              "**Hardly/Scarcely … when**",
              "Mẫu tương ứng dùng *when*. Đảo vế có *Hardly/Scarcely*.",
              "*Hardly had we locked the door when the alarm sounded.*"
            ]
          ]
        },
        {
          type: "paragraph",
          text: "*Only* giới hạn **chủ ngữ** thì giữ trật tự bình thường. Trong *Only the technician knew the password*, cả *Only the technician* là chủ ngữ. Tương tự, trong *Not only the principal but also the students objected*, *not only … but also* nối hai thành tố của chủ ngữ.",
          englishExamples: true
        }
      ]
    },
    {
      id: "dao-ngu-trong-cau-dieu-kien",
      heading: "Đảo ngữ trong câu điều kiện",
      blocks: [
        {
          type: "paragraph",
          text: "Khi bỏ *if*, hãy dùng mẫu phù hợp với ý nghĩa của câu gốc. Đọc cả mệnh đề kết quả để giữ đúng thời gian và mức độ giả định.",
          englishExamples: true
        },
        {
          type: "table",
          headers: [
            "Câu có if",
            "Đảo ngữ tương ứng"
          ],
          rows: [
            [
              "*If you should need assistance, call the front desk.*",
              "*Should you need assistance, call the front desk.*"
            ],
            [
              "*If the lease were shorter, we would sign it.*",
              "*Were the lease shorter, we would sign it.*"
            ],
            [
              "*If the lease were to expire tomorrow, we would need more time.*",
              "*Were the lease to expire tomorrow, we would need more time.*"
            ],
            [
              "*If we had checked the backup, we would have found the file.*",
              "*Had we checked the backup, we would have found the file.*"
            ]
          ]
        },
        {
          type: "paragraph",
          text: "Với phủ định, đặt *not* sau chủ ngữ trong dạng đầy đủ. Ví dụ *Had the guard not noticed the smoke, the building would have been evacuated later.*",
          englishExamples: true
        }
      ]
    },
    {
      id: "ba-buoc-lam-bai-viet-lai-cau",
      heading: "Ba bước làm bài viết lại câu",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "Khoanh cụm được cho ở đầu câu và gạch ranh giới các mệnh đề.",
            "Chọn trợ động từ theo **thì của mệnh đề cần đảo**. So lại hòa hợp chủ ngữ và dạng động từ theo sau.",
            "Đọc lại để giữ phủ định, thứ tự sự kiện và cặp từ nối. *No sooner* đi với *than* trong mẫu này, còn *hardly* đi với *when*."
          ]
        },
        {
          type: "paragraph",
          text: "Ví dụ từ *We didn’t realise how serious the leak was until the second inspection*, lấy phần thời gian lên trước và viết *Not until the second inspection* **did we realise** *how serious the leak was*. Cụm *Not until* đã mang ý phủ định về thời điểm.",
          englishExamples: true
        }
      ]
    },
    {
      id: "bai-luyen-dao-ngu",
      heading: "Bài luyện đảo ngữ",
      blocks: [
        {
          type: "paragraph",
          text: "**Câu 1–4. Chọn đáp án đúng.**",
          englishExamples: true
        },
        {
          type: "list",
          ordered: true,
          items: [
            "Not until the second witness testified ______ the contradiction.\nA. the panel noticed · B. had the panel noticed · C. did the panel notice · D. did the panel noticed",
            "______ the preliminary results should the lab release its full report.\nA. Only after the reviewers have checked · B. Only the reviewers have checked · C. Only after have the reviewers checked · D. Only after the reviewers checked them",
            "Hardly had the exhibition opened ______ visitors began asking about the missing portrait.\nA. than · B. that · C. until · D. when",
            "Only the two technicians ______ access to the server last night.\nA. did have had · B. had · C. had they · D. have had"
          ],
          lang: "en",
          preserveLines: true
        },
        {
          type: "paragraph",
          text: "**Câu 5–8. Viết lại câu với phần mở đầu đã cho.**",
          englishExamples: true
        },
        {
          type: "list",
          ordered: true,
          items: [
            "The press release had just gone out when objections started arriving.\nNo sooner ______________________________________________________________.",
            "Visitors must not cross this line under any circumstances.\nUnder no circumstances __________________________________________________.",
            "If the driver had not noticed the warning, the delivery would have gone to the wrong building.\nHad ____________________________________________________________________.",
            "We were allowed to reopen the reading room only after the inspector signed the certificate.\nOnly after _______________________________________________________________."
          ],
          start: 5,
          lang: "en",
          preserveLines: true
        },
        {
          type: "disclosure",
          text: "Xem đáp án và giải thích",
          blocks: [
            {
              type: "list",
              ordered: true,
              items: [
                "**C. did the panel notice.** Đảo trong mệnh đề chính. Sau *did* dùng *notice*.",
                "**A. Only after the reviewers have checked.** Giữ *the reviewers have checked …* trong vế thời gian. *Should the lab release* đã đảo ở vế chính.",
                "**D. when.** Đây là cặp *Hardly … when*.",
                "**B. had.** *Only the two technicians* là chủ ngữ. *Last night* đặt sự việc ở quá khứ.",
                "**No sooner had the press release gone out than objections started arriving.** Giữ thứ tự thông cáo được gửi đi rồi mới có phản đối.",
                "**Under no circumstances must visitors cross this line.** Cụm đầu câu đã mang nghĩa cấm. Đưa *must* lên trước *visitors*.",
                "**Had the driver not noticed the warning, the delivery would have gone to the wrong building.** Bỏ *if*, đưa *had* lên và giữ *not* sau chủ ngữ.",
                "**Only after the inspector signed the certificate were we allowed to reopen the reading room.** Đảo *were we* trong mệnh đề chính. Giữ cấu trúc bị động *were allowed*."
              ]
            }
          ]
        }
      ]
    },
    {
      id: "luyen-tiep-tren-englishphile",
      heading: "Luyện tiếp trên Englishphile",
      blocks: [
        {
          type: "list",
          ordered: false,
          items: [
            "[Luyện Use of English trong Gym](/gym/use-of-english) để gặp lại các mẫu đảo ngữ trong câu trắc nghiệm và viết lại.",
            "[Xem cách làm Open Cloze và Guided Cloze](/wiki/cach-lam-cloze-test-open-cloze-guided-cloze) để luyện nhận ra trợ động từ và từ nối trong đoạn văn."
          ]
        }
      ]
    }
  ]
};

export const wordFormationFurtherPractice: WikiBlock[] = [
  {
    type: "list",
    ordered: false,
    items: [
      "[Luyện Use of English trong Gym](/gym/use-of-english) và chọn Word Formation trong bộ lọc dạng bài.",
      "[Xem cách làm Open Cloze và Guided Cloze](/wiki/cach-lam-cloze-test-open-cloze-guided-cloze) để luyện đọc khung câu trong một đoạn hoàn chỉnh."
    ]
  }
];

export const wordFormationGuide: WikiArticle = {
  title: "Word Formation là gì? Cách làm bài biến đổi từ",
  seoTitle: "Word Formation: Cách làm bài biến đổi từ nâng cao",
  description: "Luyện Word Formation theo bốn bước: tìm từ loại, đọc nghĩa, chọn tiền tố và kiểm dạng từ. Có đoạn điền 8 ô kèm giải thích cho đề Chuyên Anh, HSG.",
  slug: "cach-lam-word-formation",
  category: "use-of-english",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "15 phút",
  sections: [
    {
      id: "mo-dau-word-formation",
      blocks: [
        {
          type: "paragraph",
          text: "*The committee described the estimate as ______ because it omitted maintenance costs. (RELY)*",
          lang: "en"
        },
        {
          type: "paragraph",
          text: "Sau *described … as*, cả *reliable* và *unreliable* đều có thể đứng đúng vị trí trong câu này. Chi tiết chi phí bảo trì bị bỏ sót khiến *unreliable* phù hợp. **Từ loại giúp thu hẹp lựa chọn. Nghĩa của câu quyết định dạng cuối cùng.**",
          englishExamples: true
        }
      ]
    },
    {
      id: "word-formation-yeu-cau-lam-gi",
      heading: "Word Formation yêu cầu làm gì?",
      blocks: [
        {
          type: "paragraph",
          text: "Đề cho một từ gốc và yêu cầu điền dạng phù hợp vào câu hoặc đoạn văn. Có câu cần đổi từ loại, có câu còn cần tiền tố phủ định, số nhiều hoặc một dạng phân từ. Đọc kỹ chỉ dẫn nếu đề quy định số từ hoặc yêu cầu biến đổi từ gốc."
        }
      ]
    },
    {
      id: "cach-lam-word-formation-trong-bon-buoc",
      heading: "Cách làm Word Formation trong bốn bước",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "**Khoanh cụm chứa ô trống.** Đọc cả phía trước và phía sau. Trong *a remarkably ______ result*, *result* là danh từ chính và ô trống thường là tính từ được *remarkably* bổ nghĩa.",
            "**Đọc nghĩa trước khi chốt tiền tố.** Tìm kết quả, nguyên nhân hoặc tín hiệu đối lập. *The document is publicly ______* có thể dẫn tới *available* hoặc *unavailable* tùy câu sau.",
            "**Chọn dạng thực sự dùng được trong cụm.** Một từ gốc có thể tạo nhiều danh từ khác nghĩa. *Employment* nói về việc làm. *Employer* là bên tuyển dụng. *Employee* là người được tuyển.",
            "**Soát chính tả và hòa hợp.** Kiểm tra số ít/số nhiều, dạng bất quy tắc và thay đổi ở thân từ, chẳng hạn *maintain → maintenance*, *pronounce → pronunciation*, *receive → reception*."
          ]
        }
      ]
    },
    {
      id: "bang-dau-hieu-nhan-biet-tu-loai",
      heading: "Bảng dấu hiệu nhận biết từ loại",
      blocks: [
        {
          type: "table",
          headers: [
            "Khung câu",
            "Đọc như thế nào",
            "Ví dụ"
          ],
          rows: [
            [
              "*the sudden ___ of the service*",
              "*Sudden* bổ nghĩa cho một danh từ.",
              "*withdrawal*"
            ],
            [
              "*consider the results ___*",
              "Ô trống có thể mô tả *the results*.",
              "*inconclusive*"
            ],
            [
              "*respond ___ to criticism*",
              "Ô trống mô tả cách phản hồi.",
              "*constructively*"
            ],
            [
              "*a ___ revised estimate*",
              "Ô trống bổ nghĩa cho *revised*.",
              "*substantially*"
            ],
            [
              "*several minor ___ were found*",
              "Khung hướng tới danh từ đếm được số nhiều.",
              "*inconsistencies*"
            ]
          ]
        },
        {
          type: "paragraph",
          text: "Mẫu câu là manh mối. Ví dụ sau *to* có thể là động từ nguyên mẫu trong *aim to improve*, nhưng *to* là giới từ trong *an objection to publishing the data*. Hãy đọc cả cụm trước ô trống.",
          englishExamples: true
        }
      ]
    },
    {
      id: "nhung-bay-word-formation-nang-cao",
      heading: "Những bẫy Word Formation nâng cao",
      blocks: [
        {
          type: "subheading",
          text: "Cùng từ gốc, khác nghĩa"
        },
        {
          type: "list",
          ordered: false,
          items: [
            "*An economic crisis* liên quan đến nền kinh tế. *An economical heater* sử dụng ít năng lượng, giúp tiết kiệm chi phí.",
            "*An effective policy* đạt mục tiêu. *An efficient process* tạo kết quả với ít thời gian hoặc nguồn lực bị lãng phí.",
            "*A considerable delay* là sự chậm trễ đáng kể. *A considerate colleague* biết để ý đến người khác."
          ]
        },
        {
          type: "subheading",
          text: "Tiền tố có thể nói về mức độ hoặc cách thực hiện"
        },
        {
          type: "list",
          ordered: false,
          items: [
            "*Misread* là đọc sai. *Reread* là đọc lại.",
            "*Underestimate* là đánh giá thấp hơn thực tế. *Overestimate* là đánh giá cao hơn thực tế.",
            "*Illegible* là khó hoặc không thể đọc vì chữ viết hay hình thức. *Unreadable* thường mang nghĩa không đọc được và cũng có thể dùng cho văn bản quá khó hoặc quá tệ để đọc."
          ]
        },
        {
          type: "subheading",
          text: "Đọc xa hơn một câu"
        },
        {
          type: "quote",
          lang: "en",
          text: "The app recorded no complaints. This apparent ______ was misleading because most users did not know how to report a fault. (SATISFY)"
        },
        {
          type: "paragraph",
          text: "*Apparent satisfaction* phù hợp. Nhà phát triển diễn giải việc không có khiếu nại thành sự hài lòng, rồi câu sau giải thích vì sao cách hiểu ấy sai. *Misleading* đánh giá suy luận. Nghĩa tiêu cực của từ đó chưa đủ để chọn *dissatisfaction*.",
          englishExamples: true
        }
      ]
    },
    {
      id: "bai-luyen-word-formation-gom-8-o",
      heading: "Bài luyện Word Formation gồm 8 ô",
      blocks: [
        {
          type: "paragraph",
          text: "**Complete the text with the correct form of each word in capitals. Write one word in each gap.**",
          lang: "en"
        },
        {
          type: "subheading",
          text: "The price of a free repair",
          lang: "en"
        },
        {
          type: "paragraph",
          text: "The council introduced a free repair scheme and expected residents from every neighbourhood to use it. The first month’s figures revealed (1) __________ (EQUAL) in access: residents in the centre could visit three workshops, while those on the outskirts had none within walking distance. Some residents also found the booking instructions (2) __________ (LEAD). The phrase “drop in any time” suggested that appointments were optional, but every workshop required one.",
          lang: "en"
        },
        {
          type: "paragraph",
          text: "The council had severely (3) __________ (ESTIMATE) demand. It had budgeted for 40 visits a week, yet some sites received twice that number. Volunteers recorded repeated (4) __________ (FAIL) of the booking system, including three separate occasions when reserved places disappeared from the list.",
          lang: "en"
        },
        {
          type: "paragraph",
          text: "A mobile workshop made the service (5) __________ (CONSIDER) more accessible to residents without cars. Even so, the project’s long-term (6) __________ (VIABLE) depended on whether the council could keep paying for staff and replacement parts after the pilot ended. A survey was promised, but its first results were (7) __________ (CONCLUDE): the sample was too small to establish whether the revised service had improved overall access. The organisers therefore arranged an (8) __________ (DEPEND) review to be carried out by researchers with no connection to the council.",
          lang: "en"
        },
        {
          type: "disclosure",
          text: "Xem đáp án và giải thích",
          blocks: [
            {
              type: "list",
              ordered: true,
              items: [
                "**inequality.** Cần danh từ chỉ sự chênh lệch về mức độ tiếp cận. Sau đó đề đối chiếu nơi có ba điểm sửa với nơi không có điểm nào trong khoảng đi bộ.",
                "**misleading.** Tính từ đứng sau tân ngữ *the booking instructions* trong *found … misleading*. Cụm từ trong hướng dẫn tạo ấn tượng sai.",
                "**underestimated.** Sau *had* cần phân từ. Kế hoạch dự kiến 40 lượt nhưng một số nơi nhận 80 lượt, nên nhu cầu bị đánh giá thấp.",
                "**failures.** *Repeated* và *three separate occasions* hướng tới nhiều lần hệ thống gặp lỗi.",
                "**considerably.** Trạng từ bổ nghĩa cho cụm so sánh *more accessible*.",
                "**viability.** Danh từ chỉ khả năng tiếp tục vận hành. Chú ý *viable → viability*.",
                "**inconclusive.** Sau *were* cần từ mô tả kết quả. Mẫu quá nhỏ để đưa ra kết luận. *Unconcluded* sẽ nói về việc chưa hoàn tất, khác với ý cần điền.",
                "**independent.** *Review* cần tính từ mô tả đơn vị đánh giá độc lập. Cụm cuối câu xác nhận nhóm nghiên cứu không liên hệ với hội đồng."
              ]
            }
          ]
        }
      ]
    }
  ]
};

export const readingInferenceGuide: WikiArticle = {
  title: "Cách làm câu hỏi suy luận trong Reading Comprehension",
  seoTitle: "Câu hỏi suy luận Reading: Cách làm Inference Questions",
  description: "Học cách làm câu hỏi suy luận trong Reading: khoanh bằng chứng, loại phương án quá đà và phân biệt infer, imply, suggest. Có bài đọc 6 câu kèm lời giải.",
  slug: "cach-lam-cau-hoi-suy-luan-reading",
  category: "reading",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "7 phút",
  publishedAt: studyGuidesDate,
  sections: [
    {
      id: "intro",
      blocks: [
        {
          type: "quote",
          lang: "en",
          text: "The pilot attracted more visitors, although the organisers had doubled their advertising budget."
        },
        {
          type: "paragraph",
          text: "Có thể suy ra nhóm tổ chức cần thêm bằng chứng để biết bao nhiêu lượt khách tăng lên là nhờ chương trình thử nghiệm. Câu văn đề cập đồng thời đến một thay đổi khác là ngân sách quảng cáo. Suy ra rằng quảng cáo **chắc chắn** tạo ra toàn bộ mức tăng thì vượt quá bằng chứng. Khoảng cách giữa hai kết luận này là điểm mà câu hỏi suy luận thường kiểm tra.",
          englishExamples: true
        }
      ]
    },
    {
      id: "cau-hoi-suy-luan-trong-reading-la-gi",
      heading: "Câu hỏi suy luận trong Reading là gì?",
      blocks: [
        {
          type: "paragraph",
          text: "Câu hỏi suy luận (*inference question*) yêu cầu rút ra một điều mà tác giả gợi ra qua chi tiết, cách diễn đạt hoặc quan hệ giữa các ý. *Infer* là việc người đọc rút ra kết luận. *Imply* là việc văn bản hoặc người viết gợi một ý. Với *suggest*, hãy đọc toàn câu hỏi để biết đề đang hỏi ý tác giả, kết quả nghiên cứu hay một hàm ý trong đoạn.",
          englishExamples: true
        },
        {
          type: "table",
          headers: [
            "Câu hỏi thường gặp",
            "Phạm vi bằng chứng"
          ],
          rows: [
            [
              "*What can be inferred from paragraph 2?*",
              "Bắt đầu ở đoạn 2. Đọc thêm câu liền kề nếu cần xác định đối tượng được nhắc đến."
            ],
            [
              "*What does the author imply about the policy?*",
              "Đọc các nhận xét về chính sách và xác định đó là ý của tác giả hay ý của người được dẫn lời."
            ],
            [
              "*The passage suggests that …*",
              "Ghép các chi tiết liên quan trong bài. Vị trí câu hỏi có thể giúp tìm đoạn, còn phạm vi do câu hỏi quyết định."
            ]
          ]
        }
      ]
    },
    {
      id: "cach-lam-cau-hoi-suy-luan-trong-bon-buoc",
      heading: "Cách làm câu hỏi suy luận trong bốn bước",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "**Khoanh đúng đối tượng.** Gạch tên người, nhóm, chương trình và thời điểm. Nếu đề hỏi về *early users*, bằng chứng về *later users* chưa chắc trả lời được.",
            "**Tìm câu chứa bằng chứng và quan hệ giữa các ý.** Đọc thêm câu liền trước và sau. Với *although*, phần nhượng bộ có thể giới hạn sức mạnh của kết luận.",
            "**Tự nói lại điều có thể suy ra.** Ví dụ, “số lượt khách tăng, nhưng có hai thay đổi cùng lúc, nên chưa tách được tác động của từng thay đổi”.",
            "**Đọc đáp án theo phạm vi và mức độ chắc chắn.** So *some* với *all*, *may* với *must*, *during the pilot* với *permanently*. Hãy chọn phương án diễn đạt sát nhất điều văn bản cho phép kết luận."
          ]
        }
      ]
    },
    {
      id: "bon-kieu-phuong-an-nhieu-hay-gap",
      heading: "Bốn kiểu phương án nhiễu hay gặp",
      blocks: [
        {
          type: "table",
          headers: [
            "Bẫy",
            "Dấu hiệu khi đối chiếu"
          ],
          rows: [
            [
              "**Nói quá phạm vi**",
              "Bài nói về hai trường, đáp án nói về mọi trường."
            ],
            [
              "**Gán nguyên nhân**",
              "Hai việc cùng xảy ra, đáp án tự xác định một việc gây ra việc kia."
            ],
            [
              "**Gán nhầm người phát biểu**",
              "Một người tham gia phàn nàn, đáp án chuyển đó thành kết luận của tác giả."
            ],
            [
              "**Đúng chi tiết, lệch câu hỏi**",
              "Đáp án nhắc một thông tin có thật nhưng không giải thích điều đề đang hỏi."
            ]
          ]
        },
        {
          type: "paragraph",
          text: "Từ mạnh như *always* hay *only* có thể đúng nếu văn bản đủ rõ. Ví dụ *The facility admits only registered volunteers* thực sự đặt giới hạn. Kiểm bằng chứng cho mức độ ấy trước khi loại.",
          englishExamples: true
        }
      ]
    },
    {
      id: "bai-luyen-cau-hoi-suy-luan",
      heading: "Bài luyện câu hỏi suy luận",
      blocks: [
        {
          type: "paragraph",
          text: "**Read the passage and choose the best answer (A–D).**",
          lang: "en"
        },
        {
          type: "subheading",
          text: "What the dashboard was missing",
          lang: "en"
        },
        {
          type: "paragraph",
          text: "When a town library began lending tools, it initially judged the scheme by the number of loans. At its central branch, folding ladders topped the list each month. The director took this as evidence that ladders should also be bought for the smaller branch, which served a district where most residents lived in flats. Staff there asked for a delay. They had heard people enquire about tools, then give up when they learned that all bulky items had to be collected on foot. A ladder loan would count the same at either branch, but arranging one might be rather different.",
          lang: "en"
        },
        {
          type: "paragraph",
          text: "Instead of buying ladders immediately, the smaller branch offered a four-week delivery trial. The booking form also let residents request items that the library did not own. Requests for small drills were common; ladder requests were modest even after delivery became available. Several users asked for clamps and sewing-machine attachments. The dashboard, which counted only items that had actually been lent, would previously have had no place for those requests.",
          lang: "en"
        },
        {
          type: "paragraph",
          text: "Halfway through the trial, a local housing association emailed its tenants about the service. Bookings rose the following week. Staff could see the rise on the dashboard, but they had no way of knowing how many new borrowers had seen the email and how many had found out through friends. They kept the loan figures in their report and described outreach as one possible explanation.",
          lang: "en"
        },
        {
          type: "paragraph",
          text: "The final report recommended a small, varied stock at the branch, with delivery for items users could not readily carry. One manager argued that the higher loan totals were the clearest sign of success. The report’s authors pointed instead to what staff could now explain about the requests behind those totals. They retained the dashboard and added a separate log of enquiries, including requests that staff could not fulfil.",
          lang: "en"
        },
        {
          type: "list",
          ordered: true,
          items: [
            "Why did staff at the smaller branch ask for a delay?\nA. They thought ladders were too expensive for the scheme.\nB. They understood collection could affect which tools were borrowed.\nC. They knew residents in flats had never needed ladders.\nD. They hoped to stop the central branch buying more tools.",
            "What can be inferred about the modest number of ladder requests during the trial?\nA. It proved the branch should never buy a ladder.\nB. It showed that most residents were unaware of delivery.\nC. It meant the delivery trial had failed to attract new users.\nD. It weakened the case for copying the central branch’s purchases.",
            "What does the passage imply about the original dashboard?\nA. It missed demand when the library could not provide a requested item.\nB. It exaggerated the number of loans for tools already in stock.\nC. It captured requests for unavailable items but sorted them poorly.\nD. It recorded borrowing trends only at the smaller branch.",
            "What can be inferred about the rise in bookings after the email?\nA. Friends were the main source of information.\nB. All new borrowers had received the email.\nC. The timing was compatible with an effect of the email, but its contribution was unclear.\nD. The rise happened because the branch had purchased more ladders.",
            "What did the report’s authors seem to value most?\nA. Comparing branches solely by the number of loans.\nB. Understanding what borrowers wanted and what affected their access.\nC. Ending delivery as soon as loan totals recovered.\nD. Replacing all numerical data with conversations.",
            "Which principle is best supported by the passage as a whole?\nA. A busy branch’s most popular item will usually be the best purchase for other branches.\nB. A new service should be considered successful whenever demand rises.\nC. Libraries should stock only those items that borrowers can take home on foot.\nD. Loan data is more informative when interpreted alongside unmet requests and practical barriers."
          ],
          lang: "en",
          preserveLines: true
        },
        {
          type: "disclosure",
          text: "Xem đáp án và giải thích",
          blocks: [
            {
              type: "list",
              ordered: true,
              items: [
                "**B.** Một số người bỏ ý định mượn sau khi biết phải tự mang đồ cồng kềnh. Nhân viên có lý do để lo cách nhận đồ sẽ ảnh hưởng đến dữ liệu mượn.",
                "**D.** Khi rào cản vận chuyển giảm, thang vẫn ít được hỏi. Điều đó làm yếu giả định nhu cầu giống chi nhánh trung tâm. Phương án A đi xa hơn dữ liệu.",
                "**A.** Dashboard chỉ đếm món thực sự được mượn. Nhu cầu đối với món chưa có trong kho có thể bị bỏ sót.",
                "**C.** Lượt đặt tăng sau email. Nhân viên chưa biết từng người nghe về dịch vụ từ email hay bạn bè, nên chỉ nêu một khả năng.",
                "**B.** Nhóm tác giả nhấn mạnh ý nghĩa của các yêu cầu đứng sau con số. Họ vẫn giữ dashboard, nên D gán cho họ một lựa chọn mà bài không nêu.",
                "**D.** Các đoạn lần lượt đưa ra bằng chứng về trở ngại khi nhận đồ, yêu cầu chưa đáp ứng và cách thiết kế báo cáo. D bao quát được cả ba."
              ]
            }
          ]
        }
      ]
    },
    {
      id: "luyen-tiep-tren-englishphile",
      heading: "Luyện tiếp trên Englishphile",
      blocks: [
        {
          type: "list",
          ordered: false,
          items: [
            "[Làm thêm bài đọc trong Gym](/gym/reading) và thử ghi một cụm bằng chứng cho mỗi câu hỏi suy luận.",
            "[Cách làm Gapped Text trong đề Chuyên Anh và HSG](/wiki/cach-lam-gapped-text) giúp luyện thêm cách đọc quan hệ giữa các câu.",
            "[Xem hướng dẫn Reading thi HSG tiếng Anh](/wiki/cach-lam-reading-thi-hsg-tieng-anh) để ôn cách tìm dẫn chứng ở các dạng khác."
          ]
        }
      ]
    }
  ]
};

export const opinionEssayGuide: WikiArticle = {
  title: "Cách viết Agree or Disagree Essay: Từ lập trường đến bài mẫu",
  seoTitle: "Cách viết Agree or Disagree Essay: Dàn ý và bài mẫu",
  description: "Học cách viết Agree or Disagree Essay cho đề Chuyên Anh, HSG: chọn lập trường, triển khai luận điểm, phản biện và phân tích bài mẫu về generation gap.",
  slug: "cach-viet-agree-or-disagree-essay",
  category: "writing",
  level: "THCS và THPT",
  author: "Englishphile",
  readingTime: "7 phút",
  publishedAt: studyGuidesDate,
  sections: [
    {
      id: "intro",
      blocks: [
        {
          type: "paragraph",
          text: "Với đề *Schools should make community service compulsory for all students. To what extent do you agree or disagree?*, một bài chỉ liệt kê lợi ích của hoạt động tình nguyện vẫn bỏ sót phần quan trọng nhất. Đề hỏi liệu trường có nên **bắt buộc tất cả** học sinh tham gia. Luận điểm phải giải thích tác động của việc bắt buộc, chẳng hạn ai có thể gặp khó khăn và trường có thể hỗ trợ họ ra sao.",
          englishExamples: true
        }
      ]
    },
    {
      id: "cach-doc-de-agree-or-disagree",
      heading: "Cách đọc đề Agree or Disagree",
      blocks: [
        {
          type: "paragraph",
          text: "Gạch chân chủ thể, hành động được đề xuất và từ giới hạn như *all*, *mainly*, *always*, *only* hoặc *compulsory*. Sau đó viết một câu trả lời trực tiếp để kiểm tra mình đã trả lời đúng phạm vi.",
          englishExamples: true
        },
        {
          type: "table",
          headers: [
            "Lập trường",
            "Điều cần thể hiện",
            "Ví dụ ngắn"
          ],
          rows: [
            [
              "**Đồng ý**",
              "Nêu vì sao đề xuất hợp lý trong phạm vi đề hỏi.",
              "*I agree that schools should require a short period of community service, provided they offer accessible placements.*"
            ],
            [
              "**Không đồng ý**",
              "Chỉ rõ điểm bạn bác bỏ và lý do.",
              "*I disagree with making service compulsory for every student because equal hours can create unequal burdens.*"
            ],
            [
              "**Đồng ý một phần**",
              "Nêu rõ phần nào đúng, trong điều kiện nào, rồi giữ giới hạn đó đến hết bài.",
              "*I support a service requirement during school hours, but students should be free to choose how they meet it.*"
            ]
          ]
        },
        {
          type: "paragraph",
          text: "Câu viết cần trung thành với mức độ đồng ý. Nếu thân bài lập luận rằng quy định chỉ hợp lý khi trường cung cấp chỗ tham gia phù hợp thì kết luận cũng phải giữ điều kiện ấy."
        }
      ]
    },
    {
      id: "dan-y-agree-or-disagree-essay",
      heading: "Dàn ý Agree or Disagree Essay",
      blocks: [
        {
          type: "list",
          ordered: false,
          items: [
            "**Mở bài:** Tóm tắt chính xác nhận định và trả lời trực tiếp câu hỏi. Với đề ngắn, hai câu thường đủ để làm rõ vấn đề và lập trường.",
            "**Thân bài 1:** Nêu lý do có sức nặng nhất, giải thích cơ chế, đưa ví dụ cụ thể rồi liên hệ lại với đề.",
            "**Thân bài 2:** Phát triển một lý do khác hoặc thừa nhận ý phản đối đáng kể và giải thích vì sao lập trường của bạn vẫn đứng vững.",
            "**Kết bài:** Khẳng định lại lập trường và giữ những giới hạn đã nêu. Dùng số từ và cấu trúc phù hợp với chỉ dẫn đề thi."
          ]
        }
      ]
    },
    {
      id: "phat-trien-luan-diem-bang-co-che",
      heading: "Phát triển luận điểm bằng cơ chế",
      blocks: [
        {
          type: "paragraph",
          text: "Luận điểm *Technology creates misunderstandings between generations* mới cho người đọc biết bạn nghĩ gì. Để giải thích, hãy chỉ ra **việc gì xảy ra, vì sao nó xảy ra và ảnh hưởng đến ai**.",
          englishExamples: true
        },
        {
          type: "quote",
          lang: "en",
          text: "A brief voice message can sound warm to someone who records them every day. A relative who expects important matters to be discussed face to face may hear the same message as a sign that the speaker is rushing through the conversation."
        },
        {
          type: "paragraph",
          text: "Ví dụ đưa ra hai cách diễn giải của **cùng một hành động**. Bạn có thể dùng nó để lập luận rằng công nghệ làm lộ sự khác biệt về chuẩn giao tiếp. Muốn khẳng định công nghệ là nguyên nhân *chính*, bạn còn phải so vai trò của nó với các nguyên nhân khác.",
          englishExamples: true
        }
      ]
    },
    {
      id: "bai-mau-agree-or-disagree-ve-generation-gap",
      heading: "Bài mẫu Agree or Disagree về generation gap",
      blocks: [
        {
          type: "paragraph",
          text: "**Đề:** *Technology is the main cause of misunderstandings between generations. To what extent do you agree or disagree?*",
          englishExamples: true
        },
        {
          type: "paragraph",
          text: "**Ý chính:** Công nghệ có thể làm hiểu lầm dễ xảy ra hơn. Người viết không đồng ý rằng đây là nguyên nhân chính, vì kỳ vọng khác nhau về sự tôn trọng và quyền tự quyết vẫn gây mâu thuẫn trong những cuộc nói chuyện trực tiếp.",
          englishExamples: true
        },
        {
          type: "disclosure",
          text: "Đọc bài mẫu và phân tích",
          blocks: [
            {
              type: "paragraph",
              text: "Digital communication can make disagreements between generations more visible. However, I disagree that technology is their main cause. In many families, misunderstandings arise because people attach different meanings to respect and independence, even when they are talking face to face.",
              lang: "en"
            },
            {
              type: "paragraph",
              text: "Technology does contribute to some disputes because it changes the signals people use to judge each other’s intentions. A teenager who sends a short reply may believe that a quick acknowledgement is considerate. An older relative might read the same reply as dismissive, especially if they expect a longer answer to a serious question. The medium leaves little room for tone, so each person fills in what is missing using their own expectations. A phone call might prevent that particular misunderstanding.",
              lang: "en"
            },
            {
              type: "paragraph",
              text: "Other disagreements, however, survive a change of medium. Consider a student who wants to choose a university subject without parental approval. A parent may view repeated advice as a way of protecting the student from an expensive mistake, while the student experiences it as a refusal to trust their judgement. A face-to-face conversation can clarify each person’s motives, but the dispute will persist if neither side recognises that they disagree about who should make the decision. In this case, the source of tension is the boundary between guidance and control.",
              lang: "en"
            },
            {
              type: "paragraph",
              text: "Technology can therefore intensify misunderstandings, but it does not explain many of the conflicts families find hardest to resolve. Those often require people to discuss what they expect from each other and who gets to make a particular decision.",
              lang: "en"
            },
            {
              type: "paragraph",
              text: "**Thân bài 1** nhượng bộ một phần, giải thích việc thiếu giọng điệu có thể dẫn đến hai cách hiểu khác nhau. Câu cuối giới hạn nhận định vào tình huống cụ thể đó.",
              englishExamples: true
            },
            {
              type: "paragraph",
              text: "**Thân bài 2** đặt cùng vấn đề vào cuộc trò chuyện trực tiếp. Ví dụ chọn ngành cho thấy mâu thuẫn có thể tồn tại ngay cả khi hai bên đã hiểu động cơ của nhau. Điều đó giúp trả lời đúng từ *main* trong đề.",
              englishExamples: true
            }
          ]
        }
      ]
    },
    {
      id: "cum-tu-dung-duoc-khi-viet-agree-or-disagree",
      heading: "Cụm từ dùng được khi viết Agree or Disagree",
      blocks: [
        {
          type: "table",
          headers: [
            "Cụm",
            "Dùng khi cần"
          ],
          rows: [
            [
              "*be a contributing factor*",
              "Thừa nhận một yếu tố có tác động và đặt nó cạnh các nguyên nhân khác."
            ],
            [
              "*interpret X as Y*",
              "Chỉ cách một người hiểu hành động của người khác."
            ],
            [
              "*place a disproportionate burden on*",
              "Giải thích vì sao cùng một chính sách ảnh hưởng nặng hơn đến một nhóm."
            ],
            [
              "*depend on whether …*",
              "Nêu điều kiện cụ thể quyết định hiệu quả của đề xuất."
            ],
            [
              "*the distinction between X and Y*",
              "Làm rõ hai khái niệm dễ bị đánh đồng, như *guidance* và *control*."
            ]
          ]
        }
      ]
    },
    {
      id: "bai-luyen-lap-dan-y",
      heading: "Bài luyện lập dàn ý",
      blocks: [
        {
          type: "paragraph",
          text: "**A.** *Schools should ban students from using smartphones throughout the school day. To what extent do you agree or disagree?*\nViết một câu lập trường và hai câu chủ đề. Giải thích vì sao từ *throughout* ảnh hưởng đến lập luận.",
          englishExamples: true,
          preserveLines: true
        },
        {
          type: "paragraph",
          text: "**B.** *Young people should always follow their parents’ advice when choosing a career. To what extent do you agree or disagree?*\nViết khoảng 90–120 từ cho một đoạn thân bài. Đưa vào một tình huống cụ thể cho thấy hệ quả của việc biến lời khuyên thành yêu cầu.",
          englishExamples: true,
          preserveLines: true
        },
        {
          type: "disclosure",
          text: "Xem hướng triển khai",
          blocks: [
            {
              type: "paragraph",
              text: "**A.** Một hướng là ủng hộ việc giữ điện thoại ngoài tầm với trong tiết học, đồng thời cho phép sử dụng ở thời điểm và khu vực được quy định. Thân bài 1 giải thích cách thông báo làm gián đoạn tập trung trong giờ giảng. Thân bài 2 phân tích trường hợp học sinh cần liên lạc khi lịch đón thay đổi. Từ *throughout* áp dụng cả ngoài tiết học, nên bài phải xem có cần cùng một mức hạn chế ở hai tình huống hay không.",
              englishExamples: true
            },
            {
              type: "paragraph",
              text: "**B.** Có thể thừa nhận cha mẹ hiểu rủi ro tài chính của một số lựa chọn. Sau đó đặt tình huống một học sinh đang cân nhắc ngành mà gia đình chưa quen, nhưng có thể thử qua khóa học hoặc buổi trải nghiệm trước khi nộp đơn. Nếu người học buộc phải làm theo ngay, họ mất cơ hội kiểm tra điểm mạnh của mình. Một quyết định có căn cứ có thể kết hợp lời khuyên của gia đình với thông tin về chương trình và trải nghiệm thực tế.",
              englishExamples: true
            }
          ]
        }
      ]
    },
    {
      id: "luyen-tiep-tren-englishphile",
      heading: "Luyện tiếp trên Englishphile",
      blocks: [
        {
          type: "list",
          ordered: false,
          items: [
            "[Làm bài trong Gym Writing](/gym/writing) và so câu thesis với các câu chủ đề trước khi viết.",
            "[Xem cách viết Letter trong đề HSG THCS](/wiki/cach-viet-letter-hsg-thcs) khi cần luyện thêm cách đọc đối tượng và mục đích của một đề viết."
          ]
        }
      ]
    }
  ]
};
