BEGIN;

ALTER TABLE "Contest" ADD COLUMN "provinceCode" TEXT;

-- Match reviewed editions from the legacy source registry and archive manifests by slug.
-- National, multi-province and unverified editions keep a null province.
UPDATE "Contest" AS contest
SET "provinceCode" = source.code
FROM (VALUES
  ('hsg-tieng-anh-9-ha-noi-2025-2026', 'ha-noi'),
  ('chuyen-anh-vao-10-ha-noi-2012-2013', 'ha-noi'),
  ('hsg-tieng-anh-12-ha-noi-2011-2012', 'ha-noi'),
  ('hsg-tieng-anh-9-nghe-an-2026-2027-bang-a', 'nghe-an'),
  ('hsg-tieng-anh-thpt-hai-phong-2026-2027-bang-b', 'hai-phong'),
  ('hsg-anh-thcs-hung-yen-2026-2027', 'hung-yen'),
  ('hsg-anh-9-da-nang-2025-2026', 'da-nang'),
  ('chuyen-anh-vao-10-hcm-2006-2007', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2007-2008', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2009-2010', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2010-2011', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2011-2012', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2012-2013', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2014-2015', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2017-2018', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2019-2020', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-ptnk-2021-2022', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2022-2023', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2023-2024', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2024-2025', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-hcm-2025-2026', 'ho-chi-minh'),
  ('chuyen-anh-vao-10-thuc-hanh-dhsp-hcm-2015-2016', 'ho-chi-minh'),
  ('hsg-tieng-anh-12-hcm-2010-2011', 'ho-chi-minh'),
  ('hsg-tieng-anh-12-hcm-2012-2013', 'ho-chi-minh'),
  ('hsg-tieng-anh-12-hcm-2013-2014', 'ho-chi-minh'),
  ('hsg-tieng-anh-12-hcm-2014-2015', 'ho-chi-minh'),
  ('hsg-tieng-anh-12-hcm-2016-2017', 'ho-chi-minh'),
  ('hsg-tieng-anh-9-hcm-2009-2010', 'ho-chi-minh'),
  ('hsg-tieng-anh-9-hcm-2010-2011', 'ho-chi-minh'),
  ('hsg-tieng-anh-9-hcm-2011-2012', 'ho-chi-minh'),
  ('hsg-tieng-anh-9-hcm-2012-2013', 'ho-chi-minh'),
  ('hsg-tieng-anh-9-hcm-2013-2014', 'ho-chi-minh'),
  ('hsg-tieng-anh-9-quan-10-hcm-2009-2010', 'ho-chi-minh'),
  ('hsg-tieng-anh-9-quan-5-hcm-2009-2010', 'ho-chi-minh')
) AS source(slug, code)
WHERE contest."slug" = source.slug AND contest."contestType" = 'PAST_EXAM';

COMMIT;
