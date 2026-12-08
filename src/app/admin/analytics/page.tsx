import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { loadAdminAnalytics } from "@/lib/admin-analytics/report";
import { getAnalyticsPeriod, REPORT_PERIODS, REPORT_TIME_ZONE, type AnalyticsPeriod } from "@/lib/admin-analytics/period";
import { LEARNING_FEATURES, type LearningFeature } from "@/lib/admin-analytics/learning-query";
import { requireContentAdmin } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Thống kê quản trị" };

type Report = Awaited<ReturnType<typeof loadAdminAnalytics>>;
const format = new Intl.NumberFormat("vi-VN");
const percent = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });
const timestamp = new Intl.DateTimeFormat("vi-VN", {
  timeZone: REPORT_TIME_ZONE, dateStyle: "short", timeStyle: "medium",
});
const displayNumber = (value: number | null | undefined) => value == null ? "—" : format.format(value);
const displayDate = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const displayTime = (value: Date | string) => timestamp.format(new Date(value));

const features: Record<LearningFeature, [string, string]> = {
  gym: ["Gym", "Mỗi bản ghi luyện một bài hoặc một nhóm câu của cùng bài trong lượt luyện ngẫu nhiên."],
  diagnostic: ["Đánh giá đầu vào V1", "Bài đã hoàn tất hoặc chờ chấm, có bằng chứng trả lời."],
  contest: ["Contests", "Mỗi lượt nộp có câu trả lời, gồm cả phần Viết trong Contest."],
  mock: ["Thi thử có đồng hồ", "Mỗi lượt đã chốt có câu trả lời. Một lượt có thể gồm hai bài Viết."],
  writing: ["Viết Gym · chấm AI", "Mỗi bài viết lưu thành công cùng kết quả chấm."],
};

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface min-w-0 rounded-lg p-4 sm:p-5">
      <h2 className="text-lg font-semibold text-balance">{title}</h2>
      {children}
    </section>
  );
}

function Metric({ name, value, help }: { name: string; value?: number | null; help: string }) {
  return (
    <div className="surface min-w-0 rounded-lg p-4">
      <p className="text-sm font-medium leading-5 text-ink-soft">{name}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{displayNumber(value)}</p>
      <details className="mt-2 text-xs leading-5 text-ink-soft">
        <summary title={help} className="cursor-pointer text-accent-strong">Cách tính</summary>
        <p>{help}</p>
      </details>
    </div>
  );
}

function Ratio({ numerator, denominator }: { numerator: number; denominator: number }) {
  return <span className="font-semibold tabular-nums">{denominator ? percent.format(numerator / denominator) : "Chưa đủ dữ liệu"} · {format.format(numerator)}/{format.format(denominator)}</span>;
}

function Bars({ label, values }: { label: string; values: { date: string; value?: number | null }[] }) {
  const max = Math.max(1, ...values.map(item => item.value ?? 0));
  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-semibold">{label}</figcaption>
      <div aria-hidden="true" className="mt-3 flex h-24 items-end gap-px border-b border-line bg-panel-muted/50 px-1 pt-2 sm:gap-0.5">
        {values.map(({ date, value }) => (
          <span key={date} title={`${displayDate(date)} · ${displayNumber(value)}`}
            className={`min-w-0 flex-1 rounded-t-sm ${value == null ? "bg-transparent" : "bg-accent"}`}
            style={{ height: value == null ? 0 : Math.max(2, (value / max) * 100) + "%" }} />
        ))}
      </div>
      <div aria-hidden="true" className="mt-1 flex justify-between text-xs tabular-nums text-ink-soft">
        <span>{displayDate(values[0].date)}</span>
        <span>{displayDate(values[values.length - 1].date)}</span>
      </div>
    </figure>
  );
}

function DailyReport({ report: { neon, traffic, period } }: { report: Report }) {
  const daily = neon?.report.daily;
  return (
    <Panel title="Theo ngày">
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        {daily && <Bars label="Học viên có lượt nộp · giờ Việt Nam" values={daily.map(day => ({ date: day.date, value: day.learners }))} />}
        {traffic.daily && <Bars label="Lượt xem trang · UTC" values={period.dates.map(date => ({ date, value: traffic.daily?.[date]?.pageviews }))} />}
      </div>
      <p className="mt-3 text-xs leading-5 text-ink-soft">Mỗi ngày đếm một học viên một lần. Cột traffic dùng ngày UTC. Dấu — chỉ ngày thiếu số đo.</p>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-accent-strong">Xem bảng số liệu theo ngày</summary>
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Số liệu theo ngày">
          <table className="w-full min-w-120 text-left text-sm">
            <caption className="sr-only">Số liệu học theo ngày Việt Nam và lưu lượng theo ngày UTC</caption>
            <thead className="border-b border-line text-ink-soft">
              <tr>
                <th scope="col" className="py-2 pr-2">Ngày</th>
                <th scope="col">Đăng ký</th><th scope="col">Có học</th><th scope="col">Lượt nộp</th>
                <th scope="col">Lượt xem</th><th scope="col">Khách Vercel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {period.dates.map((date, index) => (
                <tr key={date}>
                  <th scope="row" className="py-2 pr-2 font-medium">{displayDate(date)}</th>
                  <td>{displayNumber(daily?.[index].signups)}</td><td>{displayNumber(daily?.[index].learners)}</td>
                  <td>{displayNumber(daily?.[index].submissions)}</td><td>{displayNumber(traffic.daily?.[date]?.pageviews)}</td>
                  <td>{displayNumber(traffic.daily?.[date]?.visitors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  );
}

const trafficStatus = {
  disconnected: "Chưa kết nối",
  unavailable: "Tạm gián đoạn",
  partial: "Có dữ liệu một phần",
  ready: "Đã cập nhật",
} as const;
const trafficFailures = {
  permissions: "Vercel từ chối quyền đọc.",
  quota: "Vercel đang giới hạn số yêu cầu.",
  timeout: "Vercel phản hồi quá thời gian chờ.",
  response: "Một phản hồi Vercel thiếu dữ liệu hoặc lệch kỳ.",
} as const;

function VercelReport({ traffic, period }: Pick<Report, "traffic" | "period">) {
  const categories = [["route", "Trang được xem nhiều"], ["referrerHostname", "Nguồn giới thiệu"], ["deviceType", "Thiết bị"]] as const;
  const window = traffic.requested;
  return (
    <Panel title="Lưu lượng truy cập">
      <p className="mt-2 text-sm text-ink-soft">Vercel · Production, mọi domain của project · ngày UTC</p>
      <p className="mt-2 text-sm font-semibold">{trafficStatus[traffic.status]}{traffic.failure && <span className="font-normal text-ink-soft"> · {trafficFailures[traffic.failure]}</span>}</p>
      {traffic.fetchedAt && <p className="mt-1 text-sm text-ink-soft">Giờ lấy số từ Vercel {displayTime(traffic.fetchedAt)} (giờ Việt Nam).</p>}
      {window && window.first <= window.last && (
        <p className="mt-1 text-sm text-ink-soft">
          Kỳ truy vấn UTC {displayDate(window.first)} đến {displayDate(window.last)}.
          {traffic.observed && ` Có số đo theo ngày từ ${displayDate(traffic.observed.first)} đến ${displayDate(traffic.observed.last)}; xem bảng ngày để biết các khoảng trống.`}
          {window.first > period.startDate && ` Thiếu đầu kỳ tới ${displayDate(window.first)}.`}
          {window.last < period.lastDate && ` Kỳ UTC kết thúc sớm hơn bộ lọc Việt Nam, phần cuối sau ${displayDate(window.last)} chưa được truy vấn.`}
        </p>
      )}
      {window && (
        <p className="mt-1 text-sm text-ink-soft">
          {traffic.verifiedFrom ? `Mốc xác minh sớm nhất ${displayTime(traffic.verifiedFrom)} (giờ Việt Nam).` : "Chưa xác minh được mốc bắt đầu thu thập."}
          {traffic.verifiedThrough ? ` Đã đối soát đến ${displayTime(traffic.verifiedThrough)} (giờ Việt Nam, mốc kết thúc loại trừ).` : " Chưa xác minh được độ bao phủ liên tục."}
        </p>
      )}
      <p className="mt-2 text-sm leading-6 text-ink-soft">Vercel dùng mã khách ẩn danh đổi theo ngày. Số khách lấy từ kết quả tổng của kỳ truy vấn. Đăng ký là số riêng trong Neon. Lượt xem trang Từ vựng trong kỳ UTC {displayNumber(traffic.vocabularyViews)}.</p>
      {traffic.top && (
        <>
        <p className="mt-3 text-xs text-ink-soft">Các bảng xếp theo lượt xem trong các nhóm Vercel trả về.</p>
        <div className="mt-2 grid gap-4 md:grid-cols-3">
          {categories.map(([key, label]) => {
            const rows = traffic.top?.[key];
            return (
              <table key={key} className="w-full self-start text-sm">
                <caption className="mb-2 text-left font-semibold">{label}</caption>
                <thead className="border-b border-line text-xs text-ink-soft">
                  <tr><th scope="col" className="py-2 text-left">Nhóm</th><th scope="col" className="text-right">Lượt xem</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows?.length ? rows.map(row => (
                    <tr key={row.label}><th scope="row" className="py-2 pr-2 text-left font-normal wrap-anywhere">{row.label}</th>
                      <td className="text-right tabular-nums">{format.format(row.pageviews)}</td></tr>
                  )) : <tr><td colSpan={2} className="py-2 text-ink-soft">{rows ? "Chưa có dữ liệu" : "Thiếu số liệu"}</td></tr>}
                </tbody>
              </table>
            );
          })}
        </div>
        </>
      )}
      <p className="mt-3 text-sm"><a className="text-accent-strong underline underline-offset-4" href="https://vercel.com/trongquyluongs-projects/englishphile/analytics">Mở Vercel Analytics</a></p>
    </Panel>
  );
}

const pilotLabels = {
  IN_PROGRESS: "Đang làm", SKIPPED: "Đã bỏ qua", RECORD_AGAIN: "Cần thu âm lại",
  PENDING: "Đang chờ đánh giá", INSUFFICIENT: "Chưa đủ căn cứ", ESTIMATE: "Đã có ước lượng",
} as const;

async function Dashboard({ period }: { period: AnalyticsPeriod }) {
  const report = await loadAdminAnalytics(period);
  const { neon, traffic, pilot, hasQaList } = report;
  const account = neon?.report.accounts;
  const learning = neon?.report.learning;

  return (
    <>
      <section aria-label="Chỉ số chính" className="grid grid-cols-2 items-start gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Metric name="Tổng tài khoản" value={account?.total} help="Số tài khoản còn tồn tại khi Neon chạy báo cáo." />
        <Metric name="Học viên mới" value={account?.newLearners} help="Số học viên còn tồn tại có ngày đăng ký trong kỳ." />
        <Metric name="Học viên thực sự học" value={learning?.learners} help="Số học viên có ít nhất một lượt nộp có bằng chứng trả lời trong kỳ, đếm một lần trên toàn kỳ." />
        <Metric name="Lượt nộp" value={learning?.submissions} help="Số lượt nộp đã lưu, có câu trả lời, trong các tính năng đo được." />
        <Metric name="Lượt xem trang" value={traffic.total?.pageviews} help="Tổng số lần Vercel ghi nhận trang được xem trong kỳ UTC của phần Lưu lượng." />
        <Metric name="Khách theo Vercel" value={traffic.total?.visitors} help="Chỉ số khách do API Vercel trả cho cả kỳ UTC. Xem kỳ truy vấn ở mục Lưu lượng." />
      </section>

      <section aria-label="Trạng thái dữ liệu Neon" className="rounded-lg border border-line bg-panel-muted px-4 py-3 text-sm leading-6">
        {neon ? <p>Neon · Cập nhật {displayTime(neon.fetchedAt)} (giờ Việt Nam).
          {learning?.submissions === 0 && " Chưa có lượt nộp có thể đối soát trong kỳ."}</p> :
          <p>Neon · Tạm gián đoạn. Các chỉ số học sẽ hiện lại khi truy vấn thành công.</p>}
      </section>

      {neon && account && learning && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Tài khoản hiện có">
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {([["Học viên", account.learners], ["Quản trị / chủ site", account.admins], ["QA đã xác nhận", hasQaList ? account.qa : null]] as const).map(([label, value]) => (
                <div key={label}><dt className="text-ink-soft">{label}</dt><dd className="text-xl font-semibold tabular-nums">{displayNumber(value)}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-sm">Đã xác minh email <strong>{format.format(account.verified)}/{format.format(account.learners)}</strong> học viên hiện có và <strong>{format.format(account.newVerified)}/{format.format(account.newLearners)}</strong> học viên mới.</p>
            <p className="mt-2 text-sm leading-6 text-ink-soft">Ngày đăng ký chọn nhóm học viên mới. Ngày xác minh email là mốc riêng, đọc ở thời điểm truy vấn. Báo cáo lịch sử dựa trên hồ sơ còn lưu nên số liệu có thể đổi khi tài khoản bị xóa.</p>
            <p className="mt-2 text-sm text-ink-soft">{hasQaList ? "Ưu tiên nhóm quản trị và chủ site, sau đó đến ID QA đã xác nhận, rồi mới đến học viên." : "Phạm vi học viên loại quản trị và chủ site. Chưa có danh sách ID QA đã xác nhận để lọc thêm."}</p>
          </Panel>
          <Panel title="Nhịp học">
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              {([["Hôm qua", learning.yesterday], ["7 ngày", learning.last7], ["30 ngày", learning.last30]] as const).map(([label, value]) => (
                <div key={label}><dt className="text-ink-soft">{label}</dt><dd className="text-xl font-semibold tabular-nums">{format.format(value)}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-sm">Tỷ lệ học 30 ngày <Ratio numerator={learning.last30} denominator={account.learners} /></p>
            <p className="mt-2 text-sm leading-6 text-ink-soft">Ba mốc dùng ngày đã kết thúc. Tỷ lệ chia số học viên có lượt nộp trong 30 ngày cho tổng học viên hiện có cùng phạm vi.</p>
          </Panel>
        </div>
      )}

      <DailyReport report={report} />

      {neon && (
        <Panel title="Sử dụng tính năng">
          <table className="mt-3 w-full text-left text-sm">
            <thead className="border-b border-line text-ink-soft"><tr>
              <th scope="col" className="py-2">Tính năng</th><th scope="col" className="px-2 text-right">Lượt nộp</th>
              <th scope="col" className="text-right">Học viên</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {LEARNING_FEATURES.map(key => {
                const [label, help] = features[key];
                const feature = neon.report.features.find(row => row.feature === key);
                const missingEvidence = key === "diagnostic" && !feature && neon.report.diagnosticUncertain > 0;
                return (
                  <tr key={key}>
                    <th scope="row" className="py-3 pr-2 text-left font-medium">{label}<span className="mt-0.5 block text-xs font-normal text-ink-soft">{help}</span></th>
                    <td className="px-2 text-right tabular-nums">{displayNumber(missingEvidence ? null : feature?.submissions ?? 0)}</td>
                    <td className="text-right tabular-nums">{displayNumber(missingEvidence ? null : feature?.learners ?? 0)}</td>
                  </tr>
                );
              })}
              <tr><th scope="row" className="py-3 pr-2 font-medium">Từ vựng</th><td colSpan={2} className="text-right text-ink-soft">Chưa đo lượt học</td></tr>
            </tbody>
          </table>
          <p className="mt-3 text-sm leading-6 text-ink-soft">Đánh giá đầu vào V1 có {format.format(neon.report.diagnosticUncertain)} bài trong kỳ chỉ lưu kết quả chấm và thiếu bằng chứng phân biệt bài trắng với bài sai toàn bộ. Những bài này nằm ngoài chỉ số học. Các bản ghi Gym thiếu câu trả lời lưu kèm cũng nằm ngoài phạm vi đo.</p>
          <p className="mt-1 text-sm leading-6 text-ink-soft">Tự chốt có câu trả lời được tính theo mốc nộp đã lưu. Bài trắng, bản nháp, lượt xem và thao tác chấm nằm ngoài chỉ số học.</p>
        </Panel>
      )}

      <VercelReport traffic={traffic} period={report.period} />

      {neon && (
        <Panel title="Bắt đầu học và quay lại">
          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            <div className="rounded-md bg-panel-muted p-4">
              <h3 className="font-semibold">Bắt đầu học trong 7 ngày</h3>
              <p className="mt-1 text-sm"><Ratio numerator={neon.report.activation.activated} denominator={neon.report.activation.eligible} /></p>
              <p className="mt-2 text-sm font-medium">Đã tạo tài khoản ({format.format(neon.report.activation.eligible)}) → Đã có lượt học đầu ({format.format(neon.report.activation.activated)})</p>
              <p className="mt-2 text-sm leading-6 text-ink-soft">Mẫu gồm học viên mới trong kỳ đã đủ 168 giờ tại lúc chốt kỳ. Lượt học đầu phải từ lúc đăng ký đến trước khi đủ 168 giờ. Đang chờ đủ giờ {format.format(neon.report.activation.waiting)}.</p>
            </div>
            <div className="rounded-md bg-panel-muted p-4">
              <h3 className="font-semibold">Quay lại đúng ngày thứ 7</h3>
              <p className="mt-1 text-sm"><Ratio numerator={neon.report.retention.returned} denominator={neon.report.retention.eligible} /></p>
              <p className="mt-2 text-sm leading-6 text-ink-soft">Mẫu gồm học viên có lượt đầu trong kỳ và đã qua hết ngày thứ 7 sau ngày đầu. Tử số gồm những người có lượt học đúng ngày đó, theo lịch Việt Nam. Đang chờ hết ngày thứ 7 {format.format(neon.report.retention.waiting)}.</p>
            </div>
          </div>
          <p className="mt-3 text-sm leading-6 text-ink-soft">Lượt đầu là mốc sớm nhất trong toàn bộ lịch sử còn đối soát được từ các tính năng trên. Hồ sơ bị xóa và bản ghi cũ thiếu bằng chứng có thể làm dịch mốc đầu.</p>
        </Panel>
      )}

      <Panel title="Đánh giá đầu vào V2 · thử nghiệm">
        {pilot == null ? <p className="mt-2 text-sm text-ink-soft">{pilot === null ? "Tạm gián đoạn. Cần kiểm tra schema thử nghiệm." : "Chưa bật trong môi trường này."}</p> :
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-sm">
            {Object.entries(pilotLabels).map(([status, label]) => (
              <div key={status}><dt className="text-ink-soft">{label}</dt><dd className="text-xl font-semibold tabular-nums">{format.format(pilot.find(row => row.status === status)?.attempts ?? 0)}</dd></div>
            ))}
          </dl>}
        <p className="mt-2 text-sm leading-6 text-ink-soft">Ảnh chụp trạng thái hiện tại trong phạm vi học viên. Hệ thống chưa lưu mốc nộp ổn định phục vụ chuỗi ngày V2.</p>
      </Panel>
    </>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string | string[] }> }) {
  await requireContentAdmin();
  const { days: input } = await searchParams;
  const period = getAnalyticsPeriod(input);
  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <Link prefetch={false} href="/admin" className="text-sm font-semibold text-accent-strong">← Quản trị</Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Thống kê</h1>
          <p className="mt-1 text-sm leading-6 text-ink-soft">
            {displayDate(period.startDate)} – {displayDate(period.lastDate)} · ngày đã kết thúc theo giờ Việt Nam ({REPORT_TIME_ZONE}).
          </p>
        </div>
        <nav aria-label="Kỳ báo cáo" className="flex flex-wrap gap-1 rounded-md bg-panel-muted p-1">
          {REPORT_PERIODS.map(days => (
            <Link key={days} prefetch={false} href={`/admin/analytics?days=${days}`}
              aria-current={period.days === days ? "page" : undefined}
              className={`rounded px-3 py-2 text-sm font-semibold ${period.days === days ? "bg-accent text-on-accent" : "text-ink-soft hover:text-accent-strong"}`}>{days} ngày</Link>
          ))}
        </nav>
      </header>
      <Suspense key={period.startDate} fallback={<p role="status" className="surface rounded-lg p-5 text-sm text-ink-soft">Đang tải số liệu thống kê…</p>}>
        <Dashboard period={period} />
      </Suspense>
    </div>
  );
}
