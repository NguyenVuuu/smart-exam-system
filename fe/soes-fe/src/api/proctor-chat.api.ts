import { apiClient } from './axios'

export interface ProctorChatMessage {
  id: string
  scheduleId: string
  studentId: string
  studentCode: string
  studentName: string
  attemptId: string | null
  senderUserId: string
  senderName: string
  senderRole: 'STUDENT' | 'PROCTOR'
  content: string
  attachmentUrl: string | null
  attachmentMimeType: string | null
  readByProctorAt: string | null
  readByStudentAt: string | null
  createdAt: string
}

export interface ProctorChatThreadSummary {
  studentId: string
  studentCode: string
  studentName: string
  unreadCount: number
  totalCount: number
  lastMessage: {
    id: string
    content: string
    hasAttachment: boolean
    senderRole: 'STUDENT' | 'PROCTOR'
    senderName: string
    createdAt: string
  } | null
}

interface ApiEnvelope<T> {
  success: boolean
  data: T
  message?: string
}

function buildMessageFormData(input: {
  content?: string
  attemptId?: string | null
  imageFile?: File | null
}): FormData {
  const formData = new FormData()
  if (input.content?.trim()) formData.append('content', input.content.trim())
  if (input.attemptId) formData.append('attemptId', input.attemptId)
  if (input.imageFile) formData.append('image', input.imageFile)
  return formData
}

export async function getStudentProctorMessages(scheduleId: string): Promise<ProctorChatMessage[]> {
  const { data } = await apiClient.get<ApiEnvelope<{ items: ProctorChatMessage[] }>>(
    `/proctor-chat/student/schedules/${scheduleId}/messages`,
  )
  return data.data.items
}

export async function getStudentProctorUnreadCount(scheduleId: string): Promise<number> {
  const { data } = await apiClient.get<ApiEnvelope<{ unreadCount: number }>>(
    `/proctor-chat/student/schedules/${scheduleId}/unread-count`,
  )
  return data.data.unreadCount
}

export async function sendStudentProctorMessage(
  scheduleId: string,
  input: { content?: string; attemptId?: string | null; imageFile?: File | null },
): Promise<ProctorChatMessage> {
  const { data } = await apiClient.post<ApiEnvelope<ProctorChatMessage>>(
    `/proctor-chat/student/schedules/${scheduleId}/messages`,
    buildMessageFormData(input),
  )
  return data.data
}

export async function getProctorChatThreads(scheduleId: string): Promise<ProctorChatThreadSummary[]> {
  const { data } = await apiClient.get<ApiEnvelope<{ items: ProctorChatThreadSummary[] }>>(
    `/proctor-chat/schedules/${scheduleId}/threads`,
  )
  return data.data.items
}

export async function getProctorStudentMessages(
  scheduleId: string,
  studentId: string,
): Promise<ProctorChatMessage[]> {
  const { data } = await apiClient.get<ApiEnvelope<{ items: ProctorChatMessage[] }>>(
    `/proctor-chat/schedules/${scheduleId}/students/${studentId}/messages`,
  )
  return data.data.items
}

export async function sendProctorMessage(
  scheduleId: string,
  studentId: string,
  input: { content?: string; attemptId?: string | null; imageFile?: File | null },
): Promise<ProctorChatMessage> {
  const { data } = await apiClient.post<ApiEnvelope<ProctorChatMessage>>(
    `/proctor-chat/schedules/${scheduleId}/students/${studentId}/messages`,
    buildMessageFormData(input),
  )
  return data.data
}

export async function fetchChatAttachmentBlobUrl(attachmentUrl: string): Promise<string> {
  const normalizedPath = attachmentUrl.startsWith('/api/')
    ? attachmentUrl.slice(4)
    : attachmentUrl
  const response = await apiClient.get<Blob>(normalizedPath, { responseType: 'blob' })
  return URL.createObjectURL(response.data)
}
