# Xác minh email & Quên mật khẩu — Tài liệu vận hành

## Trạng thái gửi mail thật

- Cập nhật trạng thái kiểm thử thực tế trên Preview/Resend trong mô tả PR #48. Nếu Preview chưa có `RESEND_API_KEY` + `AUTH_EMAIL_FROM` được cấu hình, các luồng mail chỉ mới xác minh trên hộp thư giả (`chưa xác minh gửi mail thật`).

## Biến môi trường (Vercel / Local)

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `RESEND_API_KEY` | Có (khi bật gửi mail thật) | API key server-side của Resend. Tuyệt đối không dùng tiền tố `NEXT_PUBLIC_` và không commit vào repo. |
| `AUTH_EMAIL_FROM` | Có (khi bật gửi mail thật) | Địa chỉ gửi trên domain đã xác minh tại Resend, ví dụ: `Englishphile <no-reply@mail.englishphile.vn>`. |
| `AUTH_EMAIL_REPLY_TO` | Không | Địa chỉ nhận phản hồi nếu muốn khác `AUTH_EMAIL_FROM`. |
| `AUTH_CANONICAL_ORIGIN` | Khuyến nghị (Production: bắt buộc nếu chưa có `NEXT_PUBLIC_APP_URL`) | Origin canonical server-side để dựng link trong email (VD: `https://englishphile.vn`). Production chỉ chấp nhận HTTPS công khai. Trên Vercel Preview (`VERCEL_ENV=preview`), nếu bỏ trống cả `AUTH_CANONICAL_ORIGIN` và `NEXT_PUBLIC_APP_URL` sẽ fallback sang `https://${VERCEL_BRANCH_URL || VERCEL_URL}` (biến nền tảng server-side, không bao giờ dùng `Host` header). |
| `AUTH_EMAIL_DAILY_LIMIT` | Không | Ngân sách gửi email auth thực tế toàn hệ thống mỗi ngày UTC (mặc định `90`, biên hợp lệ `1`–`10000`). Tính cho mọi email thực gửi: đăng ký, xác minh tài khoản cũ, đặt lại mật khẩu và **thông báo đổi mật khẩu**. Không trừ đối với yêu cầu không đủ điều kiện hoặc yêu cầu đang trong cooldown. |
| `AUTH_EMAIL_FLOWS_ENABLED` | Không (mặc định `1`) | Công tắc tạm tắt vận hành (`0`/`false`). Khi đặt `0`, tạm ngưng toàn bộ đăng ký mới, xác minh email và đặt lại mật khẩu (API trả `503 AUTH_EMAIL_FLOWS_DISABLED`, UI hiển thị thông báo bảo trì), **nhưng giữ nguyên đăng nhập, đăng xuất và kiểm tra `sessionVersion` đang hoạt động**. |

## Cách xác minh domain gửi trên Resend

1. Vào **Resend Dashboard → Domains → Add Domain** và thêm subdomain riêng cho transactional mail (ví dụ `mail.englishphile.vn`).
2. Thêm đầy đủ bản ghi DNS mà Resend cấp (DKIM `TXT`, SPF `MX`/`TXT` cho Return-Path) và giữ DMARC tối thiểu `p=none` hoặc `p=quarantine` trên domain gốc.
3. Sau khi trạng thái chuyển **Verified**, vào phần **Configuration / Tracking** của domain gửi và **TẮT cả Open Tracking lẫn Click Tracking** để không gắn pixel theo dõi và không bọc lại URL chứa token.
4. Tạo API key chỉ cấp quyền **Sending access** cho đúng domain đó, lưu vào `RESEND_API_KEY` trên Vercel (tách riêng Preview và Production nếu cần).

## Cách kiểm tra gửi mail thật trên Preview

1. Cấu hình `RESEND_API_KEY`, `AUTH_EMAIL_FROM` (và `AUTH_CANONICAL_ORIGIN` nếu muốn cố định domain Preview) trên **Vercel Preview** (chỉ định tới DB Preview cô lập).
2. Chạy `npm run prisma:deploy` trên DB Preview cô lập bằng `DIRECT_URL` của Preview.
3. Dùng hộp thư do chủ dự án kiểm soát để thử lần lượt:
   - Đăng ký mới qua `/auth/sign-up` → kiểm tra link email trỏ đúng origin Preview với `#token=...` → hoàn tất hồ sơ → đăng nhập vào `/gym`.
   - Quên mật khẩu qua `/auth/forgot-password` → mở link reset trên Preview → đổi mật khẩu → xác nhận nhận email thông báo đổi mật khẩu và phiên cũ (cả cookie cũ không có `sv` lẫn cookie có `sv` cũ) bị thu hồi.
   - Tài khoản cũ chưa xác minh vẫn đăng nhập được bình thường.
4. Kiểm thử rollback trên Preview: chuyển sang bản rollback có kiểm tra `sessionVersion` (hoặc đặt `AUTH_EMAIL_FLOWS_ENABLED=0`), xác nhận cả cookie cũ không có `sv` lẫn cookie có `sv` đã bị thu hồi vẫn bị từ chối, trong khi tài khoản hiện có vẫn đăng nhập bình thường.

## Migration & Tách rate limit khỏi quota gửi mail

- Tên migration additive: `20261205120000_add_email_verification_and_password_reset`
- Thay đổi DB:
  - `User`: thêm `emailVerifiedAt` (`NULL` cho mọi tài khoản cũ, không backfill), `sessionVersion` (`INTEGER NOT NULL DEFAULT 1` kèm `CHECK >= 1`), `passwordUpdatedAt` (`NULL`).
  - Tạo enum `AuthTokenPurpose`, `AuthTokenDeliveryStatus` và bảng `AuthToken` (chỉ lưu `tokenHash` SHA-256 64 hex, ràng buộc `CHECK` theo mục đích).
- Hai lớp chống lạm dụng tách biệt:
  1. **Rate limit theo yêu cầu** (`*_SOURCE`, `*_EMAIL`/`*_USER`, `AUTH_REQUEST_GLOBAL_SHORT`): áp cho mọi request, kể cả địa chỉ không đủ điều kiện và yêu cầu trong cooldown, nhưng **không trừ quota gửi mail**.
  2. **Ngân sách gửi mail thực tế** (`AUTH_EMAIL_SEND_SHORT`, `AUTH_EMAIL_SEND_DAILY`): chỉ trừ ngay trước khi gọi Resend cho email đủ điều kiện ngoài cooldown, bao gồm cả `password-changed-notice`. Quên mật khẩu luôn giữ phản hồi trung lập kể cả khi hết ngân sách gửi.

## Thứ tự rollout (Preview → Production)

1. Chạy `npm run db:backup` trước khi migrate.
2. Chạy `npm run prisma:deploy` bằng `DIRECT_URL` của môi trường đích (migration additive, tương thích ngược).
3. **Bước chốt điểm rollback an toàn (bắt buộc trước khi bật reset trên Production)**:
   - Deploy bản build đã có kiểm tra `sessionVersion` với `AUTH_EMAIL_FLOWS_ENABLED=0` làm **mốc rollback an toàn cố định** (xác nhận đăng nhập, cookie cũ không `sv` và `/api/health` hoạt động).
4. Cấu hình `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `AUTH_CANONICAL_ORIGIN`, `AUTH_EMAIL_DAILY_LIMIT` và bật `AUTH_EMAIL_FLOWS_ENABLED=1`.
5. Xác minh đầy đủ các luồng trên môi trường vừa bật.

## Phương án rollback (BẮT BUỘC GIỮ KIỂM TRA `sessionVersion`)

> **Ràng buộc bảo mật bắt buộc**: Sau khi đã bật tính năng đặt lại mật khẩu trên một môi trường (bất kỳ tài khoản nào có thể đã tăng `sessionVersion >= 2`), **TUYỆT ĐỐI KHÔNG rollback về bất kỳ commit nào trước bản đã kiểm tra `sessionVersion`** (tức trước PR #48 / commit `79f9509`). Rollback về bản cũ không kiểm tra `sessionVersion` sẽ làm sống lại các cookie đã bị thu hồi (cả cookie cũ không có `sv` lẫn cookie có `sv` cũ).

- **Tạm tắt nhanh khi Resend sự cố hoặc lỗi luồng email (khuyến nghị hàng đầu)**:
  - Đặt `AUTH_EMAIL_FLOWS_ENABLED=0` trên Vercel và redeploy **chính bản build hiện tại** (hoặc bản rollback đã chốt có kiểm tra `sessionVersion`).
  - Hiệu lực: tạm ngưng ngay đăng ký mới, xác minh email và đặt lại mật khẩu (`503 AUTH_EMAIL_FLOWS_DISABLED`), **giữ nguyên đăng nhập/đăng xuất hiện tại và tiếp tục từ chối mọi cookie đã thu hồi (cả cookie không có `sv` lẫn cookie có `sv` cũ)**.
- **Rollback mã nguồn**:
  - Chỉ rollback về một deployment/commit đã chứa kiểm tra `sessionVersion` trong `src/lib/auth/session.ts` (bản chốt từ Bước 3 của rollout, hoặc bản mới nhất trên nhánh PR #48 chạy với `AUTH_EMAIL_FLOWS_ENABLED=0`).
- **Database**:
  - Giữ nguyên cột `emailVerifiedAt`, `sessionVersion`, `passwordUpdatedAt` và bảng `AuthToken`; không chạy migration hủy dữ liệu khi rollback khẩn cấp.
