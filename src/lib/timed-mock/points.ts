const pointFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function formatMockPoints(points: number, scale: number) {
  return pointFormat.format(points / scale);
}
