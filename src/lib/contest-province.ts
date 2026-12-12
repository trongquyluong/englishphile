// Archive codes follow the locality named in the source, including historical provinces.
const provinceLabels = {
  "an-giang": "An Giang",
  "ba-ria-vung-tau": "Bà Rịa – Vũng Tàu",
  "bac-giang": "Bắc Giang",
  "bac-kan": "Bắc Kạn",
  "bac-lieu": "Bạc Liêu",
  "bac-ninh": "Bắc Ninh",
  "ben-tre": "Bến Tre",
  "binh-dinh": "Bình Định",
  "binh-duong": "Bình Dương",
  "binh-phuoc": "Bình Phước",
  "binh-thuan": "Bình Thuận",
  "ca-mau": "Cà Mau",
  "can-tho": "Cần Thơ",
  "cao-bang": "Cao Bằng",
  "da-nang": "Đà Nẵng",
  "dak-lak": "Đắk Lắk",
  "dak-nong": "Đắk Nông",
  "dien-bien": "Điện Biên",
  "dong-nai": "Đồng Nai",
  "dong-thap": "Đồng Tháp",
  "gia-lai": "Gia Lai",
  "ha-giang": "Hà Giang",
  "ha-nam": "Hà Nam",
  "ha-noi": "Hà Nội",
  "ha-tinh": "Hà Tĩnh",
  "hai-duong": "Hải Dương",
  "hai-phong": "Hải Phòng",
  "hau-giang": "Hậu Giang",
  "hoa-binh": "Hòa Bình",
  "ho-chi-minh": "TP. Hồ Chí Minh",
  hue: "Huế",
  "hung-yen": "Hưng Yên",
  "khanh-hoa": "Khánh Hòa",
  "kien-giang": "Kiên Giang",
  "kon-tum": "Kon Tum",
  "lai-chau": "Lai Châu",
  "lam-dong": "Lâm Đồng",
  "lang-son": "Lạng Sơn",
  "lao-cai": "Lào Cai",
  "long-an": "Long An",
  "nam-dinh": "Nam Định",
  "nghe-an": "Nghệ An",
  "ninh-binh": "Ninh Bình",
  "ninh-thuan": "Ninh Thuận",
  "phu-tho": "Phú Thọ",
  "phu-yen": "Phú Yên",
  "quang-binh": "Quảng Bình",
  "quang-nam": "Quảng Nam",
  "quang-ngai": "Quảng Ngãi",
  "quang-ninh": "Quảng Ninh",
  "quang-tri": "Quảng Trị",
  "soc-trang": "Sóc Trăng",
  "son-la": "Sơn La",
  "tay-ninh": "Tây Ninh",
  "thai-binh": "Thái Bình",
  "thai-nguyen": "Thái Nguyên",
  "thanh-hoa": "Thanh Hóa",
  "tien-giang": "Tiền Giang",
  "tra-vinh": "Trà Vinh",
  "tuyen-quang": "Tuyên Quang",
  "vinh-long": "Vĩnh Long",
  "vinh-phuc": "Vĩnh Phúc",
  "yen-bai": "Yên Bái",
} as const;

export type ContestProvinceCode = keyof typeof provinceLabels;

export function isContestProvinceCode(value: unknown): value is ContestProvinceCode {
  return typeof value === "string" && Object.hasOwn(provinceLabels, value);
}

export function contestProvinceOptions(contests: readonly { provinceCode: string | null }[]) {
  const codes = new Set(contests.map(contest => contest.provinceCode).filter(isContestProvinceCode));
  return [...codes].map(code => ({ code, label: provinceLabels[code] }))
    .sort((a, b) => a.label.localeCompare(b.label, "vi"));
}
