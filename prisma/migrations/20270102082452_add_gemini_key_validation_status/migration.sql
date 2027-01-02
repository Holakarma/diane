-- CreateEnum
CREATE TYPE "GeminiKeyStatus" AS ENUM ('UNCHECKED', 'VALID', 'INVALID', 'LOCATION_UNSUPPORTED', 'ERROR');

-- AlterTable
ALTER TABLE "gemini_configs" ADD COLUMN     "validated_at" TIMESTAMP(3),
ADD COLUMN     "validation_error" TEXT,
ADD COLUMN     "validation_status" "GeminiKeyStatus" NOT NULL DEFAULT 'UNCHECKED';
