import prisma from '../../../lib/prisma'
import { examConfig } from '../../../config'
import { isLoopbackIp, normalizeIpAddress } from '../../../utils/ip-address'
import { hasIpChanged, ipChangeSeverity } from '../services/exam-ip.policy'

// Serializes only entry/resume and IP transitions for a schedule, not every heartbeat.
// The transaction lock protects both session transitions and warning deduplication
// across multiple API processes. Emit events only after the transaction commits.
export async function observeAttemptIp(attemptId: string, scheduleId: string, ipAddress: string, now: Date) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`exam-ip:${scheduleId}`}, 0))::text`
    const attempt = await tx.examAttempt.findFirst({
      where: { id: attemptId, examScheduleId: scheduleId, status: 'IN_PROGRESS', deadlineAt: { gt: now } },
      select: {
        id: true, studentId: true, student: { select: { studentCode: true, user: { select: { fullName: true } } } },
        examSession: { select: { ipAddress: true } },
        examSchedule: { select: { locationMode: true, allowedIpRanges: true } },
      },
    })
    const events: Array<{ attempt: { id: string; studentId: string; student: { studentCode: string; user: { fullName: string } } }; violation: Awaited<ReturnType<typeof tx.violation.create>> }> = []
    if (!attempt) return events
    const oldIp = attempt.examSession?.ipAddress ?? 'unknown'
    await tx.examSession.upsert({
      where: { attemptId }, update: { ipAddress, lastHeartbeat: now, isOnline: true },
      create: { attemptId, ipAddress, deviceInfo: 'unknown', lastHeartbeat: now, isOnline: true },
    })
    if (hasIpChanged(oldIp, ipAddress)) {
      const violation = await tx.violation.create({ data: {
        attemptId, violationType: 'IP_CHANGED', source: 'BROWSER',
        severity: ipChangeSeverity(attempt.examSchedule, ipAddress),
        detectedAt: now, endedAt: now, durationSeconds: 0,
        description: `Đổi địa chỉ IP: ${normalizeIpAddress(oldIp)} → ${ipAddress}`,
        metadata: { oldIp: normalizeIpAddress(oldIp), newIp: ipAddress, warningOnly: true },
      } })
      events.push({ attempt, violation })
    }
    if (attempt.examSchedule.locationMode !== 'ONLINE' || isLoopbackIp(ipAddress)) return events
    const peers = await tx.examAttempt.findMany({
      where: {
        examScheduleId: scheduleId, status: 'IN_PROGRESS', deadlineAt: { gt: now },
        examSession: { ipAddress, lastHeartbeat: { gte: new Date(now.getTime() - examConfig.heartbeatTimeoutMs) } },
      },
      select: { id: true, studentId: true, student: { select: { studentCode: true, user: { select: { fullName: true } } } } },
    })
    const studentCount = new Set(peers.map(peer => peer.studentId)).size
    if (studentCount < 2) return events
    const existing = await tx.violation.findMany({ where: {
      attemptId: { in: peers.map(peer => peer.id) }, violationType: 'SHARED_IP',
      metadata: { path: ['ipAddress'], equals: ipAddress },
    }, select: { attemptId: true } })
    const warnedAttempts = new Set(existing.map(row => row.attemptId))
    for (const peer of peers) {
      // One shared-IP warning per attempt/address, even after reconnects or retries.
      if (warnedAttempts.has(peer.id)) continue
      const violation = await tx.violation.create({ data: {
        attemptId: peer.id, violationType: 'SHARED_IP', source: 'BROWSER', severity: 'LOW',
        detectedAt: now, endedAt: now, durationSeconds: 0,
        description: `${studentCount} thí sinh dùng chung IP ${ipAddress}. Cần giám thị kiểm tra, chưa phải kết luận gian lận.`,
        metadata: { ipAddress, studentCount, warningOnly: true },
      } })
      events.push({ attempt: peer, violation })
    }
    return events
  })
}
