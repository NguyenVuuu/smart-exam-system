type ProctoringEmitter = {
  emitToSchedule(scheduleId: string, event: string, payload: unknown): void
  emitToAttempt(attemptId: string, event: string, payload: unknown): void
  emitToTeacher(teacherId: string, event: string, payload: unknown): void
  emitToStudent(studentId: string, event: string, payload: unknown): void
  emitToUser(userId: string, event: string, payload: unknown): void
  leaveAttemptRoom(attemptId: string): void
  emitToMonitoring?(event: string, payload: unknown): void
}

let emitter: ProctoringEmitter | null = null

export function emitMonitoringIpWarning(payload: unknown) {
  emitter?.emitToMonitoring?.('proctoring:ip-warning', payload)
}

export function setProctoringEmitter(nextEmitter: ProctoringEmitter) {
  emitter = nextEmitter
}

export function emitProctoringEvent(scheduleId: string, event: string, payload: unknown) {
  emitter?.emitToSchedule(scheduleId, event, payload)
}

export function emitAttemptEvent(attemptId: string, event: string, payload: unknown) {
  emitter?.emitToAttempt(attemptId, event, payload)
}

export function leaveAttemptRoom(attemptId: string) {
  emitter?.leaveAttemptRoom(attemptId)
}

export function emitTeacherEvent(teacherId: string, event: string, payload: unknown) {
  emitter?.emitToTeacher(teacherId, event, payload)
}

export function emitStudentEvent(studentId: string, event: string, payload: unknown) {
  emitter?.emitToStudent(studentId, event, payload)
}

export function emitUserEvent(userId: string, event: string, payload: unknown) {
  emitter?.emitToUser(userId, event, payload)
}
