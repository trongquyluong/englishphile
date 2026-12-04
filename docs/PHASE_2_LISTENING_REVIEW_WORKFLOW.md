# Phase 2 PR21A — Quy trình duyệt Listening nội bộ

## Phạm vi và giới hạn bằng chứng

PR21A chỉ triển khai và kiểm tra **synthetic** quy trình duyệt nội bộ cho gói chuẩn `phase2-listening-pilot-001` có 8 câu hỏi. Đây không phải bằng chứng duyệt người thật, không phải kết quả thiết bị thật, và không phê duyệt tất cả 8 câu hỏi. Không có bằng chứng tương tác DB thành công, kho Blob, migration áp dụng, import, publication, deploy hay kiểm tra trình duyệt thật cho PR21A. Các giá trị audit PR20 vẫn là lịch sử: 3 pack, 19 file, 103 problem, 503 question, 143.677 byte và SHA-256 `f3bdc839…`; không suy ra trạng thái duyệt từ các giá trị đó.

Hai migration cộng thêm `20260813010000_add_listening_review_workflow` và `20260822102000_add_listening_evidence_ready_state` chỉ được generated/inspected trong repository, chưa áp dụng vào cơ sở dữ liệu thật. Adapter Private Blob đã có mã nguồn, nhưng PR21A không truy cập kho Blob nào và không có kho nào được provisioned. Đây là ranh giới an toàn, không phải xác nhận cấu hình provider.

Ordinary local builds đã được chạy và hoàn tất trong các Task 3–4 đầu kỳ, đồng thời log thông báo generic về database-operation failed dưới environment được phát hiện. Theo ruling ràng buộc, điều đó không chứng minh tương tác DB thành công; một DB đã cấu hình có thể đã nhận các lần đọc. Không có lệnh DB/query/migration/seed/import/publication rõ ràng nào được chạy và không có ordinary build nào chạy sau khi lệnh cấm build được đặt.

## Bật tính năng, vai trò và stale

`LISTENING_REVIEW_WORKFLOW_ENABLED=1` là điều kiện bật (mặc định tắt); khi cờ khác `1` thì từ chối. Trang admin và toàn bộ API Listening review đều trả 404 khi tính năng tắt hoặc ở production. Chỉ development hoặc Vercel Preview mới đủ điều kiện mã nguồn để bật.

Chỉ admin hiện hành mới thao tác. Một phiên cần hai người khác nhau với hai vai trò tách biệt: `CONTENT_REVIEWER` duyệt câu hỏi và `DELIVERY_REVIEWER` duyệt phân phối. Màn hình/registry công khai không công khai tên thật; nhận dạng thao tác dùng mã reviewer và dữ liệu riêng tư chỉ ở đường admin được cấp quyền.

Quyết định câu hỏi và delivery là append-only revision. Hash gói/câu hỏi chuẩn được đối chiếu lại trước đọc/ghi quan trọng; khi khác, kết quả là stale `CANONICAL_SOURCE_CHANGED`, không đọc dữ liệu riêng tư và không coi revision cũ là hiệu lực.

## Ma trận phân phối và bằng chứng

Chỉ delivery `PASS` không stale được tính. 19 mã bắt buộc theo thứ tự là: `ASSET_01`, `ASSET_02`, `LISTENING_MCQ`, `LISTENING_SHORT_ANSWER`, `FLOW_PRACTICE`, `FLOW_DIAGNOSTIC`, `FLOW_CONTEST`, `BROWSER_CHROME`, `BROWSER_EDGE`, `BROWSER_FIREFOX`, `BROWSER_SAFARI`, `OS_ANDROID`, `OS_IOS`, `PHYSICAL_ANDROID`, `PHYSICAL_IOS`, `CLOUD_DEVICE`, `AT_NVDA_WINDOWS`, `AT_VOICEOVER_MACOS_OR_IOS`, `AT_TALKBACK_ANDROID`.

`PHYSICAL_ANDROID` và `PHYSICAL_IOS` bắt buộc môi trường `PHYSICAL`; emulator hoặc cloud device không thay thế kiểm tra thiết bị vật lý. Bộ tối thiểu bốn ô đại diện chỉ chứng minh khả năng phủ 19 mã trong fixture synthetic, không phải ma trận đã thực hiện ngoài đời.

## PR21A.1 — correction of feasible representative delivery cells

PR21A.1 chỉ sửa hai browser trong ma trận đại diện: iOS vật lý + VoiceOver dùng Safari; Windows vật lý + NVDA dùng Edge. Bốn cell khả thi vẫn phủ đúng 19 mã; bước này không phải review người thật hoặc bằng chứng PR21B.

Bằng chứng chấp nhận đúng mapping: `SCREENSHOT` → `image/png`, `image/jpeg`, `image/webp`; `TEXT_LOG` → `text/plain`; `STRUCTURED_LOG` → `application/json`; `SCREEN_RECORDING` → `video/mp4`, `video/webm`. Giới hạn là `SCREENSHOT` 10 MiB, `TEXT_LOG` 5 MiB, `STRUCTURED_LOG` 5 MiB và `SCREEN_RECORDING` 100 MiB. Byte được kiểm tra chữ ký/container, UTF-8/JSON và active content; pathname do server tạo. Đọc private đặt `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, CSP sandbox và filename cố định.

Upload bắt đầu ở `PENDING`. Callback provider có chữ ký chỉ chuyển `PENDING` → `READY_FOR_VERIFICATION`; nó không là phê duyệt. PATCH xác thực tách riêng, yêu cầu admin/origin hợp lệ và đọc lại Blob private để kiểm hash, MIME, size và nội dung trước `VERIFIED`. Không dùng metadata callback để phê duyệt.

Lưu giữ hiện chỉ có báo cáo dry-run; không truyền cờ cũng mặc định là dry-run. Upload chưa gắn có thể là ứng viên sau 24 giờ; evidence của phiên `FINALIZED`/`VOID` sau mốc muộn hơn giữa verified và terminal được báo cáo sau 12 tháng lịch (có chặn ngày cuối tháng). Mã PR21A không xóa Blob; metadata `PURGED` còn lại khi một quy trình được phê duyệt sau này thực hiện xóa.

## Lệnh, số đo và tiếp theo

Các lệnh hiện có là `npm.cmd run test -- src/lib/listening-review/documentation.test.ts`, `npm.cmd run test -- src/lib/listening-review/workflow.integration.test.ts src/lib/listening-review/security.test.ts`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run review:listening:retention -- --dry-run`, `npm.cmd run review:listening:retention` (mặc định dry-run), `npm.cmd run --silent review:listening:export -- --help` và `npm.cmd run --silent review:listening:export -- --actor-user-id <id> --session-id <id> [--output <tệp>]`. Trong Task 14, workflow và security synthetic đã đạt 20/20; ma trận lân cận đạt 608 test với 14 skip PostgreSQL opt-in có sẵn. Các số này không phải thực thi DB/provider.

Task 16 đã chạy lại toàn bộ verification cuối trên code HEAD `82a9280d004a0d98448632d98b624e3546aafee7`, với authority diff base `1328f81ba5f8283762003614687127d8bd9c8a68`; Git merge-base thực tế với `main` là `edd163a1bfb141bf743785ceaa21760bcd295ff1`. Range code gồm 45 commit và 67 tệp thay đổi, tất cả nằm trong allowlist. Focused matrix đạt 30 file pass, 1 file PostgreSQL opt-in skip, 660 test pass và 14 skip; full suite đạt 125 file pass, 1 file skip, 2.104 test pass và 22 skip. Typecheck, lint, Prisma generate và Prisma validate đều pass; validate chạy trong PowerShell con với cả `DATABASE_URL` và `DIRECT_URL` trỏ tới `127.0.0.1:1`, không áp dụng migration và không làm thay đổi environment cha.

Build synthetic final dùng `NODE_ENV=production`, `VERCEL_ENV=preview`, workflow flag `0`, secrets synthetic, database loopback `127.0.0.1:1`, không có Blob/Cloudflare provider variable trong process con. Build exit 0, compile/typecheck hoàn tất và generate 65/65 static page; hai thông báo generic `Database operation failed` chỉ phát sinh khi target đã bị cố định vào loopback không thể kết nối. Task 16 có tổng cộng hai build loopback-only vì lần đầu ở HEAD pre-fix `d2cf078ce8de0163dd5c1faeb71160876f513262` dừng tại encoding gate do BOM; sau owner-fix được review độc lập, lần thứ hai ở `82a9280…` là bằng chứng final. Cả hai build đều exit 0 và 65/65, nhưng không dùng lần pre-fix làm bằng chứng hoàn tất.

Encoding/residue final kiểm tra đủ 67/67 tệp text allowlisted: UTF-8 hợp lệ, không BOM, NUL, thiếu newline cuối, trailing whitespace hay diff error. Residue scan không có focused-test marker, suppression, kiểu không giới hạn, debug output, placeholder, Blob URL hoặc token gắn giá trị; đúng một nhánh bỏ qua có điều kiện trong suite PostgreSQL opt-in được cho phép vì không có disposable database được cấp quyền. Worktree, index và phần ngoài allowlist đều được kiểm bằng lệnh quiet, không dùng status không giới hạn.

`npm.cmd run --silent review:listening:export -- --actor-user-id <id> --session-id <id>` ghi registry ra stdout. `npm.cmd run --silent review:listening:export -- --actor-user-id <id> --session-id <id> --output <tệp>` ghi ra tệp an toàn. `npm.cmd run --silent review:listening:export -- --help` chỉ in hướng dẫn giới hạn. `npm.cmd run review:listening:retention` mặc định là dry-run. `npm.cmd run review:listening:retention -- --dry-run` chạy dry-run tường minh.

PR21A chỉ là synthetic; không có review người thật, human sign-off hay kết quả thiết bị thật. Không có bằng chứng tương tác DB thành công; DB đã cấu hình có thể đã nhận lần đọc, nhưng không có lệnh DB/query/migration/seed/import/publication rõ ràng nào được chạy. Không có kho Blob được provisioned hoặc truy cập, migration được áp dụng, import, publication hay deploy. PR21A không release-ready và không có 8/8 câu hỏi đã được duyệt.

PR21B phải thực hiện review người thật với evidence thật, quyền/chính sách vận hành đã phê duyệt, thiết bị/browser/accessibility thực tế và quyết định nội dung độc lập. PR22 chỉ được staging có kiểm soát sau PR21B, migration an toàn, provisioning store, import và publication được cấp quyền riêng; không suy diễn bất kỳ bước nào đã hoàn tất.

## PR21B checkpoint — 2026-08-25

PR21A vẫn là bằng chứng lịch sử synthetic; không phải review người thật, không phải bằng chứng Preview/provider thật.

PR21A.1 chỉ là correction của ma trận khả thi; không phải review người thật hoặc kết quả PR21B.

PR21B checkpoint ngày 2026-08-25 ghi nhận kết quả Preview thực tế `BLOCKED_OTHER` vì các checkpoint người thật bắt buộc chưa hoàn tất; đây không phải phiên review người thật đã hoàn tất.

PR22 vẫn cần ủy quyền riêng và chưa hoàn tất; `BLOCKED_OTHER` không mở khóa PR22.

Không truy cập hoặc thay đổi Englishphile Production hiện hữu; mã nguồn vẫn fail-closed nên workflow không khả dụng ở Production.
