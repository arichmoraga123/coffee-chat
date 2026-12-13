-- Underwriting Lab: one new table for case attempts. Idempotent; touches no existing table data.

CREATE TABLE IF NOT EXISTS "LabAttempt" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "caseVersion" INTEGER NOT NULL,
  "calcVersion" INTEGER NOT NULL,
  "mode" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "seed" INTEGER NOT NULL DEFAULT 0,
  "timeLimitSec" INTEGER,
  "deadlineAt" TIMESTAMP(3),
  "rev" INTEGER NOT NULL DEFAULT 0,
  "state" JSONB NOT NULL,
  "grading" JSONB NOT NULL,
  "score" JSONB,
  "totalScore" DOUBLE PRECISION,
  "parentId" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submittedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabAttempt_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LabAttempt_userId_caseId_status_idx" ON "LabAttempt"("userId", "caseId", "status");
CREATE INDEX IF NOT EXISTS "LabAttempt_userId_updatedAt_idx" ON "LabAttempt"("userId", "updatedAt");

DO $$ BEGIN
  ALTER TABLE "LabAttempt" ADD CONSTRAINT "LabAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
