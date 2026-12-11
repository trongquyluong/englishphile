CREATE TYPE "GymSchoolLevel" AS ENUM ('THCS', 'THPT');
CREATE TYPE "GymBank" AS ENUM ('LISTENING', 'READING', 'WRITING', 'LEXICO');

ALTER TABLE "Problem"
  ADD COLUMN "sourceTitle" TEXT,
  ADD COLUMN "gymLevel" "GymSchoolLevel",
  ADD COLUMN "gymBank" "GymBank",
  ADD COLUMN "gymNumber" INTEGER,
  ADD CONSTRAINT "Problem_gym_identity_check" CHECK (
    ("gymLevel" IS NULL AND "gymBank" IS NULL AND "gymNumber" IS NULL) OR
    ("gymLevel" IS NOT NULL AND "gymBank" IS NOT NULL AND "gymNumber" IS NOT NULL AND "gymNumber" > 0 AND "sourceTitle" IS NOT NULL)
  );

CREATE UNIQUE INDEX "Problem_gymLevel_gymBank_gymNumber_key"
  ON "Problem"("gymLevel", "gymBank", "gymNumber");

CREATE TABLE "GymNumberCounter" (
  "level" "GymSchoolLevel" NOT NULL,
  "bank" "GymBank" NOT NULL,
  "lastNumber" INTEGER NOT NULL CHECK ("lastNumber" > 0),
  CONSTRAINT "GymNumberCounter_pkey" PRIMARY KEY ("level", "bank")
);

-- The original Writing catalog has eight immutable prompt numbers per level.
INSERT INTO "GymNumberCounter" ("level", "bank", "lastNumber")
VALUES ('THCS', 'WRITING', 8), ('THPT', 'WRITING', 8);

CREATE FUNCTION maintain_gym_problem_identity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  derived_bank "GymBank";
BEGIN
  derived_bank := CASE NEW."skillType"::text
    WHEN 'READING' THEN 'READING'::"GymBank"
    WHEN 'LISTENING' THEN 'LISTENING'::"GymBank"
    WHEN 'WRITING' THEN 'WRITING'::"GymBank"
    ELSE 'LEXICO'::"GymBank"
  END;

  IF TG_OP = 'UPDATE' AND OLD."gymNumber" IS NOT NULL THEN
    IF NEW."gymLevel" IS DISTINCT FROM OLD."gymLevel"
      OR NEW."gymNumber" IS DISTINCT FROM OLD."gymNumber"
      OR NEW."gymBank" IS DISTINCT FROM OLD."gymBank"
      OR derived_bank IS DISTINCT FROM OLD."gymBank"
    THEN
      RAISE EXCEPTION 'An assigned Gym identity cannot be changed' USING ERRCODE = '23514';
    END IF;
    IF NEW."title" IS DISTINCT FROM OLD."title" THEN
      NEW."sourceTitle" := NEW."title";
    END IF;
    NEW."title" := OLD."title";
    RETURN NEW;
  END IF;

  IF NEW."gymLevel" IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW."gymBank" IS NOT NULL AND NEW."gymBank" IS DISTINCT FROM derived_bank THEN
    RAISE EXCEPTION 'The Gym bank does not match the problem skill' USING ERRCODE = '23514';
  END IF;

  -- Serialize numbered writes, including multi-group imports in different orders.
  PERFORM pg_advisory_xact_lock(768905103, 1);

  NEW."gymBank" := derived_bank;
  NEW."sourceTitle" := COALESCE(NEW."sourceTitle", NEW."title");
  IF NEW."gymNumber" IS NULL THEN
    INSERT INTO "GymNumberCounter" ("level", "bank", "lastNumber")
      VALUES (NEW."gymLevel", NEW."gymBank", 1)
    ON CONFLICT ("level", "bank") DO UPDATE
      SET "lastNumber" = "GymNumberCounter"."lastNumber" + 1
    RETURNING "lastNumber" INTO NEW."gymNumber";
  ELSE
    INSERT INTO "GymNumberCounter" ("level", "bank", "lastNumber")
      VALUES (NEW."gymLevel", NEW."gymBank", NEW."gymNumber")
    ON CONFLICT ("level", "bank") DO UPDATE
      SET "lastNumber" = GREATEST("GymNumberCounter"."lastNumber", EXCLUDED."lastNumber");
  END IF;
  NEW."title" := '[' || NEW."gymLevel" || '] ' || NEW."gymBank" || ' ' || NEW."gymNumber";
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Problem_gym_identity"
BEFORE INSERT OR UPDATE OF "gymLevel", "gymNumber", "gymBank", "title", "skillType" ON "Problem"
FOR EACH ROW EXECUTE FUNCTION maintain_gym_problem_identity();
