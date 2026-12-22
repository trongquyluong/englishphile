export const REPORT_TIME_ZONE = "Asia/Ho_Chi_Minh";
export const REPORT_PERIODS = [7, 30, 90] as const;
export type PeriodDays = (typeof REPORT_PERIODS)[number];

const DAY_MS = 86_400_000;
const vietnamDate = new Intl.DateTimeFormat("sv-SE", { timeZone: REPORT_TIME_ZONE, dateStyle: "short" });

export function addCalendarDays(date: string, days: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + days * DAY_MS).toISOString().slice(0, 10);
}

export function getAnalyticsPeriod(input: unknown, asOf = new Date()) {
  const days = input === "7" ? 7 : input === "90" ? 90 : 30;
  const endDate = vietnamDate.format(asOf);
  const startDate = addCalendarDays(endDate, -days);
  const lastDate = addCalendarDays(endDate, -1);
  return { days, startDate, endDate, lastDate, asOf,
    dates: Array.from({ length: days }, (_, index) => addCalendarDays(startDate, index)),
  };
}

export type AnalyticsPeriod = ReturnType<typeof getAnalyticsPeriod>;
