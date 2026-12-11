import { apiClient } from './client'
import type { ApiResponse } from '../types/auth.types'
import type { FaceManualApproval, FaceReviewImageKind, PendingFaceManualReview } from '../types/teacher-face-review.types'
import { faceReviewImageDataUri } from '../utils/faceReviewImage'

function schedulePath(scheduleId: string) {
  return `/teacher/exam-schedules/${encodeURIComponent(scheduleId)}/face`
}

function studentPath(scheduleId: string, studentId: string) {
  return `/teacher/exam-schedules/${encodeURIComponent(scheduleId)}/students/${encodeURIComponent(studentId)}/face`
}

export async function getPendingFaceManualReviews(scheduleId: string) {
  const { data } = await apiClient.get<ApiResponse<PendingFaceManualReview[]>>(`${schedulePath(scheduleId)}/manual-reviews`)
  return data.data
}

export async function approveFaceManualEntry(scheduleId: string, studentId: string, reason: string) {
  const { data } = await apiClient.post<ApiResponse<FaceManualApproval>>(`${studentPath(scheduleId, studentId)}/manual-approval`, { reason })
  return data.data
}

export async function getFaceReviewImage(scheduleId: string, studentId: string, kind: FaceReviewImageKind, signal: AbortSignal) {
  const { data, headers } = await apiClient.get<ArrayBuffer>(`${studentPath(scheduleId, studentId)}/review-image/${kind}`, {
    responseType: 'arraybuffer', signal,
  })
  return faceReviewImageDataUri(data, String(headers['content-type'] ?? ''))
}
