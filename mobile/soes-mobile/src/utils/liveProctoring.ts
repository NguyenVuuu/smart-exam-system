import type { LiveStreamType, ProctoringStudent } from '../types/teacher-proctoring.types'

export function canWatchLive(student: ProctoringStudent | undefined, streamType: LiveStreamType) {
  return !!student && student.attemptStatus === 'IN_PROGRESS' && student.isOnline &&
    (streamType === 'WEBCAM' ? student.webcamStatus : student.screenShareStatus) === 'ACTIVE'
}
