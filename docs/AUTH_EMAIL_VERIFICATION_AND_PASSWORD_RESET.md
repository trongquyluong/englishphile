# Xác minh email & Quên mật khẩu — Tài liệu vận hành

## Trạng thái gửi mail thật

- **Chưa xác minh gửi mail thật** trong PR này (toàn bộ unit, PostgreSQL integration và E2E trình duyệt được kiểm thử bằng hộp thư giả `InMemoryMailboxTransport` / `FileMailboxTransport`).

## Biến môi trường (Vercel / Local)

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `RESEND_API_KEY` | Có (khi bật gửi mail thật) | API key server-side của Resend. Tuyệt đối không dùng tiền tố `NEXT_PUBLIC_` và không commit vào repo. |
| `AUTH_EMAIL_FROM` | Có (khi bật gửi mail thật) | Địa chỉ gửi trên domain đã xác minh tại Resend, ví dụ: `Englishphile <no-reply@mail.englishphile.vn>`. |
| `AUTH_EMAIL_REPLY_TO` | Không | Địa chỉ nhận phản hồi nếu muốn khác `AUTH_EMAIL_FROM`. |
| `AUTH_CANONICAL_ORIGIN` | Khuyến nghị | Origin canonical server-side để dựng link trong email (VD: `https://englishphile.vn`). Nếu bỏ trống sẽ fallback sang `NEXT_PUBLIC_APP_URL`. Không bao giờ dùng `Host` header. |
| `AUTH_EMAIL_DAILY_LIMIT` | Không | Giới hạn tổng số email auth toàn hệ thống mỗi ngày UTC (mặc định `90`, biên hợp lệ `1`–`10000`). |

## Cách xác minh domain gửi trên Resend

1. Vào **Resend Dashboard → Domains → Add Domain** và thêm subdomain riêng cho transactional mail (ví dụ `mail.englishphile.vn`).
2. Thêm đầy đủ bản ghi DNS mà Resend cấp (DKIM `TXT`, SPF `MX`/`TXT` cho Return-Path) và giữ DMARC tối thiểu `p=none` hoặc `p=quarantine` trên domain gốc.
3. Sau khi trạng thái chuyển **Verified**, vào phần **Configuration / Tracking** của domain gửi và **TẮT cả Open Tracking lẫn Click Tracking** để không gắn pixel theo dõi và không bọc lại URL chứa token.
4. Tạo API key chỉ cấp quyền **Sending access** cho đúng domain đó, lưu vào `RESEND_API_KEY` trên Vercel (tách riêng Preview và Production nếu cần).

## Cách kiểm tra gửi mail thật (trước khi bật Production)

1. Cấu hình `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `AUTH_CANONICAL_ORIGIN` trên **Vercel Preview** (chỉ định tới DB staging/preview cô lập).
2. Đăng ký thử 1 hộp thư thật (Gmail/Outlook) qua `/auth/sign-up`, kiểm tra:
   - Email vào Inbox (không rơi Spam), header `DKIM=pass`, `SPF=pass`.
   - Link giữ nguyên origin canonical với `#token=...` (không bị rewrite qua domain tracking).
   - Bấm link xác minh → đặt mật khẩu → đăng nhập thành công.
3. Thử `/auth/forgot-password` → nhận email đặt lại mật khẩu → đổi mật khẩu → xác nhận nhận thêm email thông báo đổi mật khẩu và phiên cũ bị đăng xuất.

## Migration & Tương thích phiên

- Tên migration additive: `20261205120000_add_email_verification_and_password_reset`
- Thay đổi DB:
  - `User`: thêm `emailVerifiedAt` (`NULL` cho mọi tài khoản cũ, không backfill), `sessionVersion` (`INTEGER NOT NULL DEFAULT 1` kèm `CHECK >= 1`), `passwordUpdatedAt` (`NULL`).
  - Tạo enum `AuthTokenPurpose`, `AuthTokenDeliveryStatus` và bảng `AuthToken` (chỉ lưu `tokenHash` SHA-256 64 hex, ràng buộc CHECK theo mục đích).
- Tương thích cookie cũ: cookie ký trước rollout không có trường `sv` vẫn hợp lệ khi `User.sessionVersion = 1` (không đăng xuất hàng loạt khi deploy). Khi tài khoản đổi mật khẩu (`sessionVersion` tăng lên `2+`), cả cookie cũ lẫn cookie có `sv` cũ đều bị thu hồi ngay lập tức ở mọi trang, Server Action, API và `proxy.ts`.
- Khôi phục `ADMIN` / `OWNER_EMAIL`: tách biệt hoàn toàn khỏi luồng tự đặt lại mật khẩu công khai; thực hiện qua quy trình vận hành nội bộ / DB trực tiếp và tăng `sessionVersion` nếu cần thu hồi phiên.

## Thứ tự rollout (Preview → Production)

1. Chạy `npm run db:backup` trước khi migrate Production.
2. Cấu hình biến môi trường `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `AUTH_CANONICAL_ORIGIN`, `AUTH_EMAIL_DAILY_LIMIT` trên môi trường đích.
3. Chạy `npm run prisma:deploy` với `DIRECT_URL` (migration hoàn toàn additive, không khóa dài bảng cũ và tương thích ngược với code cũ trong cửa sổ chuyển giao).
4. Deploy ứng dụng Next.js mới.
5. Xác minh `/api/health`, luồng đăng nhập tài khoản cũ, luồng đăng ký xác minh email mới, quên mật khẩu và kiểm tra log không chứa token/mật khẩu/email đầy đủ.

## Phương án rollback

- **Ứng dụng**: redeploy bản commit/deployment Vercel trước đó. Vì migration chỉ thêm cột nullable / cột có `DEFAULT 1` và bảng mới `AuthToken`, code phiên bản trước vẫn hoạt động bình thường mà không cần rollback schema ngay.
- **Tắt tạm gửi mail nếu sự cố provider**: xóa hoặc xoay `RESEND_API_KEY` (hệ thống fail-closed trả 503 thân thiện, tài khoản cũ vẫn đăng nhập bình thường).
- **Database**: giữ nguyên cột và bảng additive để tránh mất dữ liệu xác minh đã ghi; chỉ dọn dẹp bằng migration riêng sau khi đã chốt quyết định ngừng tính năng.
