-- CreateEnum
CREATE TYPE "RecyclableLevel" AS ENUM ('NONE', 'LOW', 'MEDIUM', 'HIGH');

-- AlterEnum
BEGIN;
CREATE TYPE "ReportStatus_new" AS ENUM ('PENDING', 'IN_PROGRESS', 'RESOLVED');
ALTER TABLE "Report" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "IncendioReport" ALTER COLUMN "status" TYPE "ReportStatus_new" USING ("status"::text::"ReportStatus_new");
ALTER TABLE "DesagueReport" ALTER COLUMN "status" TYPE "ReportStatus_new" USING ("status"::text::"ReportStatus_new");
ALTER TYPE "ReportStatus" RENAME TO "ReportStatus_old";
ALTER TYPE "ReportStatus_new" RENAME TO "ReportStatus";
DROP TYPE "ReportStatus_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "Report" DROP CONSTRAINT "Report_assigned_to_id_fkey";

-- DropTable
DROP TABLE "Report";

-- CreateTable
CREATE TABLE "IncendioReport" (
    "id" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_to_id" TEXT,

    CONSTRAINT "IncendioReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesagueReport" (
    "id" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_to_id" TEXT,

    CONSTRAINT "DesagueReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BasuraReport" (
    "id" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "recyclableCount" INTEGER NOT NULL DEFAULT 0,
    "nonRecyclableCount" INTEGER NOT NULL DEFAULT 0,
    "level" "RecyclableLevel" NOT NULL DEFAULT 'NONE',
    "items" JSONB,
    "aiSummary" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BasuraReport_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "IncendioReport" ADD CONSTRAINT "IncendioReport_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesagueReport" ADD CONSTRAINT "DesagueReport_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

