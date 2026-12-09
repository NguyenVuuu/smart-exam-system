import { z } from 'zod'
import { paginationFields } from '../../../utils/pagination'

const violationTypeSchema = z.enum([
  'IP_CHANGED',
  'SHARED_IP',
  'TAB_SWITCH',
  'FULLSCREEN_EXIT',
  'COPY_PASTE',
  'RIGHT_CLICK',
  'NO_FACE',
  'MULTIPLE_FACES',
  'LOOKING_AWAY',
  'PHONE_DETECTED',
  'CAMERA_BLOCKED',
  'CAMERA_DISCONNECTED',
  'CAMERA_PERMISSION_DENIED',
  'SCREEN_SHARE_STOPPED',
  'SCREEN_PERMISSION_DENIED',
  'PROCTOR_WEBCAM_CAPTURE',
  'PROCTOR_SCREEN_CAPTURE',
  'INACTIVITY',
])

export const submissionQuerySchema = z.object(paginationFields)
const programmingEvidenceSchema = z.array(z.object({
  submissionId: z.string().uuid(), fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  feedback: z.object({ explanation: z.string().trim().min(5).max(1000),
    correctedOptionIds: z.array(z.string().uuid()).min(1).max(20).optional(),
    scoreAfter: z.number().min(0).max(1000).optional() }).optional(),
  parts: z.array(z.enum(['REQUIREMENTS', 'SOURCE_CODE', 'TEST_CASES', 'AI_REVIEW', 'ANSWER_KEY'])).min(1).max(5)
    .refine(parts => new Set(parts).size === parts.length, 'Duplicate evidence parts')
    .refine(parts => parts.some(part => part !== 'AI_REVIEW'), 'AI review must accompany original evidence'),
})).max(20).optional()
export const violationQuerySchema = z.object({
  ...paginationFields,
  keyword: z.string().trim().max(100).optional(),
  studentId: z.string().trim().min(1).optional(),
  violationType: violationTypeSchema.optional(),
})
export const manualGradeSchema = z.object({
  programmingEvidence: programmingEvidenceSchema,
  score: z.coerce.number().min(0).max(1000),
  reason: z.string().trim().min(5).max(1000),
  adjustmentType: z.enum(['SYSTEM_ERROR', 'VIOLATION', 'MANUAL_REVIEW', 'GRADE_APPEAL', 'OTHER']).optional(),
  evidenceUrls: z.array(z.string().url()).max(10).optional(),
  violationIds: z.array(z.string().uuid()).max(20).optional(),
})
export const finalizeScoreSchema = z.object({
  programmingEvidence: programmingEvidenceSchema,
  score: z.coerce.number().min(0).max(1000),
  reason: z.string().trim().min(5).max(1000).optional(),
  adjustmentType: z.enum(['SYSTEM_ERROR', 'VIOLATION', 'MANUAL_REVIEW', 'GRADE_APPEAL', 'OTHER']).optional(),
  evidenceUrls: z.array(z.string().url()).max(10).optional(),
  violationIds: z.array(z.string().uuid()).max(20).optional(),
})
export const bulkFinalizeScoresSchema = z.object({
  items: z.array(z.object({
    programmingEvidence: programmingEvidenceSchema,
    attemptId: z.string().min(1),
    score: z.coerce.number().min(0).max(1000),
    reason: z.string().trim().min(5).max(1000).optional(),
    adjustmentType: z.enum(['SYSTEM_ERROR', 'VIOLATION', 'MANUAL_REVIEW', 'GRADE_APPEAL', 'OTHER']).optional(),
    evidenceUrls: z.array(z.string().url()).max(10).optional(),
    violationIds: z.array(z.string().uuid()).max(20).optional(),
  })).min(1),
})
export const resultReleaseSchema = z.object({
  mode: z.enum(['IMMEDIATE', 'MANUAL']),
  releaseAt: z.coerce.date().optional().nullable(),
  published: z.boolean().default(false),
})

export const violationReviewSchema = z.object({
  reviewStatus: z.enum(['PENDING', 'REVIEWED', 'CONFIRMED', 'DISMISSED', 'WARNED']),
  reviewNote: z.string().trim().max(1000).optional().nullable(),
}).refine((value) => value.reviewStatus !== 'WARNED' || (value.reviewNote?.length ?? 0) >= 5, {
  message: 'A warning must include a reason of at least five characters',
  path: ['reviewNote'],
})

export const forceSubmitAttemptSchema = z.object({
  reason: z.string().trim().min(5).max(1000),
})

export type SubmissionQuery = z.infer<typeof submissionQuerySchema>
export type ViolationQuery = z.infer<typeof violationQuerySchema>
export type ManualGradeBody = z.infer<typeof manualGradeSchema>
export type FinalizeScoreBody = z.infer<typeof finalizeScoreSchema>
export type BulkFinalizeScoresBody = z.infer<typeof bulkFinalizeScoresSchema>
export type ResultReleaseBody = z.infer<typeof resultReleaseSchema>
export type ViolationReviewBody = z.infer<typeof violationReviewSchema>
export type ForceSubmitAttemptBody = z.infer<typeof forceSubmitAttemptSchema>
