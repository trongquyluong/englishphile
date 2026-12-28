type WikiImage = { src: string; alt: string };

type WikiArticleImages = {
  cover: WikiImage;
  originalSize?: true;
  inline: WikiImage & {
    caption: string;
    afterSectionId: string;
    dimensions?: { width: number; height: number };
  };
};

export const wikiImageDimensions = { width: 1344, height: 756 } as const;

export const wikiArticleImages: Readonly<Partial<Record<string, WikiArticleImages>>> = {
  "cach-lam-word-formation": {
    cover: {
      src: "/images/wiki/cach-lam-word-formation/cover.jpg",
      alt: "Cách làm Word Formation thi Chuyên Anh và HSG với ví dụ biến đổi từ gốc RELY",
    },
    inline: {
      src: "/images/wiki/cach-lam-word-formation/quy-trinh-4-buoc.jpg",
      alt: "Sơ đồ quy trình 4 bước làm bài Word Formation trong đề thi Chuyên Anh và HSG",
      caption: "Quy trình 4 bước xử lý nhanh câu hỏi Word Formation từ khoanh cấu trúc đến rà lại toàn đoạn.",
      afterSectionId: "khoanh-cau-truc",
    },
  },
  "cach-lam-gapped-text": {
    cover: {
      src: "/images/wiki/cach-lam-gapped-text/cover.jpg",
      alt: "Cách làm dạng bài Gapped Text điền câu và đoạn văn trong đề thi Chuyên Anh và HSG",
    },
    inline: {
      src: "/images/wiki/cach-lam-gapped-text/quy-trinh-5-buoc.jpg",
      alt: "Infographic 5 bước làm bài Gapped Text: đọc lướt, đọc hai phía ô trống, gạch dấu hiệu nối, điền ô rõ trước và rà lại",
      caption: "Năm bước làm Gapped Text giúp lần theo mạch lập luận và tránh bẫy phương án nhiễu.",
      afterSectionId: "nam-buoc-lam-bai",
    },
  },
  "cach-lam-phrasal-verbs-thi-chuyen-anh-hsg": {
    cover: {
      src: "/images/wiki/cach-lam-phrasal-verbs-thi-chuyen-anh-hsg/cover.jpg",
      alt: "Cách làm bài Phrasal Verbs thi Chuyên Anh và HSG phân biệt put off và call off",
    },
    inline: {
      src: "/images/wiki/cach-lam-phrasal-verbs-thi-chuyen-anh-hsg/vi-tri-tan-ngu.jpg",
      alt: "Sơ đồ phân biệt vị trí tân ngữ trong Phrasal Verbs tách được, không tách và cụm 3 từ",
      caption: "Quy tắc đặt vị trí tân ngữ với ba nhóm phrasal verbs phổ biến trong đề thi.",
      afterSectionId: "phrasal-verbs-la-gi",
    },
  },
  "cach-lam-cloze-test-open-cloze-guided-cloze": {
    cover: {
      src: "/images/wiki/cach-lam-cloze-test-open-cloze-guided-cloze/cover.jpg",
      alt: "Cách làm Cloze Test thi HSG và Chuyên Anh phân biệt Open Cloze và Guided Cloze",
    },
    inline: {
      src: "/images/wiki/cach-lam-cloze-test-open-cloze-guided-cloze/quy-trinh-4-buoc.jpg",
      alt: "Quy trình 4 bước xử lý ô trống dạng Open Cloze và Guided Cloze",
      caption: "Bốn bước xử lý một ô trống Cloze Test để khớp cả cấu trúc lẫn sắc thái ngữ cảnh.",
      afterSectionId: "quy-trinh-bon-buoc-khi-gap-mot-cho-trong",
    },
  },
  "cach-lam-reading-thi-hsg-tieng-anh": {
    cover: {
      src: "/images/wiki/cach-lam-reading-thi-hsg-tieng-anh/cover.jpg",
      alt: "Cách làm bài đọc hiểu Reading trong đề thi HSG tiếng Anh và Chuyên Anh",
    },
    inline: {
      src: "/images/wiki/cach-lam-reading-thi-hsg-tieng-anh/chien-thuat-doc-3-luot.jpg",
      alt: "Infographic chiến thuật đọc bài Reading HSG theo 3 lượt: đọc lướt, tìm dẫn chứng và đối chiếu loại bẫy",
      caption: "Chiến thuật đọc ba lượt giúp định vị dẫn chứng nhanh và tránh bẫy suy diễn quá lời tác giả.",
      afterSectionId: "doc-bai-theo-ba-luot",
    },
  },
  "cach-viet-letter-hsg-thcs": {
    cover: {
      src: "/images/wiki/cach-viet-letter-hsg-thcs/cover.jpg",
      alt: "Cách viết Letter thi HSG tiếng Anh THCS kèm dàn ý và bài mẫu",
    },
    inline: {
      src: "/images/wiki/cach-viet-letter-hsg-thcs/chon-giong-thu-va-xung-ho.jpg",
      alt: "Sơ đồ chọn giọng thư thân mật, trang trọng biết tên và trang trọng chưa biết tên khi viết Letter tiếng Anh",
      caption: "Cách chọn lời mở thư và kết thư chuẩn theo từng đối tượng người nhận.",
      afterSectionId: "chon-cach-xung-ho-va-giong-thu",
    },
  },
  "12-thi-tieng-anh-nang-cao": {
    cover: {
      src: "/images/wiki/12-thi-tieng-anh-nang-cao/cover.jpg",
      alt: "12 thì trong tiếng Anh nâng cao chọn thì theo mốc thời gian và ngữ cảnh",
    },
    inline: {
      src: "/images/wiki/12-thi-tieng-anh-nang-cao/ban-do-cong-thuc-12-thi.jpg",
      alt: "Bản đồ công thức 12 thì trong tiếng Anh chia theo Quá khứ, Hiện tại và Tương lai",
      caption: "Hệ thống công thức 12 thì tiếng Anh theo ba trục Quá khứ, Hiện tại và Tương lai.",
      afterSectionId: "bang-12-thi",
    },
  },
  "cach-lam-cau-hoi-suy-luan-reading": {
    cover: {
      src: "/images/wiki/cach-lam-cau-hoi-suy-luan-reading/cover.jpg",
      alt: "Cách làm câu hỏi suy luận Inference trong Reading lọc dẫn chứng và tránh bẫy suy diễn",
    },
    inline: {
      src: "/images/wiki/cach-lam-cau-hoi-suy-luan-reading/4-buoc-xu-ly-suy-luan.jpg",
      alt: "Infographic quy trình 4 bước làm câu hỏi suy luận Reading: định vị dẫn chứng, soi từ chỉ mức độ, tự rút kết luận và loại bẫy suy diễn",
      caption: "Quy trình 4 bước xử lý câu hỏi suy luận (Inference) bám sát dẫn chứng và tránh bẫy suy diễn.",
      afterSectionId: "cach-lam-cau-hoi-suy-luan-trong-bon-buoc",
      dimensions: { width: 2688, height: 1512 },
    },
  },
  "cach-viet-agree-or-disagree-essay": {
    cover: {
      src: "/images/wiki/cach-viet-agree-or-disagree-essay/cover.jpg",
      alt: "Cách viết Agree or Disagree Essay với lập luận sắc bén và dàn ý 4 đoạn chuẩn",
    },
    inline: {
      src: "/images/wiki/cach-viet-agree-or-disagree-essay/dan-y-4-doan-essay.jpg",
      alt: "Sơ đồ dàn ý 4 đoạn cho bài viết Agree or Disagree Essay: Mở bài, Thân bài 1, Thân bài 2 và Kết bài",
      caption: "Cấu trúc 4 đoạn chuẩn giúp bài Agree or Disagree Essay mạch lạc và rõ lập trường.",
      afterSectionId: "dan-y-agree-or-disagree-essay",
    },
  },
  "dao-ngu-trong-tieng-anh": {
    cover: {
      src: "/images/wiki/dao-ngu-trong-tieng-anh/cover.jpg",
      alt: "Đảo ngữ trong tiếng Anh với công thức chuẩn Negative Adv + Aux + S + V",
    },
    inline: {
      src: "/images/wiki/dao-ngu-trong-tieng-anh/4-nhom-dao-ngu.jpg",
      alt: "Infographic 4 nhóm đảo ngữ thường gặp trong đề thi Chuyên Anh và HSG",
      caption: "Bốn nhóm cấu trúc đảo ngữ xuất hiện thường xuyên nhất trong đề Chuyên Anh và HSG.",
      afterSectionId: "bang-cong-thuc-dao-ngu-thuong-gap",
    },
  },
  "cach-viet-doan-van-tieng-anh": {
    originalSize: true,
    cover: {
      src: "/images/wiki/cach-viet-doan-van-tieng-anh/cover.jpg",
      alt: "Cách viết đoạn văn tiếng Anh: Topic sentence và phát triển ý",
    },
    inline: {
      src: "/images/wiki/cach-viet-doan-van-tieng-anh/cau-truc-doan-van-tieng-anh.jpg",
      alt: "Sơ đồ cấu trúc một đoạn văn tiếng Anh chuẩn gồm 4 bước: Topic Sentence, Explanation, Concrete Example và Concluding Link",
      caption: "Sơ đồ 4 bước phát triển một đoạn văn tiếng Anh chuẩn 120–150 từ.",
      afterSectionId: "cau-truc-mot-doan-van-tieng-anh",
    },
  },
  "cach-viet-discussion-essay": {
    originalSize: true,
    cover: {
      src: "/images/wiki/cach-viet-discussion-essay/cover.jpg",
      alt: "Cách viết Discussion Essay: Discuss Both Views and Give Your Opinion",
    },
    inline: {
      src: "/images/wiki/cach-viet-discussion-essay/dan-y-discussion-essay-4-phan.jpg",
      alt: "Sơ đồ dàn ý 4 phần của Discussion Essay: Mở bài, Thân bài 1, Thân bài 2 và Kết bài",
      caption: "Dàn ý 4 phần giúp phân tích cân bằng hai quan điểm và giữ lập trường nhất quán.",
      afterSectionId: "dan-y-discussion-essay",
    },
  },
  "cach-viet-summary-tieng-anh": {
    originalSize: true,
    cover: {
      src: "/images/wiki/cach-viet-summary-tieng-anh/cover.jpg",
      alt: "Cách viết Summary tiếng Anh: Chọn ý chính và tóm tắt đúng nghĩa",
    },
    inline: {
      src: "/images/wiki/cach-viet-summary-tieng-anh/quy-trinh-viet-summary-4-buoc.jpg",
      alt: "Quy trình viết Summary tiếng Anh trong 4 bước: đọc phân vai, ghi cụm từ ngắn, gộp chi tiết song song, giữ mạch và số từ",
      caption: "Quy trình 4 bước viết Summary tiếng Anh 75–90 từ không chép nguyên văn bản gốc.",
      afterSectionId: "cach-viet-summary-trong-bon-buoc",
    },
  },
  "cach-viet-problem-solution-essay": {
    originalSize: true,
    cover: {
      src: "/images/wiki/cach-viet-problem-solution-essay/cover.jpg",
      alt: "Cách viết Problem–Solution Essay: Phân tích vấn đề và chọn giải pháp",
    },
    inline: {
      src: "/images/wiki/cach-viet-problem-solution-essay/ghep-nguyen-nhan-va-giai-phap.jpg",
      alt: "Sơ đồ phân tách Hiện tượng, Nguyên nhân, Hệ quả và 4 câu hỏi chọn giải pháp trong Problem-Solution Essay",
      caption: "Tách rõ hiện tượng – nguyên nhân – hệ quả rồi kiểm tra giải pháp qua 4 câu hỏi trọng tâm.",
      afterSectionId: "cach-ghep-nguyen-nhan-voi-giai-phap",
    },
  },
  "cach-lam-bai-viet-lai-cau-tieng-anh": {
    originalSize: true,
    cover: {
      src: "/images/wiki/cach-lam-bai-viet-lai-cau-tieng-anh/cover.jpg",
      alt: "Cách làm bài viết lại câu tiếng Anh: Giữ đúng nghĩa, chuẩn cấu trúc",
    },
    inline: {
      src: "/images/wiki/cach-lam-bai-viet-lai-cau-tieng-anh/quy-trinh-viet-lai-cau-5-buoc.jpg",
      alt: "Quy trình 5 bước làm bài viết lại câu tiếng Anh và 4 mã tự chữa lỗi N, K, T, F",
      caption: "Quy trình 5 bước làm bài Sentence Transformation kèm hệ thống 4 mã lỗi N–K–T–F.",
      afterSectionId: "quy-trinh-lam-bai-trong-nam-buoc",
    },
  },
};
