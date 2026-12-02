import type { Prisma } from '@prisma/client'
import prisma from '../../../lib/prisma'

export const readRequirementSubmission = (id: string) => prisma.programmingSubmission.findUnique({
  where: { id }, include: {
    examQuestion: true,
    attempt: { include: { courseOffering: { include: { teacher: true } }, examSchedule: true, student: { include: { user: true } } } },
    testResults: { include: { testCase: true } },
  },
})
export const updateRequirementSubmissions = (input: Prisma.ProgrammingSubmissionUpdateManyArgs) =>
  prisma.programmingSubmission.updateMany(input)
