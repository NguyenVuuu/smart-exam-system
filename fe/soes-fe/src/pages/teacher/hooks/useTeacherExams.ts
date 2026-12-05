import { useAccountQuery } from '../../../hooks/useAccountQuery'
import * as api from '../api/teacher-exams.api'
import { toExam } from '../mappers/teacher-exam.mapper'
import type { Exam } from '../types/teacher-exam.types'

export function useTeacherExams() {
  const query = useAccountQuery(['teacher-exams'], async () => (await api.getTeacherExams()).map(toExam), true, 120_000)

  return {
    exams: query.data ?? [], loading: query.isFetching && !query.data,
    error: query.isError ? 'Không thể tải danh sách đề thi. Vui lòng thử lại.' : null, retry: query.reload,
    copy: async (id: string) => toExam(await api.copyTeacherExam(id)),
    remove: async (id: string) => {
      await api.deleteTeacherExam(id)
      query.setData(current => current?.filter(exam => exam.id !== id))
      await query.reload()
    },
    setStudentVisibility: async (id: string, visibility: Exam['studentVisibility']) => {
      const updated = toExam(await api.updateTeacherExamStudentVisibility(id, visibility))
      query.setData(current => current?.map(exam => exam.id === id ? updated : exam))
      return updated
    },
  }
}
