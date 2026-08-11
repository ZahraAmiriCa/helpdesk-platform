-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "aiToolsUsed" TEXT[] DEFAULT ARRAY[]::TEXT[];
