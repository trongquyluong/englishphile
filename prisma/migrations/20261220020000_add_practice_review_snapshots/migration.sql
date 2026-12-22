-- Existing attempts keep their stored learner results with a NULL snapshot.
ALTER TABLE "SubmissionAnswer" ADD COLUMN "reviewSnapshot" JSONB;
ALTER TABLE "Question" ADD COLUMN "reviewRevision" UUID NOT NULL DEFAULT gen_random_uuid();

CREATE FUNCTION refresh_question_review_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN
    NEW."reviewRevision" := gen_random_uuid();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Question_refresh_review_revision"
BEFORE UPDATE ON "Question"
FOR EACH ROW EXECUTE FUNCTION refresh_question_review_revision();

CREATE FUNCTION preserve_submission_review_snapshot() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."reviewSnapshot" IS DISTINCT FROM OLD."reviewSnapshot" THEN
    RAISE EXCEPTION 'Submission review snapshot is immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "SubmissionAnswer_preserve_review_snapshot"
BEFORE UPDATE OF "reviewSnapshot" ON "SubmissionAnswer"
FOR EACH ROW EXECUTE FUNCTION preserve_submission_review_snapshot();
