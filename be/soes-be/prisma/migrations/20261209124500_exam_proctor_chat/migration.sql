-- CreateEnum
CREATE TYPE "ProctorChatSenderRole" AS ENUM ('STUDENT', 'PROCTOR');

-- CreateTable
CREATE TABLE "ExamProctorMessage" (
    "id" TEXT NOT NULL,
    "examScheduleId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "attemptId" TEXT,
    "senderUserId" TEXT NOT NULL,
    "senderRole" "ProctorChatSenderRole" NOT NULL,
    "content" VARCHAR(2000) NOT NULL,
    "attachmentObjectName" TEXT,
    "attachmentMimeType" TEXT,
    "storageProvider" TEXT,
    "readByProctorAt" TIMESTAMP(3),
    "readByStudentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamProctorMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamProctorMessage_examScheduleId_studentId_createdAt_idx" ON "ExamProctorMessage"("examScheduleId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "ExamProctorMessage_examScheduleId_readByProctorAt_idx" ON "ExamProctorMessage"("examScheduleId", "readByProctorAt");

-- CreateIndex
CREATE INDEX "ExamProctorMessage_studentId_examScheduleId_readByStudentAt_idx" ON "ExamProctorMessage"("studentId", "examScheduleId", "readByStudentAt");

-- CreateIndex
CREATE INDEX "ExamProctorMessage_attemptId_idx" ON "ExamProctorMessage"("attemptId");

-- AddForeignKey
ALTER TABLE "ExamProctorMessage" ADD CONSTRAINT "ExamProctorMessage_examScheduleId_fkey" FOREIGN KEY ("examScheduleId") REFERENCES "ExamSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamProctorMessage" ADD CONSTRAINT "ExamProctorMessage_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamProctorMessage" ADD CONSTRAINT "ExamProctorMessage_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamProctorMessage" ADD CONSTRAINT "ExamProctorMessage_senderUserId_fkey" FOREIGN KEY ("senderUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
