import { z } from 'zod'
import { paginationFields } from '../../../utils/pagination'

const id = z.string().trim().min(1)
const optionSchema = z.object({ content: z.string().trim().min(1).max(1000), isCorrect: z.boolean() })
const testCaseSchema = z.object({
  input: z.string().max(20000), expectedOutput: z.string().max(20000),
  isHidden: z.boolean().default(false),
})

export const questionsQuerySchema = z.object({
  ...paginationFields,
  scope: z.enum(['PERSONAL', 'SHARED']).default('PERSONAL'),
  keyword: z.string().trim().max(200).optional(), subjectId: id.optional(),
  type: z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'PROGRAMMING']).optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
  approvalStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  archived: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
})

export const questionAuditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  keyword: z.string().trim().max(200).optional(),
  severity: z.enum(['HIGH', 'LOW']).optional(),
})

export const questionBodySchema = z.object({
  subjectId: id,
  title: z.string().trim().min(3).max(200),
  content: z.string().trim().max(10000).optional().nullable(),
  solutionRequirements: z.string().trim().max(2000).refine(value => value.split(/\r?\n/).filter(line => line.trim()).length <= 19, 'Tối đa 19 yêu cầu cách giải.').optional().nullable(),
  loopRequirement: z.enum(['ANY', 'FOR_OR_WHILE', 'WHILE', 'FOR']).optional().nullable(),
  explanation: z.string().trim().max(5000).optional().nullable(),
  type: z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'PROGRAMMING']),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
  language: z.enum(['JAVA', 'C', 'CPP', 'PYTHON']).optional().nullable(),
  options: z.array(optionSchema).max(20).default([]),
  timeLimitMs: z.coerce.number().int().min(100).max(60000).optional(),
  memoryLimitMb: z.coerce.number().int().min(16).max(2048).optional(),
  maxCodeSizeKb: z.coerce.number().int().min(1).max(1024).default(256),
  testCases: z.array(testCaseSchema).max(100).default([]),
}).superRefine((data, ctx) => {
  if (data.type === 'PROGRAMMING' && !data.content?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['content'],
      message: 'Programming problem description is required',
    })
  }
}).transform((data) => ({
  ...data,
  solutionRequirements: data.type === 'PROGRAMMING' ? data.solutionRequirements?.trim() || null : null,
  loopRequirement: data.type === 'PROGRAMMING' ? data.loopRequirement ?? null : null,
  content: data.type === 'PROGRAMMING' ? data.content!.trim() : (data.content?.trim() || data.title),
}))

export const approvalQuerySchema = z.object({
  ...paginationFields, keyword: z.string().trim().max(200).optional(), subjectId: id.optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING'),
})

export const rejectionSchema = z.object({ reason: z.string().trim().min(5).max(1000) })
export const removalSchema = rejectionSchema
export const duplicateQuestionSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  subjectId: id.optional(),
  language: z.enum(['JAVA', 'C', 'CPP', 'PYTHON']).optional().nullable(),
})

export type QuestionsQuery = z.infer<typeof questionsQuerySchema>
export type QuestionAuditQuery = z.infer<typeof questionAuditQuerySchema>
export type QuestionBody = z.infer<typeof questionBodySchema>
export type ApprovalQuery = z.infer<typeof approvalQuerySchema>
export type DuplicateQuestionBody = z.infer<typeof duplicateQuestionSchema>
