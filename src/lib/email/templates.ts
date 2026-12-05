import type { EmailTemplateKind } from "@/lib/email/types";

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
  kind: EmailTemplateKind;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderLayoutHtml(options: {
  eyebrow: string;
  heading: string;
  paragraphs: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  footnote: string;
}): string {
  const bodyHtml = options.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#253d2c;">${escapeHtml(paragraph)}</p>`,
    )
    .join("");

  const ctaHtml =
    options.ctaLabel && options.ctaUrl
      ? `
        <p style="margin:22px 0;">
          <a href="${escapeHtml(options.ctaUrl)}" style="display:inline-block;background-color:#2e6f40;color:#f2fff6;text-decoration:none;font-weight:600;font-size:15px;line-height:1.2;padding:12px 22px;border-radius:9999px;">
            ${escapeHtml(options.ctaLabel)}
          </a>
        </p>
        <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#4d6857;word-break:break-all;">
          Nếu nút trên không hoạt động, hãy sao chép và dán liên kết này vào trình duyệt:<br />
          <a href="${escapeHtml(options.ctaUrl)}" style="color:#253d2c;text-decoration:underline;">${escapeHtml(options.ctaUrl)}</a>
        </p>
      `
      : "";

  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(options.heading)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#f4faf5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#253d2c;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #d9e6dc;border-radius:16px;">
      <tr>
        <td style="padding:28px 28px 24px;">
          <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#2e6f40;">
            ${escapeHtml(options.eyebrow)}
          </p>
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.35;color:#253d2c;">
            ${escapeHtml(options.heading)}
          </h1>
          ${bodyHtml}
          ${ctaHtml}
          <hr style="border:none;border-top:1px solid #e3ece5;margin:22px 0 16px;" />
          <p style="margin:0;font-size:13px;line-height:1.6;color:#4d6857;">
            ${escapeHtml(options.footnote)}
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function renderSignupVerificationEmail(options: {
  verifyUrl: string;
  expiresInHours?: number;
}): RenderedEmail {
  const hours = options.expiresInHours ?? 24;
  const subject = "Xác minh email để hoàn tất đăng ký Englishphile";
  const paragraphs = [
    "Bạn vừa yêu cầu tạo tài khoản học viên trên Englishphile bằng địa chỉ email này.",
    `Mở liên kết dưới đây để tự đặt mật khẩu và hoàn tất hồ sơ học viên. Liên kết chỉ dùng một lần và có hiệu lực trong ${hours} giờ.`,
  ];
  const footnote =
    "Nếu bạn không yêu cầu đăng ký Englishphile, hãy bỏ qua email này. Tài khoản sẽ không được tạo khi chưa có thao tác xác nhận từ bạn.";

  const text = [
    "Englishphile — Xác minh email đăng ký",
    "",
    ...paragraphs,
    "",
    `Liên kết xác minh: ${options.verifyUrl}`,
    "",
    footnote,
  ].join("\n");

  const html = renderLayoutHtml({
    eyebrow: "Englishphile · Xác minh đăng ký",
    heading: "Xác minh email để hoàn tất đăng ký",
    paragraphs,
    ctaLabel: "Tiếp tục tạo tài khoản",
    ctaUrl: options.verifyUrl,
    footnote,
  });

  return { subject, text, html, kind: "signup-verify" };
}

export function renderExistingAccountVerificationEmail(options: {
  verifyUrl: string;
  expiresInHours?: number;
}): RenderedEmail {
  const hours = options.expiresInHours ?? 24;
  const subject = "Xác minh địa chỉ email tài khoản Englishphile";
  const paragraphs = [
    "Bạn vừa yêu cầu xác minh địa chỉ email đang gắn với tài khoản Englishphile của mình.",
    `Mở liên kết dưới đây và bấm nút xác nhận để hoàn tất. Liên kết chỉ dùng một lần và có hiệu lực trong ${hours} giờ.`,
  ];
  const footnote =
    "Nếu bạn không gửi yêu cầu này, hãy bỏ qua email và cân nhắc đổi mật khẩu tài khoản của bạn.";

  const text = [
    "Englishphile — Xác minh email tài khoản",
    "",
    ...paragraphs,
    "",
    `Liên kết xác minh: ${options.verifyUrl}`,
    "",
    footnote,
  ].join("\n");

  const html = renderLayoutHtml({
    eyebrow: "Englishphile · Bảo mật tài khoản",
    heading: "Xác minh địa chỉ email của bạn",
    paragraphs,
    ctaLabel: "Mở trang xác nhận",
    ctaUrl: options.verifyUrl,
    footnote,
  });

  return { subject, text, html, kind: "existing-account-verify" };
}

export function renderPasswordResetEmail(options: {
  resetUrl: string;
  expiresInMinutes?: number;
}): RenderedEmail {
  const minutes = options.expiresInMinutes ?? 30;
  const subject = "Đặt lại mật khẩu Englishphile";
  const paragraphs = [
    "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản học viên Englishphile của bạn.",
    `Mở liên kết dưới đây để tạo mật khẩu mới. Liên kết chỉ dùng một lần và có hiệu lực trong ${minutes} phút.`,
  ];
  const footnote =
    "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này. Mật khẩu hiện tại của bạn vẫn giữ nguyên.";

  const text = [
    "Englishphile — Đặt lại mật khẩu",
    "",
    ...paragraphs,
    "",
    `Liên kết đặt lại mật khẩu: ${options.resetUrl}`,
    "",
    footnote,
  ].join("\n");

  const html = renderLayoutHtml({
    eyebrow: "Englishphile · Đặt lại mật khẩu",
    heading: "Tạo mật khẩu mới cho tài khoản",
    paragraphs,
    ctaLabel: "Đặt lại mật khẩu",
    ctaUrl: options.resetUrl,
    footnote,
  });

  return { subject, text, html, kind: "password-reset" };
}

export function renderPasswordChangedNoticeEmail(options: {
  signInUrl: string;
  contactUrl: string;
}): RenderedEmail {
  const subject = "Mật khẩu Englishphile của bạn vừa được thay đổi";
  const paragraphs = [
    "Mật khẩu tài khoản Englishphile của bạn vừa được đặt lại thành công.",
    "Toàn bộ phiên đăng nhập trước đó trên các thiết bị khác đã được thu hồi để bảo vệ tài khoản. Bạn có thể đăng nhập lại bằng mật khẩu mới.",
  ];
  const footnote =
    `Nếu không phải bạn thực hiện thay đổi này, hãy liên hệ ngay với quản trị viên qua trang hỗ trợ: ${options.contactUrl}`;

  const text = [
    "Englishphile — Thông báo đổi mật khẩu",
    "",
    ...paragraphs,
    "",
    `Đăng nhập lại: ${options.signInUrl}`,
    "",
    footnote,
  ].join("\n");

  const html = renderLayoutHtml({
    eyebrow: "Englishphile · Thông báo bảo mật",
    heading: "Mật khẩu của bạn đã được cập nhật",
    paragraphs,
    ctaLabel: "Đăng nhập Englishphile",
    ctaUrl: options.signInUrl,
    footnote,
  });

  return { subject, text, html, kind: "password-changed-notice" };
}
