import prisma from '../../../lib/prisma'

export async function findScheduleById(scheduleId: string) {
  return prisma.examSchedule.findUnique({
    where: { id: scheduleId },
    select: {
      id: true,
      status: true,
      publishedAt: true,
      startTime: true,
      endTime: true,
      durationMinutes: true,
      maxAttempts: true,
      passwordHash: true,
      locationMode: true,
      allowedIpRanges: true,
      enableWebcam: true,
      enableScreenMonitoring: true,
      distributionMode: true,
      randomQuestionCount: true,
      targetStudents: { select: { studentId: true } },
      exam: { select: { id: true, status: true, studentVisibility: true } },
    },
  })
}

export async function findEnrollment(scheduleId: string, studentId: string) {
  return prisma.enrollment.findFirst({
    where: {
      studentId,
      courseOffering: { scheduleCourses: { some: { examScheduleId: scheduleId } } },
      OR: [
        { courseOffering: { scheduleCourses: { some: { examScheduleId: scheduleId, examSchedule: { targetStudents: { none: {} } } } } } },
        { courseOffering: { scheduleCourses: { some: { examScheduleId: scheduleId, examSchedule: { targetStudents: { some: { studentId } } } } } } },
      ],
    },
    select: { id: true, courseOfferingId: true },
  })
}
