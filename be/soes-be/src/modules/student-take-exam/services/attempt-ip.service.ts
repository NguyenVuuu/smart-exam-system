import type { Prisma } from '@prisma/client'
import { logger } from '../../../lib/logger'
import { normalizeIpAddress } from '../../../utils/ip-address'
import { observeAttemptIp } from '../repositories/attempt-ip.repository'
import { emitViolationCreatedFromAttempt } from './violation-events'
import { emitMonitoringIpWarning } from '../../proctoring/proctoring-realtime.events'

export async function monitorAttemptIp(attemptId: string, scheduleId: string, address: string, now = new Date()) {
  const ipAddress = normalizeIpAddress(address)
  if (!ipAddress) return
  try {
    const events = await observeAttemptIp(attemptId, scheduleId, ipAddress, now)
    for (const event of events) {
      await emitViolationCreatedFromAttempt(scheduleId, event.attempt.id, event.attempt, {
        ...event.violation, metadata: event.violation.metadata as Prisma.InputJsonObject,
      }, event.violation.description)
      emitMonitoringIpWarning({ id: event.violation.id, scheduleId,
        studentCode: event.attempt.student.studentCode, studentName: event.attempt.student.user.fullName,
        type: event.violation.violationType, severity: event.violation.severity,
        description: event.violation.description, detectedAt: event.violation.detectedAt.toISOString() })
    }
  } catch (error) {
    // IP observations must never interrupt an ongoing exam or turn a committed start into a failed request.
    logger.error('Failed to record exam IP observation', { attemptId, scheduleId,
      error: error instanceof Error ? error.message : String(error) })
  }
}
