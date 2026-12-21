-- Review and apply before deploying the student journal. Existing schedule
-- booleans are preferences only. Never backfill explicit consent from them.
BEGIN;
ALTER TABLE "Student"
  ALTER COLUMN "shareSchedule" SET DEFAULT false,
  ALTER COLUMN "showFriendsSchedule" SET DEFAULT false,
  ADD COLUMN IF NOT EXISTS "sharingOptInAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "sharingMemberId" TEXT,
  ADD COLUMN IF NOT EXISTS "focusMove" TEXT,
  ADD COLUMN IF NOT EXISTS "focusCue" TEXT;
ALTER TABLE "TrainingSession"
  ADD COLUMN IF NOT EXISTS "requestId" TEXT,
  ADD COLUMN IF NOT EXISTS "source" TEXT,
  ADD COLUMN IF NOT EXISTS "focusMove" TEXT,
  ADD COLUMN IF NOT EXISTS "focusReps" INTEGER;
-- Existing sessions have null request IDs and remain independent.
CREATE UNIQUE INDEX IF NOT EXISTS "TrainingSession_studentId_requestId_key"
  ON "TrainingSession" ("studentId", "requestId");
COMMIT;
