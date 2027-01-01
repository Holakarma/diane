-- CreateEnum
CREATE TYPE "RecurrenceFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');

-- AlterTable
ALTER TABLE "reminders" ADD COLUMN     "recurrence_day_of_month" INTEGER,
ADD COLUMN     "recurrence_days_of_week" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "recurrence_frequency" "RecurrenceFrequency",
ADD COLUMN     "recurrence_interval" INTEGER,
ADD COLUMN     "recurrence_month" INTEGER,
ADD COLUMN     "recurrence_time" TEXT;
