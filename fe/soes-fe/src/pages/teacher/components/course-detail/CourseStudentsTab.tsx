import { Search } from 'lucide-react'
import AppBadge from '../../../../components/common/AppBadge'
import DataTable, { type ColumnDef } from '../../../../components/common/DataTable'
import type { StudentEnrollment } from '../../types/teacher-course.types'

interface Props {
  students: StudentEnrollment[]
  keyword: string
  onKeywordChange: (value: string) => void
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number }
  onPageChange: (page: number) => void
}

export default function CourseStudentsTab({
  students,
  keyword,
  onKeywordChange,
  pagination,
  onPageChange,
}: Props) {
  const columns: ColumnDef<StudentEnrollment>[] = [
    {
      header: 'STT',
      width: '64px',
      render: (_, index) => <span className="text-gray-400">{index + 1}</span>,
    },
    {
      header: 'MSSV',
      render: (student) => <span className="whitespace-nowrap font-medium text-gray-700">{student.studentCode}</span>,
    },
    {
      header: 'Họ và tên',
      render: (student) => <span className="font-semibold text-gray-900">{student.fullName}</span>,
    },
    {
      header: 'Email',
      render: (student) => <span className="break-all text-gray-500">{student.email}</span>,
    },
    {
      header: 'Ngày ghi danh',
      render: (student) => <span className="whitespace-nowrap text-gray-500">{student.enrolledAt}</span>,
    },
    {
      header: 'Trạng thái',
      render: () => <AppBadge tone="emerald">Đang học</AppBadge>,
    },
  ]

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Danh sách sinh viên đã ghi danh</h3>
          <p className="mt-1 text-sm text-gray-500">Danh sách thuộc lớp học phần do phòng đào tạo quản lý.</p>
        </div>
        <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-gray-200 px-3 text-slate-500 sm:max-w-sm">
          <Search size={16} className="shrink-0" />
          <input
            value={keyword}
            onChange={(event) => onKeywordChange(event.target.value)}
            placeholder="Tìm theo MSSV, tên hoặc email..."
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
      </div>

      <DataTable
        embedded
        columns={columns}
        data={students}
        keyExtractor={(student) => student.id}
        page={pagination.page}
        pageSize={pagination.pageSize}
        totalItems={pagination.totalItems}
        totalPages={pagination.totalPages}
        onPageChange={onPageChange}
        emptyText="Không tìm thấy sinh viên phù hợp."
      />
    </section>
  )
}
