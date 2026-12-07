-- MatFlow pending schema migration (additive, non-destructive), 2026-12-06.
-- First class on a phone: an owner can add a student by name only, and send
-- them a personal link that connects the roster entry to their app account.
--
-- What changes on "Member":
--   * email may be empty (a hand-added student without an email). Existing
--     rows keep their email; nothing is rewritten.
--   * claimTokenHash / claimTokenExpiresAt hold the SHA-256 of a personal link
--     and when it stops working. Empty for every existing row.
--
-- ORDER MATTERS. Apply this BEFORE the code that uses it deploys: the new
-- Prisma client reads these columns on Member. The current code ignores them
-- and never writes an empty email, so applying early is safe.
--
-- Apply (production only on Frank's go):
--   psql "$DIRECT_URL" -f prisma/PENDING_MIGRATION_2026-12-06_ROSTER_CLAIM.sql
-- Do NOT use `prisma db push` against production.
-- Requires the 2026-11-08 PLATFORM_ADMIN migration to be applied first.
--
-- Undo (only while no row has an empty email or a link):
--   DROP INDEX IF EXISTS "Member_claimTokenHash_key";
--   ALTER TABLE "Member" DROP COLUMN IF EXISTS "claimTokenHash",
--     DROP COLUMN IF EXISTS "claimTokenExpiresAt", ALTER COLUMN "email" SET NOT NULL;

BEGIN;

ALTER TABLE "Member" ADD COLUMN IF NOT EXISTS "claimTokenExpiresAt" TIMESTAMP(3);
ALTER TABLE "Member" ADD COLUMN IF NOT EXISTS "claimTokenHash" TEXT;
ALTER TABLE "Member" ALTER COLUMN "email" DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "Member_claimTokenHash_key" ON "Member"("claimTokenHash");

COMMIT;
