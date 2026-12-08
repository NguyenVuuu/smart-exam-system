import { apiClient } from '../../../api/axios'
import { getAdminExamTracking } from './admin-content.api'
import type { ApiPage, ApiResponse, CourseOfferingApiDto, UserApiDto } from '../types/admin-api.types'

export async function getActiveCourseCount() {
  const { data } = await apiClient.get<ApiResponse<ApiPage<CourseOfferingApiDto>>>('/admin/course-offerings', {
    params: { page: 1, pageSize: 1, status: 'ACTIVE' },
  })
  return data.data.pagination.totalItems
}

export async function getActiveUserCount() {
  // Count users once, including accounts with multiple roles.
  const { data } = await apiClient.get<ApiResponse<ApiPage<UserApiDto>>>('/admin/users', {
    params: { page: 1, pageSize: 1, status: 'ACTIVE' },
  })
  return data.data.pagination.totalItems
}

export const getPendingDashboardExams = () => getAdminExamTracking({
  page: 1, pageSize: 5, approvalStatus: 'PENDING',
})
