import { apiClient } from '../../../api/axios'
import type {
  ProctorAssignmentStatus,
  CourseExamApiDto, CourseStudentApiDto, TeacherPage,
  TeacherCoursesResponse,
  ProctorAssignmentsResponse,
  TeacherCourseDetailApiDto,
  CourseGradebookApiDto,
} from '../types/teacher-course-api.types'

interface ApiResponse<T> { success: boolean; data: T }
type PostDto = TeacherCourseDetailApiDto['posts'][number]
type CourseMaterialApiDto = TeacherCourseDetailApiDto['materials'][number]

export async function getTeacherCourses() {
  const response = await apiClient.get<ApiResponse<TeacherCoursesResponse>>('/teacher/course-offerings', {
    params: { page: 1, pageSize: 100 },
  })
  const first = response.data.data
  const remaining = await Promise.all(Array.from({ length: Math.max(0, first.pagination.totalPages - 1) },
    (_, index) => apiClient.get<ApiResponse<TeacherCoursesResponse>>('/teacher/course-offerings', {
      params: { page: index + 2, pageSize: 100 },
    }).then(({ data }) => data.data)))
  return { ...first, items: [first, ...remaining].flatMap((page) => page.items) }
}

export async function getTeacherCourseDetail(id: string) {
  const response = await apiClient.get<ApiResponse<TeacherCourseDetailApiDto>>(
    `/teacher/course-offerings/${id}`,
  )
  return response.data.data
}

export interface ProctorAssignmentQuery {
  page: number
  pageSize: number
  keyword?: string
  status?: Exclude<ProctorAssignmentStatus, 'CANCELLED'>
  semesterId?: string
  from?: string
  to?: string
}

export async function getTeacherProctorAssignments(query: ProctorAssignmentQuery) {
  const response = await apiClient.get<ApiResponse<ProctorAssignmentsResponse>>(
    '/teacher/proctor-assignments',
    { params: query },
  )
  return response.data.data
}

export type PostPayload = {
  title: string
  content: string
  status?: 'DRAFT' | 'PUBLISHED'
  attachments?: File[]
  removedAttachmentIds?: string[]
}

const postFormData = ({ title, content, status = 'PUBLISHED', attachments = [], removedAttachmentIds = [] }: PostPayload) => {
  const form = new FormData()
  form.set('title', title)
  form.set('content', content)
  form.set('status', status)
  if (removedAttachmentIds.length) {
    form.set('removedAttachmentIds', JSON.stringify(removedAttachmentIds))
  }
  attachments.forEach((file) => form.append('attachments', file))
  return form
}

export const createCoursePost = async (courseId: string, payload: PostPayload) => {
  const response = await apiClient.post<ApiResponse<PostDto>>(`/teacher/course-offerings/${courseId}/posts`, postFormData(payload), {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return response.data.data
}

export const updateCoursePost = async (courseId: string, postId: string, payload: PostPayload) => {
  const response = await apiClient.put<ApiResponse<PostDto>>(`/teacher/course-offerings/${courseId}/posts/${postId}`, postFormData(payload), {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return response.data.data
}

export const pinCoursePost = (courseId: string, postId: string, isPinned: boolean) => apiClient
  .patch(`/teacher/course-offerings/${courseId}/posts/${postId}/pin`, { isPinned })

export const updateCoursePostStatus = (courseId: string, postId: string, status: 'DRAFT' | 'PUBLISHED') => apiClient
  .patch(`/teacher/course-offerings/${courseId}/posts/${postId}/status`, { status })

export const deleteCoursePost = (courseId: string, postId: string) => apiClient
  .delete(`/teacher/course-offerings/${courseId}/posts/${postId}`)

export async function downloadCoursePostAttachment(courseId: string, postId: string, attachmentId: string, fileName: string) {
  const response = await apiClient.get(
    `/teacher/course-offerings/${courseId}/posts/${postId}/attachments/${attachmentId}`,
    { responseType: 'blob' },
  )
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url; link.download = fileName; link.click()
  URL.revokeObjectURL(url)
}

export const getCourseStudents = (courseId: string, page: number, keyword = '') => apiClient
  .get<ApiResponse<TeacherPage<CourseStudentApiDto>>>(`/teacher/course-offerings/${courseId}/students`, {
    params: { page, pageSize: 10, keyword: keyword || undefined },
  }).then(({ data }) => data.data)

export const getCourseExams = (courseId: string, page: number) => apiClient
  .get<ApiResponse<TeacherPage<CourseExamApiDto>>>(`/teacher/course-offerings/${courseId}/exams`, {
    params: { page, pageSize: 6 },
  }).then(({ data }) => data.data)

export const getCourseGradebook = (courseId: string, page: number) => apiClient
  .get<ApiResponse<CourseGradebookApiDto>>(`/teacher/course-offerings/${courseId}/gradebook`, {
    params: { page, pageSize: 10 },
  }).then(({ data }) => data.data)

export async function uploadCourseMaterials(courseId: string, files: File[]) {
  const form = new FormData()
  files.forEach((file) => form.append('materials', file))
  const response = await apiClient.post<ApiResponse<CourseMaterialApiDto[]>>(
    `/teacher/course-offerings/${courseId}/materials`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  )
  return response.data.data
}

export async function downloadCourseMaterial(courseId: string, materialId: string, fileName: string) {
  const response = await apiClient.get(
    `/teacher/course-offerings/${courseId}/materials/${materialId}`,
    { responseType: 'blob' },
  )
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export async function deleteCourseMaterial(courseId: string, materialId: string) {
  await apiClient.delete(`/teacher/course-offerings/${courseId}/materials/${materialId}`)
}

export async function toggleCourseMaterialAi(courseId: string, materialId: string, aiEnabled: boolean) {
  const response = await apiClient.patch<{ data: { id: string; aiEnabled: boolean } }>(
    `/teacher/course-offerings/${courseId}/materials/${materialId}/ai`,
    { aiEnabled },
  )
  return response.data.data
}
