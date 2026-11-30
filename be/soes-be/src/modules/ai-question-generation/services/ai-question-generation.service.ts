import { randomUUID } from "crypto";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../../errors/AppError";
import { logger } from "../../../lib/logger";
import { storageBuckets } from "../../../config/storage";
import { downloadBufferFromBucket } from "../../../services/storage.service";
import * as repo from "../repositories/ai-question-generation.repository";
import type { SourceDocument } from "./document-reader.service";
import { toGeminiContent } from "./document-reader.service";
import { loadCourseMaterialBuffer } from "./course-material-buffer.cache";
import { generateWithGemini } from "./gemini-question.service";
import { generateWithQuestionAgent } from "./gemini-question.service";
import { aiAgentConfig } from "../../../config";
import { buildGenerationPrompt } from "../prompts/question-generation.prompt";
import { getStoredAiSettings } from "../../admin-system-settings/services/ai-settings-reader";
import { assertQuestionCountWithinLimit } from "./ai-question-generation.rules";
import { assertApprovedQuestionTopics } from "./approved-question-topics";
import type { ReportGenerationProgress } from './generation-progress';
import { deleteAiSourceFile, listRecentAiSourceObjectNames, withAiSourceFiles } from './ai-source-retention.service';
import type {
  GenerateQuestionsBody,
  SaveGeneratedQuestionsBody,
} from "../validators/ai-question-generation.validator";

const supportedExtensions = /\.(pdf|docx|txt|png|jpe?g|webp)$/i;
const maxInlineBytes = 45 * 1024 * 1024;

async function requireSubject(teacherId: string, subjectId: string) {
  const teacher = await repo.findTeacherContext(teacherId);
  if (!teacher?.departmentId)
    throw new ForbiddenError("Teacher department is required");
  const subject = await repo.findSubjectForTeacher(
    subjectId,
    teacher.departmentId,
  );
  if (!subject)
    throw new ForbiddenError("Subject is outside teacher department");
  return subject;
}

export async function listMaterials(teacherId: string, subjectId: string) {
  await requireSubject(teacherId, subjectId);
  const materials = (
    await repo.listAvailableMaterials(teacherId, subjectId)
  ).filter((material) => supportedExtensions.test(material.fileName));
  const checksumCounts = new Map<string, number>();
  materials.forEach((material) => {
    if (material.checksum) {
      checksumCounts.set(
        material.checksum,
        (checksumCounts.get(material.checksum) ?? 0) + 1,
      );
    }
  });
  return materials.map((material) => ({
    id: material.id,
    title: material.title,
    fileName: material.fileName,
    fileSize: material.fileSize,
    contentType: material.contentType,
    checksum: material.checksum,
    courseOfferingId: material.courseOffering.id,
    courseCode: material.courseOffering.code,
    duplicated: Boolean(
      material.checksum && (checksumCounts.get(material.checksum) ?? 0) > 1,
    ),
  }));
}

export async function listRecentUploadedFiles(teacherId: string, subjectId: string) {
  await requireSubject(teacherId, subjectId);
  const folder = `teachers/${teacherId}/subjects/${subjectId}/ai-source-files`;
  const [rows, existingNames] = await Promise.all([
    repo.listRecentUploadHistories(teacherId, subjectId),
    listRecentAiSourceObjectNames(folder),
  ]);
  const expectedPrefix = `${folder}/`;
  const seen = new Set<string>();
  const files: Array<{
    fileName: string;
    storagePath: string;
    fileSize: number;
    contentType: string;
    checksum: string;
  }> = [];

  for (const row of rows) {
    if (!Array.isArray(row.sourceFiles)) continue;
    for (const item of row.sourceFiles) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const f = item as Record<string, unknown>;
      if (
        typeof f.fileName !== "string" ||
        typeof f.storagePath !== "string" ||
        !f.storagePath.startsWith(expectedPrefix) ||
        typeof f.fileSize !== "number" ||
        typeof f.contentType !== "string" ||
        typeof f.checksum !== "string"
      ) continue;
      const objectName = f.storagePath.slice(expectedPrefix.length);
      if (existingNames && !existingNames.has(objectName)) continue;
      const dedupeKey = f.checksum || f.storagePath;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      files.push({
        fileName: f.fileName,
        storagePath: f.storagePath,
        fileSize: f.fileSize,
        contentType: f.contentType,
        checksum: f.checksum,
      });
      if (files.length >= 10) return files;
    }
  }
  return files;
}

export async function removeUploadedFile(teacherId: string, subjectId: string, storagePath: string) {
  await requireSubject(teacherId, subjectId);
  const prefix = `teachers/${teacherId}/subjects/${subjectId}/ai-source-files/`;
  if (!storagePath.startsWith(prefix)) {
    throw new ForbiddenError('AI source file path is not owned by the current teacher');
  }
  return deleteAiSourceFile(storagePath);
}

export async function listHistories(teacherId: string) {
  const histories = await repo.listHistories(teacherId);
  return histories.map((history) => {
    const uploadedNames = Array.isArray(history.sourceFiles)
      ? history.sourceFiles.flatMap((file) => {
          if (!file || typeof file !== "object" || Array.isArray(file))
            return [];
          const fileName = (file as Record<string, unknown>).fileName;
          return typeof fileName === "string" ? [fileName] : [];
        })
      : history.sourceFileName
        ? [history.sourceFileName]
        : [];
    const materialNames = history.materials.map(
      ({ material }) => material.title?.trim() || material.fileName,
    );
    return {
      id: history.id,
      subject: history.subject,
      courseOffering: history.courseOffering,
      prompt: history.prompt,
      aiModel: history.aiModel,
      mode: history.mode,
      sourceType: history.sourceType,
      sourceNames:
        history.sourceType === "COURSE_MATERIAL"
          ? materialNames
          : uploadedNames,
      questionCount: history.questionCount,
      approvedCount: history.questions.length,
      status: history.status,
      errorMessage: history.errorMessage,
      createdAt: history.createdAt,
      completedAt: history.completedAt,
    };
  });
}

async function courseMaterialDocuments(
  teacherId: string,
  input: GenerateQuestionsBody,
) {
  const requestedIds = [...new Set(input.materialIds)];
  const materials = await repo.findSelectedMaterials(
    teacherId,
    input.subjectId,
    requestedIds,
  );
  if (materials.length !== requestedIds.length) {
    throw new NotFoundError(
      "One or more selected course materials are unavailable",
    );
  }

  const seen = new Set<string>();
  const uniqueMaterials = materials.filter(material => {
    const key = material.checksum || material.storagePath;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const documents = await Promise.all(
    uniqueMaterials.map(
      async (material): Promise<SourceDocument> => ({
        fileName: material.fileName,
        contentType: material.contentType,
        buffer: await loadCourseMaterialBuffer(
          material.storagePath,
          material.checksum,
          () => downloadBufferFromBucket(
            storageBuckets.courseMaterials,
            material.storagePath,
          ),
        ),
      }),
    ),
  );
  return {
    documents,
    materialIds: uniqueMaterials.map((material) => material.id),
    sourceNames: uniqueMaterials.map(
      (material) => material.title?.trim() || material.fileName,
    ),
  };
}

async function uploadedDocuments(
  input: GenerateQuestionsBody,
) {
  const documents = await Promise.all(
    input.sourceFiles.map(
      async (file): Promise<SourceDocument> => ({
        fileName: file.fileName,
        contentType: file.contentType,
        buffer: await downloadBufferFromBucket(
          storageBuckets.aiSourceFiles,
          file.storagePath,
        ),
      }),
    ),
  );
  return {
    documents,
    materialIds: [] as string[],
    sourceNames: input.sourceFiles.map((file) => file.fileName),
  };
}

export async function generate(
  teacherId: string,
  input: GenerateQuestionsBody,
  onProgress?: ReportGenerationProgress,
) {
  const subject = await requireSubject(teacherId, input.subjectId);
  const paths = input.sourceType === 'UPLOAD_FILE' ? input.sourceFiles.map(file => file.storagePath) : [];
  const expectedPrefix = `teachers/${teacherId}/subjects/${input.subjectId}/ai-source-files/`;
  if (paths.some(path => !path.startsWith(expectedPrefix))) {
    throw new ForbiddenError('AI source file path is not owned by the current teacher');
  }
  return withAiSourceFiles(paths, () => generateFromSources(teacherId, input, subject.name, onProgress));
}

async function generateFromSources(
  teacherId: string,
  input: GenerateQuestionsBody,
  subjectName: string,
  onProgress?: ReportGenerationProgress,
) {
  const startedAt = Date.now();
  onProgress?.({ stage: 'PREPARING' });
  const aiSettings = await getStoredAiSettings();
  const requestedQuestionCount = input.mode === "EXTRACT_EXISTING_EXAM"
    ? aiSettings.maxQuestionsPerRun
    : input.questionCount ?? aiSettings.maxQuestionsPerRun;
  assertQuestionCountWithinLimit(requestedQuestionCount, aiSettings.maxQuestionsPerRun);

  const sources =
    input.sourceType === "COURSE_MATERIAL"
      ? await courseMaterialDocuments(teacherId, input)
      : await uploadedDocuments(input);
  const totalBytes = sources.documents.reduce(
    (sum, document) => sum + document.buffer.length,
    0,
  );
  if (totalBytes > maxInlineBytes) {
    throw new ValidationError(
      "Total AI source size must not exceed 45 MB per request",
    );
  }
  const history = await repo.createHistory(
    teacherId,
    input,
    aiSettings.model,
    sources.materialIds,
  );

  try {
    const contents = await Promise.all(sources.documents.map(toGeminiContent));
    logger.info("AI source documents prepared", {
      historyId: history.id,
      sourceCount: contents.length,
      totalBytes,
      inlineBytes: contents.reduce((sum, content) => sum + (content.type === 'text'
        ? Buffer.byteLength(content.text) : Buffer.byteLength(content.data, 'base64')), 0),
      elapsedMs: Date.now() - startedAt,
    });
    const prompt = buildGenerationPrompt(
      input,
      subjectName,
      sources.sourceNames,
    );
    const generateQuestions = aiAgentConfig.enabled ? generateWithQuestionAgent : generateWithGemini;
    const questions = await generateQuestions({
      contents,
      prompt,
      userPrompt: input.prompt,
      extraction: input.mode === "EXTRACT_EXISTING_EXAM",
      questionCount: requestedQuestionCount,
      difficulty: input.difficulty,
      targetQuestionType: input.targetQuestionType,
      model: aiSettings.model,
      timeoutMs: aiSettings.timeoutSeconds * 1000,
      onProgress,
    });
    await repo.completeHistory(history.id, questions.length);
    onProgress?.({ stage: 'COMPLETED', completedCount: questions.length, requestedCount: requestedQuestionCount });
    logger.info("AI question generation completed", {
      historyId: history.id,
      questionCount: questions.length,
      elapsedMs: Date.now() - startedAt,
    });
    const sourceMaterialName = sources.sourceNames.join(", ");
    return {
      historyId: history.id,
      questions: questions.map((question) => ({
        ...question,
        id: randomUUID(),
        status: "PENDING_REVIEW" as const,
        subjectId: input.subjectId,
        subjectName,
        sourceMaterialName,
      })),
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown AI generation error";
    await repo.failHistory(history.id, message);
    logger.error("AI question generation failed", {
      historyId: history.id,
      error: message,
    });
    throw error;
  }
}

export async function saveApproved(
  teacherId: string,
  input: SaveGeneratedQuestionsBody,
) {
  const generationIds = [
    ...new Set(input.questions.map((item) => item.generationId)),
  ];
  const histories = await repo.findOwnedCompletedHistories(
    teacherId,
    generationIds,
  );
  if (histories.length !== generationIds.length) {
    throw new NotFoundError(
      "One or more AI generation histories are unavailable",
    );
  }
  const subjectsByHistory = new Map(
    histories.map((history) => [history.id, history.subjectId]),
  );
  if (
    input.questions.some(
      (item) => subjectsByHistory.get(item.generationId) !== item.subjectId,
    )
  ) {
    throw new ValidationError(
      "Generated question subject does not match its AI history",
    );
  }
  const topicIds = [...new Set(input.questions.flatMap((item) => item.topicIds))];
  if (topicIds.length) {
    assertApprovedQuestionTopics(input.questions, await repo.findTopicsByIds(topicIds));
  }
  const saved = await repo.saveApprovedQuestions(teacherId, input);
  return {
    count: saved.length,
    questionIds: saved.map((question) => question.id),
  };
}
