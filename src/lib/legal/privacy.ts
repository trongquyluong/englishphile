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
          "text": "Bạn có thể để trống các trường tùy chọn. Một số chức năng cần thông tin thiết yếu để đăng nhập, lưu bài hoặc phản hồi yêu cầu. Khi pháp luật yêu cầu sự đồng ý cho một mục đích xử lý, bạn có quyền đồng ý, từ chối hoặc rút lại sự đồng ý. Englishphile không bán dữ liệu cá nhân."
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
            "**Vercel** vận hành website và các chức năng máy chủ. **Neon** lưu cơ sở dữ liệu PostgreSQL của Englishphile. Cơ sở dữ liệu chính đặt tại AWS Singapore. Dữ liệu thu thập tại Việt Nam có thể được lưu hoặc xử lý ngoài Việt Nam. Email, thống kê truy cập và chấm AI được xử lý qua các nhà cung cấp tương ứng.",
            "**Resend**, khi luồng email được bật, nhận địa chỉ và dữ liệu cần thiết để gửi thư xác minh hoặc đặt lại mật khẩu.",
            "**Cloudflare Workers AI** nhận dữ liệu cần thiết khi hệ thống thực hiện yêu cầu nhận xét Writing. Tùy tính năng, dữ liệu có thể gồm đề, bài viết và tiêu chí chấm. Englishphile khuyến nghị bạn không đưa dữ liệu cá nhân không cần thiết vào bài viết, ví dụ tên thật, số điện thoại, thông tin trường lớp hoặc thông tin riêng của người khác.",
            "**Người được phân quyền** có thể truy cập dữ liệu cần cho vận hành, hỗ trợ và xử lý sự cố. Việc chia sẻ theo yêu cầu của cơ quan có thẩm quyền được xử lý theo căn cứ pháp luật áp dụng."
          ]
        },
        {
          "type": "paragraph",
          "text": "Bài làm thuộc lịch sử tài khoản tương ứng. Bảng xếp hạng công khai hiển thị thứ hạng, điểm, thời gian và trạng thái nộp bài. Nếu bạn chọn biệt danh trên bảng xếp hạng trong hồ sơ, khách truy cập sẽ thấy biệt danh đó cả ở các lượt đã nộp. Nếu để trống hoặc xóa biệt danh, bảng hiện Học viên ẩn danh. Họ tên, tên người dùng, email và câu trả lời không được lấy từ hồ sơ để hiển thị ở đây."
        }
      ]
    },
    {
      "id": "xu-ly-writing",
      "title": "Xử lý bài Writing",
      "blocks": [
        {
          "type": "paragraph",
          "text": "Khi tính năng nhận xét tự động được sử dụng, Englishphile gửi đề bài, phần bài viết cần chấm và thông tin chấm liên quan đến Cloudflare Workers AI để tạo phản hồi học tập. Bản nháp chỉ lưu trên thiết bị không đi qua khâu này."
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
          "text": "Englishphile dùng Vercel Web Analytics để hiểu cách các trang công khai được sử dụng. Công cụ này không dùng cookie. Englishphile giới hạn sự kiện ở các đường dẫn công khai đã chọn, bỏ chuỗi truy vấn và đoạn neo. Các thống kê học tập trong tài khoản được xử lý riêng để bạn xem tiến độ."
        }
      ]
    },
    {
      "id": "tre-em",
      "title": "Dữ liệu của trẻ em",
      "blocks": [
        {
          "type": "paragraph",
          "text": "Cha mẹ hoặc người đại diện theo pháp luật có thể liên hệ Englishphile trước khi trẻ dưới 16 tuổi tạo tài khoản, hoặc thay mặt trẻ thực hiện quyền về dữ liệu theo quy định. Khi gửi yêu cầu cho trẻ, hãy ghi email của tài khoản, quan hệ đại diện và nội dung cần xử lý. Nếu thông tin riêng tư của trẻ xuất hiện trên bảng xếp hạng hoặc nơi công khai khác, hãy gửi liên kết để được kiểm tra và xử lý. Việc công bố hoặc tiết lộ thông tin về đời sống riêng tư hoặc bí mật cá nhân của trẻ từ đủ 7 tuổi cần sự đồng ý của trẻ và người đại diện theo quy định."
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
            "**Tài khoản và lịch sử học:** Được lưu khi cần để duy trì tài khoản, cung cấp lịch sử và giải quyết yêu cầu hỗ trợ. Bạn có thể yêu cầu xóa. Một phần dữ liệu có thể cần giữ lại theo nghĩa vụ pháp lý hoặc để xử lý yêu cầu đang mở.",
            "**Phiên đăng nhập, nhật ký kỹ thuật và bản sao lưu:** Phiên đăng nhập hết hạn sau tối đa 14 ngày kể từ lúc cấp. Thời gian giữ nhật ký và bản sao lưu phụ thuộc vào mục đích bảo mật, xử lý sự cố và cấu hình từng dịch vụ. Bản sao lưu có thể tồn tại đến hết vòng đời sao lưu sau khi dữ liệu được xóa khỏi hệ thống đang vận hành.",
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
          "text": "Nếu có thể, hãy gửi từ email đăng ký và nêu dữ liệu bạn muốn xem, sửa hoặc xóa. Nếu gửi thay, hãy ghi email tài khoản và quan hệ đại diện. Người điều hành sẽ xác nhận thông tin cần thiết trước khi cung cấp dữ liệu hoặc xử lý yêu cầu, rồi phản hồi qua kênh đã xác minh. Hãy chờ hướng dẫn trước khi gửi giấy tờ xác minh và giữ kín mật khẩu, mã xác minh. Bạn có thể tự sửa thông tin hồ sơ và xóa biệt danh công khai ở [Hồ sơ học viên](/profile)."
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
