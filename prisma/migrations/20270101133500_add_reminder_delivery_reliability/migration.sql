-- DropIndex
DROP INDEX IF EXISTS "reminders_status_remind_at_idx";

-- AlterTable
ALTER TABLE "reminders" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "locked_at" TIMESTAMP(3),
ADD COLUMN     "next_attempt_at" TIMESTAMP(3);

-- Backfill existing rows safely
UPDATE "reminders" SET "next_attempt_at" = "remind_at" WHERE "next_attempt_at" IS NULL;

ALTER TABLE "reminders" ALTER COLUMN "next_attempt_at" SET NOT NULL;

-- CreateIndex
CREATE INDEX "reminders_status_next_attempt_at_idx" ON "reminders"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "reminders_status_locked_at_idx" ON "reminders"("status", "locked_at");
