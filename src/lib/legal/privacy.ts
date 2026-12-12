import type { LegalDocument } from "./types";

export const privacyDocument: LegalDocument = {
  "title": "Chính sách quyền riêng tư",
  "intro": [
    "Englishphile là website luyện thi Chuyên Anh và học sinh giỏi. Trang này giải thích dữ liệu nào được xử lý khi bạn truy cập, tạo tài khoản hoặc làm bài, ai có thể nhận dữ liệu và cách bạn hoặc người đại diện yêu cầu hỗ trợ."
  ],
  "sections": [
    {
      "id": "du-lieu-va-muc-dich",
      "title": "Dữ liệu và mục đích sử dụng",
      "blocks": [
        {
          "type": "table",
          "headers": [
            "Khi bạn",
            "Dữ liệu liên quan",
            "Dùng để"
          ],
          "rows": [
            [
              "Tạo hoặc sử dụng tài khoản",
              "Email, thông tin đăng nhập, tên hiển thị và thông tin hồ sơ bạn chọn điền như trường hoặc tỉnh/thành nếu biểu mẫu có các mục này",
              "Tạo và bảo vệ tài khoản, xác minh email, khôi phục quyền truy cập và hiển thị hồ sơ"
            ],
            [
              "Luyện trong Gym, làm Contests hoặc kiểm tra đầu vào",
              "Lựa chọn, câu trả lời, bài viết, bản nháp đã lưu trên máy chủ, thời điểm bắt đầu và nộp, bài đã làm, điểm và phản hồi",
              "Cho bạn tiếp tục làm bài, chấm điểm, xem lại, theo dõi tiến độ và nhận gợi ý luyện tập"
            ],
            [
              "Mở bài từ vựng hoặc dùng tính năng ôn lại",
              "Tiến độ, mục đã học hoặc cần ôn, lịch sử tương tác liên quan",
              "Duy trì lịch ôn tập và hiển thị phần cần học tiếp"
            ],
            [
              "Dùng tính năng nhận xét Writing tự động",
              "Đề bài, bài viết và thông tin chấm cần thiết như tiêu chí và mã đề theo luồng đang bật",
              "Tạo nhận xét hoặc điểm tham khảo cho bài đã gửi chấm"
            ],
            [
              "Gửi báo lỗi hoặc yêu cầu hỗ trợ",
              "Nội dung bạn gửi, địa chỉ liên hệ và thông tin xác minh cần thiết",
              "Trả lời yêu cầu, xử lý lỗi hoặc xác minh quyền đối với tài khoản"
            ],
            [
              "Truy cập website",
              "Dữ liệu vận hành và bảo mật như thời điểm yêu cầu, thông tin thiết bị hoặc trình duyệt, dữ liệu mạng và thông tin lỗi trong phạm vi hệ thống ghi nhận",
              "Phục vụ trang, quản lý phiên, phát hiện lạm dụng, sửa lỗi và đo mức sử dụng"
            ]
          ]
        },
        {
          "type": "paragraph",
          "text": "Các trường được đánh dấu tùy chọn có thể để trống. Englishphile dùng thông tin thiết yếu để duy trì phiên đăng nhập và hồ sơ học tập. Quyền đối với dữ liệu và cách gửi yêu cầu được nêu ở phần bên dưới."
        }
      ]
    },
    {
      "id": "ben-nhan",
      "title": "Ai có thể nhận dữ liệu",
      "blocks": [
        {
          "type": "list",
          "items": [
            "**Vercel** vận hành website và các chức năng máy chủ. **Neon** lưu cơ sở dữ liệu PostgreSQL của Englishphile. Cơ sở dữ liệu chính đang ở AWS Singapore. Hoạt động lưu trữ hoặc xử lý ở nước ngoài có thể áp dụng khi người dùng truy cập từ Việt Nam. Region của cơ sở dữ liệu mô tả riêng phần PostgreSQL. Những dịch vụ như gửi email, phân tích lưu lượng và chấm AI có phạm vi xử lý theo dịch vụ tương ứng.",
            "**Resend**, khi luồng email được bật, nhận địa chỉ và dữ liệu cần thiết để gửi thư xác minh hoặc đặt lại mật khẩu.",
            "**Cloudflare Workers AI** nhận dữ liệu cần thiết khi hệ thống thực hiện yêu cầu nhận xét Writing. Tùy tính năng, dữ liệu có thể gồm đề, bài viết và tiêu chí chấm. Bạn nên tránh đưa tên thật, số điện thoại, thông tin trường lớp hoặc thông tin riêng của người khác vào bài viết nếu đề không cần các chi tiết đó.",
            "**Người được phân quyền** có thể truy cập dữ liệu cần cho vận hành, hỗ trợ và xử lý sự cố. Việc chia sẻ theo yêu cầu của cơ quan có thẩm quyền được xử lý theo căn cứ pháp luật áp dụng."
          ]
        },
        {
          "type": "paragraph",
          "text": "Bài làm thuộc lịch sử tài khoản tương ứng. Bảng xếp hạng của Contest có thể hiển thị tên hiển thị và kết quả thi. Email không xuất hiện trong bảng xếp hạng."
        }
      ]
    },
    {
      "id": "cookie-va-do-luong",
      "title": "Cookie, bản nháp và đo lường",
      "blocks": [
        {
          "type": "paragraph",
          "text": "Englishphile dùng cookie hoặc dữ liệu phiên để giữ đăng nhập và bảo vệ tài khoản. Trình duyệt có thể giữ tùy chọn giao diện và một số bản nháp tại thiết bị. Bản nháp trong trình duyệt có thể không đi cùng bạn sang thiết bị khác và có thể mất nếu bạn xóa dữ liệu trình duyệt. Nếu có tài khoản trên máy dùng chung, hãy đăng xuất sau khi học."
        },
        {
          "type": "paragraph",
          "text": "Khi bật Vercel Web Analytics, Englishphile dùng số liệu truy cập để hiểu cách các trang công khai được sử dụng. Vercel Web Analytics không dùng cookie. Englishphile chỉ gửi sự kiện cho các đường dẫn công khai đã chọn và bỏ tham số tìm kiếm cùng đoạn neo."
        }
      ]
    },
    {
      "id": "tre-em",
      "title": "Dữ liệu của trẻ em",
      "blocks": [
        {
          "type": "paragraph",
          "text": "Học sinh và cha mẹ hoặc người đại diện theo pháp luật có thể liên hệ Englishphile trước khi tạo hoặc sử dụng tài khoản để hỏi về dữ liệu trẻ em. Người đại diện có thể thực hiện quyền về dữ liệu thay trẻ theo quy định áp dụng. Nếu có tính năng công bố hoặc tiết lộ thông tin về đời sống riêng tư hoặc bí mật cá nhân của trẻ em từ đủ 7 tuổi, việc đó cần sự đồng ý của trẻ và người đại diện theo quy định.."
        }
      ]
    },
    {
      "id": "luu-tru-va-bao-ve",
      "title": "Lưu trữ, xóa và bảo vệ dữ liệu",
      "blocks": [
        {
          "type": "list",
          "items": [
            "**Tài khoản và lịch sử học:** Lưu để vận hành tài khoản và cho bạn xem lại tiến độ..",
            "**Log kỹ thuật, token và bản sao lưu:** Lưu theo lịch hết hạn của hệ thống và nhà cung cấp tương ứng. Khi xóa dữ liệu vận hành, bản sao lưu có thể tồn tại đến hết vòng đời sao lưu và chỉ được sử dụng theo quy trình phục hồi..",
            "**Bản ghi Nói thử nghiệm:** Nếu tính năng được bật cho tài khoản và bạn chọn lưu, bản ghi được dùng để chấm nhiệm vụ. Bản ghi hết quyền truy cập sau 30 ngày."
          ]
        },
        {
          "type": "paragraph",
          "text": "Englishphile dùng các biện pháp bảo vệ phù hợp với dữ liệu và tính năng, gồm giới hạn truy cập theo quyền và giới hạn phiên đăng nhập. Nếu nghi ngờ tài khoản bị truy cập trái phép hoặc phát hiện thông tin riêng tư xuất hiện sai chỗ, hãy liên hệ sớm để được hỗ trợ."
        }
      ]
    },
    {
      "id": "quyen-du-lieu",
      "title": "Quyền và cách gửi yêu cầu",
      "blocks": [
        {
          "type": "paragraph",
          "text": "Bạn hoặc người đại diện có thể gửi yêu cầu qua [Liên hệ Englishphile](/contact) để hỏi về xử lý dữ liệu, xem hoặc nhận dữ liệu, chỉnh sửa, yêu cầu xóa, hạn chế hoặc phản đối xử lý, hoặc rút lại sự đồng ý trong phạm vi áp dụng. Các quyền khiếu nại, tố cáo, khởi kiện và yêu cầu bồi thường được thực hiện theo pháp luật."
        },
        {
          "type": "paragraph",
          "text": "Khi gửi yêu cầu, hãy ghi email tài khoản và nội dung cần hỗ trợ. Nếu thay mặt trẻ, nêu quan hệ đại diện để được hướng dẫn xác minh. Chỉ cung cấp thông tin xác minh được yêu cầu qua kênh phù hợp. Englishphile xử lý yêu cầu theo thủ tục và thời hạn áp dụng. Nếu cần giữ lại một phần dữ liệu theo quy định, hoặc cần bổ sung thông tin để xử lý, Englishphile sẽ giải thích qua kênh liên hệ."
        }
      ]
    },
    {
      "id": "cap-nhat",
      "title": "Cập nhật chính sách",
      "blocks": [
        {
          "type": "paragraph",
          "text": "Ngày có hiệu lực hiển thị ở đầu trang. Khi thay đổi ảnh hưởng đáng kể đến dữ liệu hoặc lựa chọn của bạn, Englishphile sẽ thông báo qua kênh phù hợp và xin lại sự đồng ý nếu pháp luật yêu cầu."
        }
      ]
    }
  ]
};
