import { apiClient } from './client'
import type { ApiResponse } from '../types/auth.types'
import type { ProctoringStudent, ProctoringViolation } from '../types/teacher-proctoring.types'

export async function listLiveProctoringViolations(scheduleId: string) {
  const { data } = await apiClient.get<ApiResponse<{ items: ProctoringViolation[] }>>(`/teacher/proctoring/schedules/${scheduleId}/violations`, { params: { page: 1, pageSize: 100 } })
  return data.data.items
}

export async function listProctoringStudents(scheduleId: string) {
  const { data } = await apiClient.get<ApiResponse<{ items: ProctoringStudent[] }>>(`/teacher/proctoring/schedules/${scheduleId}/sessions`)
  return data.data.items
}

export async function endProctoringLive(sessionId: string) {
  await apiClient.delete(`/teacher/proctoring/live/${sessionId}`)
}

