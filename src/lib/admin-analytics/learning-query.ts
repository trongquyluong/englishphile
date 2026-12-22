import { gymMockAttemptPrefix } from "@/lib/timed-mock/attempt-scope";
import { Prisma } from "@prisma/client";
import { ERROR_ANSWER_FIELDS, WRITING_ANSWER_FIELDS } from "./answer-evidence";
import type { AnalyticsPeriod } from "./period";

export const LEARNING_FEATURES = ["gym", "diagnostic", "contest", "mock", "writing"] as const;
export type LearningFeature = (typeof LEARNING_FEATURES)[number];

export type LearningReport = {
  accounts: { total: number; admins: number; qa: number; learners: number; newLearners: number; verified: number; newVerified: number };
  learning: { learners: number; submissions: number; yesterday: number; last7: number; last30: number };
  daily: { date: string; learners: number; submissions: number; signups: number }[];
  features: { feature: LearningFeature; learners: number; submissions: number }[];
  activation: { eligible: number; activated: number; waiting: number };
  retention: { eligible: number; returned: number; waiting: number };
  diagnosticUncertain: number;
};

// ECMAScript trim whitespace. A wrong answer still counts; structured answers
// use only learner-entered fields from their stored contracts.
const WHITESPACE = "[[:space:]\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]";
function hasText(text: Prisma.Sql) {
  return Prisma.sql`regexp_replace(${text}, ${WHITESPACE}, '', 'g') <> ''`;
}

function hasAnswer(answer: Prisma.Sql, fields: string[]) {
  const record = Prisma.sql`CASE WHEN jsonb_typeof(${answer}) = 'object' THEN ${answer} ELSE '{}'::jsonb END`;
  return Prisma.sql`(jsonb_typeof(${answer}) = 'number'
    OR (jsonb_typeof(${answer}) = 'string' AND ${hasText(Prisma.sql`${answer} #>> '{}'`)})
    OR EXISTS (SELECT 1 FROM jsonb_each(${record}) AS field(key, value)
      WHERE field.key IN (${Prisma.join(fields)}) AND jsonb_typeof(field.value) = 'string'
        AND ${hasText(Prisma.sql`field.value #>> '{}'`)}))`;
}

const practiceFields = [...ERROR_ANSWER_FIELDS, ...WRITING_ANSWER_FIELDS];

function accountCohorts(ownerEmail: string, qaIds: string[]) {
  const isQa = qaIds.length ? Prisma.sql`u.id IN (${Prisma.join(qaIds)})` : Prisma.sql`false`;
  return Prisma.sql`SELECT u.id, u."createdAt" AS registered_at, u."emailVerifiedAt" AS verified_at,
    CASE WHEN u.role = 'ADMIN' OR
      (${ownerEmail} <> '' AND lower(regexp_replace(u.email, ${"^" + WHITESPACE + "+|" + WHITESPACE + "+$"}, '', 'g')) = ${ownerEmail})
      THEN 'admin'
      WHEN ${isQa} THEN 'qa' ELSE 'learner' END AS cohort
    FROM "User" u`;
}

export function pilotQuery(ownerEmail: string, qaIds: string[]) {
  return Prisma.sql`WITH accounts AS (${accountCohorts(ownerEmail, qaIds)})
    SELECT p.status::text AS status, count(*)::int AS attempts
    FROM "DiagnosticV2Attempt" p JOIN accounts a ON a.id = p."userId"
    WHERE a.cohort = 'learner' GROUP BY p.status`;
}

// Prisma DateTime here is TIMESTAMP(3) without time zone, storing UTC.
// Convert only boundaries for predicates, preserving the timestamp column types.
export function learningQuery(period: AnalyticsPeriod, ownerEmail: string, qaIds: string[]) {
  return Prisma.sql`
    WITH dates AS (
      SELECT ${period.startDate}::date AS first_day, ${period.endDate}::date AS end_day,
        ${period.asOf.toISOString().slice(0, -1)}::timestamp AS as_of
    ), bounds AS (
      SELECT *,
        first_day::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AT TIME ZONE 'UTC' AS start_at,
        end_day::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AT TIME ZONE 'UTC' AS end_at
      FROM dates
    ), accounts AS MATERIALIZED (
      ${accountCohorts(ownerEmail, qaIds)}
    ), learners AS MATERIALIZED (
      SELECT id, registered_at, verified_at FROM accounts WHERE cohort = 'learner'
    ), diagnostic AS MATERIALIZED (
      SELECT d."userId" AS user_id, d."completedAt" AS activity_at,
        d."recommendationJson" -> 'hasNonBlankAnswer' AS evidence,
        COALESCE(d.score > 0, false) AS had_correct_answer
      FROM "DiagnosticAttempt" d JOIN learners l ON l.id = d."userId" CROSS JOIN bounds b
      WHERE d.status IN ('COMPLETED', 'NEEDS_REVIEW') AND d."completedAt" < b.end_at
    ), activity AS MATERIALIZED (
      SELECT s."userId" AS user_id, s."createdAt" AS activity_at, 'gym' AS feature
      FROM "Submission" s JOIN learners l ON l.id = s."userId" CROSS JOIN bounds b
      WHERE s.mode IN ('SINGLE_PROBLEM', 'RANDOM_PRACTICE') AND s."createdAt" < b.end_at
        AND NOT EXISTS (SELECT 1 FROM "AssignmentProblemSubmission" p WHERE p."submissionId" = s.id)
        AND EXISTS (
          SELECT 1 FROM "SubmissionAnswer" a WHERE a."submissionId" = s.id
            AND ${hasAnswer(Prisma.sql`a."studentAnswer"`, practiceFields)}
        )
      UNION ALL
      SELECT user_id, activity_at, 'diagnostic' FROM diagnostic
      WHERE evidence = 'true'::jsonb OR (evidence IS NULL AND had_correct_answer)
      UNION ALL
      SELECT c."userId", c."submittedAt", 'contest'
      FROM "ContestAttempt" c JOIN learners l ON l.id = c."userId" CROSS JOIN bounds b
      WHERE c.status IN ('SUBMITTED', 'LATE', 'NEEDS_REVIEW') AND c."submittedAt" < b.end_at
        AND EXISTS (
          SELECT 1
          FROM (VALUES (c."answersJson" -> 'problems'), (c."answersJson" -> 'sectionResults')) AS section(items)
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(section.items) = 'array' THEN section.items ELSE '[]'::jsonb END
          ) AS item(value)
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(item.value -> 'results') = 'array' THEN item.value -> 'results' ELSE '[]'::jsonb END
          ) AS result(value)
          WHERE ${hasAnswer(Prisma.sql`(result.value -> 'studentAnswer')`, practiceFields)}
        )
      UNION ALL
      SELECT m."userId", m."submittedAt", CASE WHEN m.id LIKE ${gymMockAttemptPrefix + "%"} THEN 'gym' ELSE 'mock' END
      FROM "TimedMockAttempt" m JOIN learners l ON l.id = m."userId" CROSS JOIN bounds b
      WHERE m."submittedAt" < b.end_at AND EXISTS (
        SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(m.answers) = 'object' THEN m.answers ELSE '{}'::jsonb END) AS a(key, answer)
        WHERE ${hasAnswer(Prisma.sql`a.answer`, ["line", "mistake", "correction", "text"])}
      )
      UNION ALL
      SELECT w."userId", w."createdAt", 'writing'
      FROM "WritingSubmission" w JOIN learners l ON l.id = w."userId" CROSS JOIN bounds b
      WHERE w."createdAt" < b.end_at AND jsonb_typeof(w."resultJson") = 'object' AND ${hasText(Prisma.sql`w."essayText"`)}
    ), selected AS MATERIALIZED (
      SELECT user_id, feature, (activity_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day
      FROM activity CROSS JOIN bounds WHERE activity_at >= start_at
    ), daily AS (
      SELECT day, count(DISTINCT user_id)::int AS learners, count(*)::int AS submissions FROM selected GROUP BY day
    ), daily_signups AS (
      SELECT (registered_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*)::int AS signups
      FROM learners CROSS JOIN bounds WHERE registered_at >= start_at AND registered_at < end_at GROUP BY 1
    ), first_activity AS (
      SELECT user_id, min(activity_at) AS first_at FROM activity GROUP BY user_id
    ), retention_cohort AS (
      SELECT f.user_id, (f.first_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 7 AS return_day
      FROM first_activity f CROSS JOIN bounds b WHERE f.first_at >= b.start_at
    ), retained AS (
      SELECT r.return_day, s.user_id IS NOT NULL AS returned
      FROM retention_cohort r
      LEFT JOIN (SELECT DISTINCT user_id, day FROM selected) s ON s.user_id = r.user_id AND s.day = r.return_day
    )
    SELECT jsonb_build_object(
      'accounts', (SELECT jsonb_build_object(
        'total', count(*), 'admins', count(*) FILTER (WHERE cohort = 'admin'), 'qa', count(*) FILTER (WHERE cohort = 'qa'),
        'learners', count(*) FILTER (WHERE cohort = 'learner'),
        'verified', count(*) FILTER (WHERE cohort = 'learner' AND verified_at <= b.as_of),
        'newLearners', count(*) FILTER (WHERE cohort = 'learner' AND registered_at >= b.start_at AND registered_at < b.end_at),
        'newVerified', count(*) FILTER (WHERE cohort = 'learner' AND registered_at >= b.start_at AND registered_at < b.end_at AND verified_at <= b.as_of)
      ) FROM accounts CROSS JOIN bounds b),
      'learning', (SELECT jsonb_build_object(
        'learners', count(DISTINCT user_id) FILTER (WHERE activity_at >= b.start_at),
        'submissions', count(*) FILTER (WHERE activity_at >= b.start_at),
        'yesterday', count(DISTINCT user_id) FILTER (WHERE activity_at >= b.end_at - interval '1 day'),
        'last7', count(DISTINCT user_id) FILTER (WHERE activity_at >= b.end_at - interval '7 days'),
        'last30', count(DISTINCT user_id) FILTER (WHERE activity_at >= b.end_at - interval '30 days')
      ) FROM activity CROSS JOIN bounds b),
      'daily', (SELECT jsonb_agg(jsonb_build_object(
        'date', to_char(b.first_day + i.day_index, 'YYYY-MM-DD'),
        'learners', coalesce(d.learners, 0), 'submissions', coalesce(d.submissions, 0), 'signups', coalesce(s.signups, 0)
      ) ORDER BY i.day_index) FROM bounds b CROSS JOIN LATERAL generate_series(0, b.end_day - b.first_day - 1) AS i(day_index)
      LEFT JOIN daily d ON d.day = b.first_day + i.day_index LEFT JOIN daily_signups s ON s.day = b.first_day + i.day_index),
      'features', (SELECT coalesce(jsonb_agg(jsonb_build_object('feature', feature, 'learners', learners, 'submissions', submissions)), '[]'::jsonb)
        FROM (SELECT feature, count(DISTINCT user_id) AS learners, count(*) AS submissions FROM selected GROUP BY feature) totals),
      'activation', (SELECT jsonb_build_object(
        'eligible', count(*) FILTER (WHERE l.registered_at + interval '7 days' <= b.end_at),
        'activated', count(*) FILTER (WHERE l.registered_at + interval '7 days' <= b.end_at
          AND f.first_at >= l.registered_at AND f.first_at < l.registered_at + interval '7 days'),
        'waiting', count(*) FILTER (WHERE l.registered_at + interval '7 days' > b.end_at)
      ) FROM learners l LEFT JOIN first_activity f ON f.user_id = l.id CROSS JOIN bounds b
      WHERE l.registered_at >= b.start_at AND l.registered_at < b.end_at),
      'retention', (SELECT jsonb_build_object(
        'eligible', count(*) FILTER (WHERE return_day < b.end_day),
        'returned', count(*) FILTER (WHERE return_day < b.end_day AND returned),
        'waiting', count(*) FILTER (WHERE return_day >= b.end_day)
      ) FROM retained CROSS JOIN bounds b),
      'diagnosticUncertain', (SELECT count(*) FROM diagnostic CROSS JOIN bounds b
        WHERE activity_at >= b.start_at AND evidence IS NULL AND NOT had_correct_answer)
    ) AS report
  `;
}
