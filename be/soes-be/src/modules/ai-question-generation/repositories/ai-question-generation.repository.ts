import type { Prisma } from "@prisma/client";
import prisma from "../../../lib/prisma";
import { AI_SOURCE_RETENTION_MS } from '../../../config/storage';
import { encryptField, encryptNullable } from "../../../lib/encryption";
import { sealExamOption } from "../../../lib/exam-option-secret";
import type { GeneratedQuestion } from "../schemas/generated-question.schema";
import type {
  GenerateQuestionsBody,
  SaveGeneratedQuestionsBody,
} from "../validators/ai-question-generation.validator";

export const findTeacherContext = (teacherId: string) =>
  prisma.teacher.findUnique({
    where: { id: teacherId },
    select: { id: true, departmentId: true },
  });

export const findSubjectForTeacher = (
  subjectId: string,
  departmentId: string,
) =>
  prisma.subject.findFirst({
    where: { id: subjectId, departmentId, status: "ACTIVE" },
    select: { id: true, name: true },
  });

export const findTopicsByIds = (topicIds: string[]) => prisma.learningTopic.findMany({
  where: { id: { in: topicIds } }, select: { id: true, subjectId: true },
});

export const listAvailableMaterials = (teacherId: string, subjectId: string) =>
  prisma.material.findMany({
    where: {
      aiEnabled: true,
      storageProvider: "S3",
      courseOffering: { teacherId, subjectId },
    },
    select: {
      id: true,
      title: true,
      fileName: true,
      fileSize: true,
      contentType: true,
      storagePath: true,
      checksum: true,
      courseOffering: { select: { id: true, code: true } },
    },
    orderBy: { createdAt: "desc" },
  });

export const listRecentUploadHistories = (teacherId: string, subjectId: string) =>
  prisma.aIGenerationHistory.findMany({
    where: {
      teacherId,
      subjectId,
      sourceType: "UPLOAD_FILE",
      createdAt: { gte: new Date(Date.now() - AI_SOURCE_RETENTION_MS) },
    },
    select: { sourceFiles: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

export const findSelectedMaterials = (
  teacherId: string,
  subjectId: string,
  materialIds: string[],
) =>
  prisma.material.findMany({
    where: {
      id: { in: materialIds },
      aiEnabled: true,
      storageProvider: "S3",
      courseOffering: { teacherId, subjectId },
    },
    select: {
      id: true,
      title: true,
      fileName: true,
      fileSize: true,
      contentType: true,
      storagePath: true,
      checksum: true,
    },
  });

export function createHistory(
  teacherId: string,
  input: GenerateQuestionsBody,
  model: string,
  materialIds: string[],
) {
  const firstFile = input.sourceFiles[0];
  return prisma.aIGenerationHistory.create({
    data: {
      teacherId,
      subjectId: input.subjectId,
      prompt: input.prompt,
      aiModel: model,
      mode: input.mode,
      sourceType: input.sourceType,
      sourceFileName: firstFile?.fileName,
      sourceFilePath: firstFile?.storagePath,
      sourceFileSize: firstFile?.fileSize,
      sourceMimeType: firstFile?.contentType,
      sourceFiles: input.sourceFiles as Prisma.InputJsonValue,
      questionCount: input.questionCount ?? 0,
      status: "PROCESSING",
      materials: {
        create: materialIds.map((materialId) => ({ materialId })),
      },
    },
    select: { id: true },
  });
}

export const completeHistory = (id: string, questionCount: number) =>
  prisma.aIGenerationHistory.update({
    where: { id },
    data: {
      status: "COMPLETED",
      questionCount,
      completedAt: new Date(),
      errorMessage: null,
    },
  });

export const failHistory = (id: string, errorMessage: string) =>
  prisma.aIGenerationHistory.update({
    where: { id },
    data: {
      status: "FAILED",
      completedAt: new Date(),
      errorMessage: errorMessage.slice(0, 2000),
    },
  });

export const findOwnedCompletedHistories = (teacherId: string, ids: string[]) =>
  prisma.aIGenerationHistory.findMany({
    where: { id: { in: ids }, teacherId, status: "COMPLETED" },
    select: { id: true, subjectId: true },
  });

export const listHistories = (teacherId: string) =>
  prisma.aIGenerationHistory.findMany({
    where: { teacherId },
    select: {
      id: true,
      prompt: true,
      aiModel: true,
      mode: true,
      sourceType: true,
      sourceFileName: true,
      sourceFiles: true,
      questionCount: true,
      status: true,
      errorMessage: true,
      createdAt: true,
      completedAt: true,
      subject: { select: { id: true, code: true, name: true } },
      courseOffering: { select: { id: true, code: true } },
      materials: {
        select: { material: { select: { title: true, fileName: true } } },
      },
      questions: {
        where: { aiReviewStatus: "APPROVED" },
        select: { id: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

function questionCreateData(
  teacherId: string,
  generationId: string,
  subjectId: string,
  question: GeneratedQuestion,
  topicIds: string[],
): Prisma.QuestionCreateInput {
  const programming = question.type === "PROGRAMMING";
  return {
    owner: { connect: { id: teacherId } },
    subject: { connect: { id: subjectId } },
    aiGeneration: { connect: { id: generationId } },
    source: "AI_GENERATED",
    aiReviewStatus: "APPROVED",
    title: encryptField(question.title),
    content: encryptField(programming ? question.content : (question.content?.trim() || question.title)),
    explanation: encryptNullable(question.explanation || null),
    type: question.type,
    difficulty: question.difficulty,
    aiDifficultyReason: question.difficultyReason,
    topics: { create: topicIds.map((topicId) => ({ topic: { connect: { id: topicId } } })) },
    language: programming ? question.language : null,
    options: {
      create: question.options.map((option, orderIndex) => ({
        ...sealExamOption(option.content, option.isCorrect),
        orderIndex,
      })),
    },
    ...(programming && {
      programmingConfig: {
        create: {
          timeLimitMs: question.timeLimitMs,
          memoryLimitKb: question.memoryLimitMb * 1024,
          maxCodeSizeKb: question.maxCodeSizeKb,
        },
      },
      programmingTests: {
        create: question.testCases.map((test, index) => ({
          ...test,
          input: encryptField(test.input),
          expectedOutput: encryptField(test.expectedOutput),
          isSample: !test.isHidden,
          orderIndex: index + 1,
        })),
      },
    }),
  };
}

export function saveApprovedQuestions(
  teacherId: string,
  input: SaveGeneratedQuestionsBody,
) {
  return prisma.$transaction(
    input.questions.map(({ generationId, subjectId, question, topicIds }) =>
      prisma.question.create({
        data: questionCreateData(teacherId, generationId, subjectId, question, topicIds),
        select: { id: true },
      }),
    ),
  );
}
