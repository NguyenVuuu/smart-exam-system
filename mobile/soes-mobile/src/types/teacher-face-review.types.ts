export interface PendingFaceManualReview {
  studentId: string
  studentCode: string
  studentName: string
  failedAttempts: number
  enrollmentImageAvailable: boolean
  latestFailedImageAt: string | null
}

export type FaceReviewImageKind = 'enrollment' | 'latest-failed'

export interface FaceManualApproval {
  id: string
  grantExpiresAt: string
}
