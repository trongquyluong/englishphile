const seasonStart = Date.parse("2026-12-09T00:00:00+07:00");
const seasonEnd = Date.parse("2026-12-27T00:00:00+07:00");

export function christmasActive(now = Date.now()) {
  if (process.env.VERCEL_ENV !== "production" && process.env.ENGLISHPHILE_CHRISTMAS_PREVIEW === "1") return true;
  return now >= seasonStart && now < seasonEnd;
}
