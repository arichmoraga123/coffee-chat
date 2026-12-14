-- Underwriting Lab deal rooms (team, duel, syndicate, negotiate). Idempotent; touches no existing table data.

CREATE TABLE IF NOT EXISTS "LabRoom" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "hostId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open',
  "attemptId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabRoom_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "LabRoom_code_key" ON "LabRoom"("code");
CREATE INDEX IF NOT EXISTS "LabRoom_hostId_createdAt_idx" ON "LabRoom"("hostId", "createdAt");

CREATE TABLE IF NOT EXISTS "LabRoomMember" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "attemptId" TEXT,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabRoomMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "LabRoomMember_roomId_userId_key" ON "LabRoomMember"("roomId", "userId");
CREATE INDEX IF NOT EXISTS "LabRoomMember_userId_joinedAt_idx" ON "LabRoomMember"("userId", "joinedAt");
CREATE INDEX IF NOT EXISTS "LabRoomMember_attemptId_idx" ON "LabRoomMember"("attemptId");

CREATE TABLE IF NOT EXISTS "LabRoomMessage" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "data" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabRoomMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LabRoomMessage_roomId_createdAt_idx" ON "LabRoomMessage"("roomId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "LabRoom" ADD CONSTRAINT "LabRoom_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "LabRoomMember" ADD CONSTRAINT "LabRoomMember_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "LabRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "LabRoomMember" ADD CONSTRAINT "LabRoomMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "LabRoomMessage" ADD CONSTRAINT "LabRoomMessage_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "LabRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "LabRoomMessage" ADD CONSTRAINT "LabRoomMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
