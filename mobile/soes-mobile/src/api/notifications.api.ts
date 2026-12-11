import { apiClient } from './client'
import type { ApiResponse } from '../types/auth.types'

export async function getUnreadNotificationCount() {
  const { data } = await apiClient.get<ApiResponse<{ unreadCount: number }>>('/notifications', {
    params: { page: 1, pageSize: 1 },
  })
  return data.data.unreadCount
}

export async function registerPushToken(token: string) {
  const { data } = await apiClient.post<ApiResponse<{ registered: boolean }>>('/notifications/push-tokens', { token })
  return data.data.registered
}

export async function unregisterPushToken(token: string) {
  const { data } = await apiClient.delete<ApiResponse<{ removed: boolean }>>('/notifications/push-tokens', {
    data: { token },
  })
  return data.data.removed
}

export async function markNotificationReadById(notificationId: string) {
  await apiClient.patch(`/notifications/${notificationId}/read`)
}
