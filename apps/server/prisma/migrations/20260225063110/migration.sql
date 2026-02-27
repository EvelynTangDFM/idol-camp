/*
  Warnings:

  - Added the required column `privateStats` to the `Idol` table without a default value. This is not possible if the table is not empty.
  - Added the required column `publicStats` to the `Idol` table without a default value. This is not possible if the table is not empty.
  - Added the required column `traits` to the `Idol` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Idol" ADD COLUMN     "privateStats" JSONB NOT NULL,
ADD COLUMN     "publicStats" JSONB NOT NULL,
ADD COLUMN     "storyFlags" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "traits" JSONB NOT NULL;

-- CreateTable
CREATE TABLE "Schedule" (
    "id" TEXT NOT NULL,
    "idolId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "activity" TEXT NOT NULL,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Schedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventLog" (
    "id" TEXT NOT NULL,
    "idolId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MINOR',
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "content" JSONB NOT NULL,

    CONSTRAINT "EventLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "idolId" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isDecision" BOOLEAN NOT NULL DEFAULT false,
    "readStatus" TEXT DEFAULT 'sent',
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StorylineTemplate" (
    "id" TEXT NOT NULL,
    "triggerDay" INTEGER NOT NULL,
    "triggerCond" JSONB,
    "source" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StorylineTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketActionTemplate" (
    "id" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "costFunds" INTEGER NOT NULL,
    "checkRule" JSONB NOT NULL,
    "successOutcome" JSONB NOT NULL,
    "failureOutcome" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MarketActionTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PersonaTag" (
    "id" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "rarity" TEXT NOT NULL,
    "traitMods" JSONB NOT NULL,
    "skillMods" JSONB NOT NULL,
    "description" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PersonaTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduleActivityConfig" (
    "id" TEXT NOT NULL,
    "activity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "durationHours" DOUBLE PRECISION NOT NULL,
    "baseRewards" JSONB NOT NULL,
    "baseCosts" JSONB NOT NULL,
    "isTraining" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ScheduleActivityConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Schedule_idolId_startTime_idx" ON "Schedule"("idolId", "startTime");

-- CreateIndex
CREATE INDEX "EventLog_idolId_timestamp_idx" ON "EventLog"("idolId", "timestamp");

-- CreateIndex
CREATE INDEX "Message_idolId_timestamp_idx" ON "Message"("idolId", "timestamp");

-- CreateIndex
CREATE INDEX "StorylineTemplate_triggerDay_isActive_idx" ON "StorylineTemplate"("triggerDay", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "StorylineTemplate_triggerDay_source_key" ON "StorylineTemplate"("triggerDay", "source");

-- CreateIndex
CREATE UNIQUE INDEX "MarketActionTemplate_actionId_key" ON "MarketActionTemplate"("actionId");

-- CreateIndex
CREATE UNIQUE INDEX "PersonaTag_tagId_key" ON "PersonaTag"("tagId");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduleActivityConfig_activity_key" ON "ScheduleActivityConfig"("activity");

-- CreateIndex
CREATE INDEX "Idol_userId_idx" ON "Idol"("userId");

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_idolId_fkey" FOREIGN KEY ("idolId") REFERENCES "Idol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventLog" ADD CONSTRAINT "EventLog_idolId_fkey" FOREIGN KEY ("idolId") REFERENCES "Idol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_idolId_fkey" FOREIGN KEY ("idolId") REFERENCES "Idol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
