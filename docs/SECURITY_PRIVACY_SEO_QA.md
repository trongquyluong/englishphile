# Đối chiếu bảo mật, quyền riêng tư và SEO

Ngày kiểm tra 17/12/2026. Mã ứng dụng Preview `34a2e6fbee0d4bec88b4e3e1e498c279acdb5d73`, dựa trên `main` tại `f5a4629be25f531c3993841b78b0c3fcb5d64036`. [PR nháp](https://github.com/trongquyluong/englishphile/pull/79) · [Preview được bảo vệ](https://englishphile-pr21b-preview-mt6zt72bvaztzy-79doha8b0.vercel.app).

## Phản hồi HTTP

Production được đối chiếu qua GET công khai. Preview dùng Neon nonprod tại Singapore, với schema tạo mới và tài khoản, đề thi, lượt nộp thử. Migration chỉ chạy trên database thử. Trang chủ, bài Wiki và trang đăng nhập đều trả `200` ở hai môi trường.

| Header | Production đã quan sát | Preview đã quan sát |
| --- | --- | --- |
| `Strict-Transport-Security` | `max-age=63072000` | `max-age=63072000; includeSubDomains; preload` do Vercel trả |
| `Referrer-Policy` | `strict-origin` trên trang công khai, `no-referrer` ở đăng nhập | Giống giá trị Production tương ứng |
| `Cache-Control` ở đăng nhập | `private, no-cache, no-store, max-age=0, must-revalidate` | Vercel/Next trả cùng giá trị, gồm `no-store` |
| `X-Robots-Tag` | `noindex, nofollow` ở đăng nhập | `noindex, nofollow` trên cả ba trang |
| `X-Content-Type-Options` | Vắng | `nosniff` |
| `X-Frame-Options` | Vắng | `DENY` |
| `Content-Security-Policy-Report-Only` | Vắng | Có, với `frame-ancestors 'none'` |

Mỗi header trên Preview có một giá trị trong kiểm tra HTTP. Giá trị CSP đo được nằm dưới đây.

```text
default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self' blob:
```

Repo và các trang quan sát được dùng dưới dạng trang cấp cao, các mục nhúng là tài nguyên nội bộ như audio và ảnh. `DENY` chặn nhúng ngay. Trình duyệt bỏ qua `frame-ancestors` ở chế độ Report-Only, nên chỉ dùng chỉ thị đó để chuẩn bị chính sách thực thi tương ứng. Tài nguyên Next, font tự phục vụ và Vercel Analytics Production dùng cùng origin. Script khởi tạo giao diện và mã khởi tạo Next cần thực thi nội tuyến theo kiến trúc hiện tại. Preview báo `script-src-elem` cho `vercel.live/_next-live/feedback/feedback.js`. Các màn làm bài Gym Reading, Gym Listening, Writing và phòng Contest còn báo `script-src` cho `eval`. Cả bốn trỏ về cùng chunk chứa Zod. Bundle xác nhận Zod thử `Function("")` để chọn trình kiểm tra JIT, với nhánh dự phòng khi phép thử bị chặn. Khi thử thực thi CSP ở một đợt sau, cần kiểm nhánh dự phòng Zod hoặc chế độ `jitless` và kiểm tra lại Preview khi tắt toolbar. Chưa có endpoint thu báo cáo CSP và chính sách chỉ ghi nhận qua trình duyệt Preview. [OWASP HTTP Security Response Headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html) · [Next.js CSP](https://nextjs.org/docs/app/guides/content-security-policy).

## Quyền riêng tư và yêu cầu dữ liệu

`NEXT_PUBLIC_CONTACT_EMAIL` là cấu hình dùng chung cho Liên hệ, hai trang pháp lý và trang giới thiệu. Khi thiếu biến, site dùng địa chỉ hỗ trợ đã công bố. Footer dẫn tới Chính sách quyền riêng tư, Điều khoản, Liên hệ và mục yêu cầu dữ liệu. Học viên có thể tự sửa hồ sơ và đặt hoặc gỡ biệt danh trong Hồ sơ. Bảng xếp hạng dùng duy nhất lựa chọn này và giữ thứ hạng, điểm, thời gian, trạng thái nộp. Dữ liệu tên đăng nhập, tên hồ sơ và email không được truy vấn để hiển thị. Toàn bộ lượt cũ mặc định dùng nhãn trung tính sau migration, kể cả tài khoản đã có tên người dùng.

**Tiếp nhận và phản hồi thủ công.** Người học hoặc đại diện gửi email kèm email tài khoản, phạm vi và nội dung yêu cầu, quan hệ đại diện nếu có. Người điều hành ghi thời điểm và phạm vi yêu cầu, kiểm tra quyền với tài khoản qua một kênh đã xác minh và chỉ yêu cầu thêm chứng cứ cần thiết. Không dùng email gửi đến như bằng chứng duy nhất khi tài khoản có rủi ro hoặc người gửi là đại diện. Sau xác minh, người điều hành có thể hướng dẫn tự sửa hồ sơ hoặc xử lý từng trường hợp bằng truy vấn theo đúng tài khoản đã duyệt, với trường dữ liệu được chọn rõ ràng. Chia sẻ các trường đã được phép qua kênh xác minh, loại khỏi trích xuất mã xác thực, thông tin đăng nhập và dữ liệu của học viên khác. Theo dõi phản hồi và hoàn tất theo phạm vi yêu cầu. Site hiện nhận yêu cầu qua email và hỗ trợ tự sửa một số trường hồ sơ. Yêu cầu trích xuất, sửa email, xóa và xử lý bên nhận cần người có quyền thực hiện thủ công. Trước khi cam kết hoàn tất xóa, kiểm kê bản ghi liên quan, phiên đăng nhập, yêu cầu giữ hợp pháp, hệ thống bên nhận và vòng đời bản sao lưu.

### Bên nhận đối chiếu được

| Bên nhận | Căn cứ kỹ thuật | Chủ site cần xác nhận |
| --- | --- | --- |
| Vercel và Vercel Web Analytics | Vercel phục vụ HTTP. Production trả `200` ở script Analytics cùng origin. Mã dùng allowlist đường dẫn công khai và bỏ query/hash trước gửi Analytics | Chủ thể ký hợp đồng, khu vực runtime/log/Analytics, thời hạn giữ và subprocessors áp dụng. [Vercel Analytics và quyền riêng tư](https://vercel.com/docs/analytics/privacy-policy) |
| Neon trên AWS Singapore | Neon CLI xác nhận dự án `Englishphile` và `englishphile-nonprod` ở `aws-ap-southeast-1`. QA kết nối database mới trong dự án nonprod. Hồ sơ công khai hiện ghi cơ sở dữ liệu chính ở Singapore | Xác nhận liên kết chính xác từ Vercel Production đến dự án Neon, ngày chuyển đầu tiên, DPA, khu vực bản sao lưu, nhật ký và subprocessors. [Neon DPA](https://neon.com/pdf/DPA.pdf) |
| Resend | Mã gọi `api.resend.com/emails` cho thư xác minh và khôi phục. Cấu hình Production có các biến liên quan và tài liệu công khai mô tả điều kiện bật. Preview QA tắt email | Xác nhận cấu hình đang hoạt động, ngày bắt đầu, khu vực và retention sự kiện gửi. [Resend DPA](https://resend.com/legal/dpa) |
| Cloudflare Workers AI | Mã chấm Writing gọi Workers AI từ máy chủ. Preview nhận phản hồi chấm cho bài thử tổng hợp. Dữ liệu có thể gồm đề, bài viết, thang hoặc tiêu chí chấm theo luồng | Xác nhận model, luồng định tuyến, chính sách lưu và xóa tại nhà cung cấp đang dùng. [Workers AI Data Usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/) |
| Vercel Blob | Có đường tải chứng cứ Listening có kiểm quyền khi workflow nội bộ bật. Workflow này chỉ có thể bật ở Preview hoặc môi trường phát triển. Pilot Nói lưu bản ghi vào PostgreSQL theo mã hiện tại. | Xác nhận store của workflow, flags pilot Nói, giới hạn truy cập và dọn bản ghi. [Vercel Blob](https://vercel.com/docs/vercel-blob) |

### Việc cần chủ site xác nhận

- Quyết định cách xác minh độ tuổi và đại diện, cơ chế ghi nhận sự đồng ý khi áp dụng, rút lại sự đồng ý, và cách xử lý điểm/thời gian có thể nhận diện. Điều 24 Luật 91 quy định vai trò người đại diện và yêu cầu sự đồng ý của cả trẻ từ đủ 7 tuổi và người đại diện khi xử lý để công bố đời sống riêng tư hoặc bí mật cá nhân của trẻ. Đặt biệt danh là lựa chọn sản phẩm, chưa có xác minh độ tuổi hoặc quy trình hoàn chỉnh cho sự đồng ý của đại diện. Sự đồng ý và gỡ công bố cần có khả năng kiểm chứng theo quy định. [Luật 91/2025/QH15, Điều 9, 19, 24](https://vanban.chinhphu.vn/?classid=1&docid=214590&orggroupid=1&pageid=27160) · [Nghị định 356/2025/NĐ-CP](https://vanban.chinhphu.vn/?classid=1&docid=216387&orggroupid=2&pageid=27160).
- Đối chiếu hồ sơ đánh giá tác động của quá trình xử lý và chuyển xuyên biên giới theo vai trò và ngoại lệ áp dụng. Việc dùng nền tảng ngoài lãnh thổ để xử lý dữ liệu thu thập tại Việt Nam có thể thuộc Điều 20. Kiểm tra mốc bắt đầu từng luồng và thời hạn 60 ngày khi thuộc diện nộp, yêu cầu cập nhật hồ sơ và đối tác phụ. Chưa có hồ sơ đã nộp để kiểm chứng. [Luật 91/2025/QH15, Điều 20–22](https://vanban.chinhphu.vn/?classid=1&docid=214590&orggroupid=1&pageid=27160) · [Nghị định 356/2025/NĐ-CP, Điều 18–20](https://vanban.chinhphu.vn/?classid=1&docid=216387&orggroupid=2&pageid=27160).
- Chỉ định người xử lý và theo dõi email. Điều 5 quy định phản hồi trong 2 ngày làm việc với các yêu cầu hợp lệ nêu tại điều này, thời hạn xử lý thay đổi theo loại yêu cầu và việc phối hợp với bên nhận. Chủ site cần xác nhận quy trình và người có quyền xử lý xóa, yêu cầu gấp về dữ liệu trẻ em, và bản sao lưu trước khi đưa thêm cam kết công khai. [Nghị định 356/2025/NĐ-CP, Điều 5](https://vanban.chinhphu.vn/?classid=1&docid=216387&orggroupid=2&pageid=27160) · [Hướng dẫn của Bộ Công an](https://bocongan.gov.vn/bai-viet/canh-giac-nguy-co-vi-pham-phap-luat-trong-bao-ve-du-lieu-ca-nhan-khach-hang-1787901431).
- Rà các trang công khai và mã ứng dụng không thấy chức năng đăng bán khóa học, thanh toán hoặc nhận đơn. Cần chủ site xác nhận nếu có giao dịch ngoài website để quyết định có mở rộng phạm vi rà pháp luật thương mại điện tử. [Luật 122/2025/QH15](https://chinhphu.vn/?classid=1&docid=216503&orggroupid=1&pageid=27160) · [Nghị định 248/2026/NĐ-CP](https://vanban.chinhphu.vn/?docid=218747&pageid=27160&typegroupid=4).

## SEO và tốc độ mobile

- HTML Production trước thay đổi thiếu canonical và ảnh chia sẻ ở trang chủ. Bài Wiki mẫu có canonical riêng. Sitemap Production khi đọc có 10 URL gồm các trang giới thiệu, pháp lý, Wiki và bốn bài Wiki.
- HTML Preview có canonical trang chủ `https://englishphile.vn` (Next.js tuần tự hóa URL gốc không kèm dấu gạch chéo) và canonical riêng cho các trang danh mục. `og:image` và `twitter:image` cùng trỏ tới ảnh JPEG 1200 × 630, 111.292 byte, thử mở qua URL ghi trong HTML Preview và nhận `200`. [Ảnh chia sẻ Preview](https://englishphile-pr21b-preview-mt6zt72bvaztzy-79doha8b0.vercel.app/images/home/share.jpg). Khi triển khai Production, URL ảnh dùng origin `https://englishphile.vn`. Tiêu đề trong nội dung vẫn là “Welcome to Englishphile”, ngay dưới dòng “Summoners' rift” gạch ngang.
- `robots.txt` Preview chặn crawl, `sitemap.xml` Preview rỗng và header lẫn meta bảo vệ các trang HTML Preview. Trên bản build local theo cấu hình Production, các biến thể lọc dùng canonical về danh mục và meta `noindex, follow`. Hai trang cấp học Contests có tập đề riêng, dùng canonical riêng. Lượt làm riêng tư, bảo mật tài khoản và bảng xếp hạng nằm ngoài sitemap.
- Search Console chưa có quyền được xác nhận trong đợt này. Repo có mục hướng dẫn gửi sitemap nhưng chưa có bằng chứng lần gửi trước hoặc dữ liệu URL Inspection. [Google Search Central về canonical](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) · [Google Search Central về sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

### URL sitemap theo cấu hình Production

Danh sách lấy từ XML thực tế của bản build local theo cấu hình Production có Listening bật. Mỗi đường dẫn trả `200` ở bản build này và trên Production trước thay đổi. Các giá trị canonical HTML ở local trùng sau khi chuẩn hóa URL gốc. Production tiếp tục phục vụ sitemap cũ cho đến khi bản sửa được phát hành.

| Đường dẫn | Đường dẫn |
| --- | --- |
| `/` | `/about` |
| `/privacy` | `/terms` |
| `/contact` | `/vocabulary` |
| `/gym` | `/gym/reading` |
| `/gym/writing` | `/gym/use-of-english` |
| `/gym/listening` | `/contests` |
| `/contests?level=thcs` | `/contests?level=thpt` |
| `/wiki` | `/wiki/cach-lam-reading-thi-hsg-tieng-anh` |
| `/wiki/cach-lam-word-formation` | `/wiki/cach-lam-cloze-test-open-cloze-guided-cloze` |
| `/wiki/cach-viet-letter-hsg-thcs` | |

### Đo mobile trong phòng lab

Cả hai URL trả `429 RESOURCE_EXHAUSTED` từ API PageSpeed Insights mobile. Không có dữ liệu người dùng thật (CrUX) đã xác minh. Bảng dưới dùng Lighthouse CLI 13.8.0, giả lập mobile và dùng cùng cấu hình throttling mô phỏng trong hai đợt. Production và Preview đầu có origin và điều kiện máy chủ khác nhau. Số đo lấy một lượt mỗi URL, với tác vụ kiểm thử khác chạy trên máy, nên dùng để ghi nhận mẫu đo, chưa đủ để gán chênh lệch cho thay đổi mã. Kiểm toán thấy thời gian chặn luồng chính cao và nhiều thời gian không quy được cho một tài nguyên cụ thể. Đợt này giữ cách tải tài nguyên hiện tại. Điểm 54/100 trong yêu cầu là đầu mối, tệp ảnh gốc chưa được cung cấp cùng tệp yêu cầu.

| URL | Môi trường | Điểm lab | FCP | LCP | TBT | CLS |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Trang chủ | Production trước | 69 | 1.014 ms | 1.464 ms | 3.117 ms | 0 |
| Trang chủ | Preview đầu | 70 | 1.058 ms | 2.346 ms | 2.043 ms | 0 |
| Wiki Word Formation | Production trước | 73 | 1.191 ms | 1.191 ms | 1.625 ms | 0 |
| Wiki Word Formation | Preview đầu | 92 | 1.146 ms | 1.146 ms | 339 ms | 0 |

## Kiểm thử trình duyệt Preview

Chromium 390 px với tài khoản học viên tổng hợp và ngữ cảnh khách riêng. Các thao tác thay đổi dữ liệu đều nằm trong database `englishphile_security_seo_qa`, tạo mới trên nhánh schema-only của dự án `englishphile-nonprod`. Nhánh thử hết hạn 31/12/2026. Preview cuối dùng Vercel Singapore. Preview đầu dùng Vercel `iad1`, nơi thao tác bắt đầu Contest gặp lỗi Prisma `P2028` với database Singapore. Cùng luồng đã chạy qua trên Preview cuối. Thử nghiệm này không xác định tình trạng transaction ở Production.

| Hạng mục | Bằng chứng |
| --- | --- |
| Trang công khai và xác thực | 20 phản hồi kiểm tra đều `200`. Header bảo mật và canonical thực nhận như trên. Khách đổi sáng → tối, tải lại vẫn tối rồi đổi về sáng. Ba trang liên hệ/pháp lý có cùng email hỗ trợ. Học viên đăng nhập và nhận cookie phiên HttpOnly. Preview tắt gửi email. Trang khôi phục hiển thị thông báo tạm dừng. Chưa thử gửi thư thật ở bản này. |
| Bảng xếp hạng | HTML và payload `text/x-component` của khách trả `200`. Lượt tổng hợp hạng 1, điểm 7/9 và thời gian 1:20 hiển thị “Học viên ẩn danh”. Kiểm tên đăng nhập, họ tên, tên hiển thị và email mẫu đều vắng trong cả hai phản hồi. Lưu biệt danh trong Hồ sơ khiến tên đã chọn xuất hiện, rồi xóa biệt danh đưa lượt đó về nhãn mặc định. Lặp thành công với biểu mẫu native khi trình duyệt tắt JavaScript. |
| Gym và xem lại | Bài Reading có đồng hồ một phút. Sau khi chọn đáp án và chờ hết giờ, máy chủ chốt lượt qua truy vấn trạng thái, tự mở URL kết quả. Cả phản hồi chốt và trang xem lại trả `200`. Trang xem lại gửi `noindex` và `no-store`. |
| Contests | Học viên bắt đầu đề thử, trả lời, nộp và mở trang kết quả của mình trên Preview Singapore. |
| Writing | Mở đề Gym Writing, nhập bài thử và gửi chấm. API trả `200` với kết quả chấm. |
| Listening | Bài Gym có phát audio, thanh thời gian chạy, nút tua tiến đến sau giây thứ 10. Kiểm `Range: bytes=0-511` trả `206`. |

`npm run lint`, `npm run typecheck`, `npm run build` và `git diff --check` đã chạy. Build local dùng địa chỉ database loopback không kết nối được để tránh đụng dữ liệu ngoài môi trường thử. Build Vercel đã thành công với database QA. `npm run prisma:deploy` áp dụng 27 migration vào database QA mới, gồm cột biệt danh nullable, không backfill. Giữ PR nháp để duyệt và chạy triển khai migration Production theo quy trình có sao lưu khi được duyệt.
