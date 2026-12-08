import { BarChart3, CalendarClock, Database, FileCheck, GraduationCap, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import AppBadge from '../../components/common/AppBadge'
import AdminButton from './components/AdminButton'
import AdminLayout from './components/AdminLayout'
import AdminPageHeader from './components/AdminPageHeader'
import { useAccountQuery } from '../../hooks/useAccountQuery'
import { getActiveCourseCount, getActiveUserCount, getPendingDashboardExams } from './api/admin-dashboard.api'
import { useAdminProctoringOverview } from './hooks/useAdminMonitoring'

export default function AdminDashboard() {
  const navigate = useNavigate()
  const courses = useAccountQuery(['admin-dashboard-courses'], getActiveCourseCount)
  const users = useAccountQuery(['admin-dashboard-users'], getActiveUserCount)
  const exams = useAccountQuery(['admin-dashboard-exams'], getPendingDashboardExams)
  const monitoring = useAdminProctoringOverview()
  const openSchedules = monitoring.rows.filter((row) => row.status === 'OPEN')
  const warningCount = openSchedules.reduce((total, row) => total + row.warnings, 0)
  const countLabel = (value: number | undefined, loading: boolean, failed: boolean) =>
    failed ? '—' : loading && value === undefined ? 'Đang tải…' : String(value ?? '—')
  const refresh = () => {
    void courses.reload()
    void users.reload()
    void exams.reload()
    void monitoring.retry()
  }

  return (
    <AdminLayout>
      <AdminPageHeader
        icon={<BarChart3 size={20} />}
        title="Dashboard"
        description="Tổng quan vận hành học vụ, đề thi, lịch thi, giám sát và báo cáo toàn hệ thống."
        action={<AdminButton tone="secondary" onClick={refresh}>Làm mới</AdminButton>}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Lớp đang mở" value={countLabel(courses.data, courses.isFetching, courses.isError)} subtitle="Lớp học phần hoạt động toàn hệ thống" icon={<GraduationCap size={20} />} />
        <KpiCard title="Tài khoản hoạt động" value={countLabel(users.data, users.isFetching, users.isError)} subtitle="Tất cả vai trò, mỗi tài khoản tính một lần" icon={<Users size={20} />} />
        <KpiCard title="Đề chờ chuyên môn" value={countLabel(exams.data?.pagination.totalItems, exams.isFetching, exams.isError)} subtitle="Đề thi đang chờ duyệt" icon={<FileCheck size={20} />} tone="amber" />
        <KpiCard title="Ca thi đang mở" value={countLabel(monitoring.loading || monitoring.error ? undefined : openSchedules.length, monitoring.loading, Boolean(monitoring.error))} subtitle={monitoring.error ? 'Không thể tải dữ liệu giám sát' : monitoring.loading ? 'Đang tải cảnh báo…' : `${warningCount} cảnh báo`} icon={<CalendarClock size={20} />} tone="rose" />
      </div>
      {(courses.isError || users.isError || exams.isError || monitoring.error) && (
        <p role="alert" className="mt-4 text-sm text-rose-600">Không thể tải một số dữ liệu tổng quan. Nhấn Làm mới để thử lại.</p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Công việc cần xử lý</h2>
              <p className="mt-1 text-[13px] text-slate-500">Đề chờ duyệt và ca thi đang diễn ra cần theo dõi.</p>
            </div>
            <AdminButton tone="secondary" onClick={() => navigate('/admin/exams')}>Xem đề thi</AdminButton>
          </div>
          <div className="divide-y divide-gray-100">
            {exams.isFetching && !exams.data && <p role="status" className="p-6 text-sm text-slate-500">Đang tải đề chờ duyệt…</p>}
            {exams.isError && <p className="p-6 text-sm text-rose-600">Không thể tải đề chờ duyệt.</p>}
            {!exams.isError && exams.data?.items.map((exam) => <QueueItem
              key={exam.id}
              badge={<AppBadge tone="amber">Chờ chuyên môn</AppBadge>}
              title={exam.title}
              description={`${exam.subject.name} · ${exam.semester.name} · ${exam.creator.fullName}`}
              actionLabel="Theo dõi"
              onAction={() => navigate('/admin/exams')}
            />)}
            {monitoring.loading && <p role="status" className="p-6 text-sm text-slate-500">Đang tải ca thi…</p>}
            {monitoring.error && <p className="p-6 text-sm text-rose-600">Không thể tải ca thi đang mở.</p>}
            {!monitoring.error && !monitoring.loading && openSchedules.map((schedule) => <QueueItem
              key={schedule.id}
              badge={<AppBadge tone={schedule.warnings > 0 ? 'rose' : 'emerald'}>{schedule.warnings > 0 ? 'Cảnh báo' : 'Đang thi'}</AppBadge>}
              title={schedule.scheduleName}
              description={`${schedule.subjectName} · ${schedule.warnings} cảnh báo · ${schedule.disconnected} sinh viên mất kết nối`}
              actionLabel="Giám sát"
              onAction={() => navigate('/admin/proctoring')}
            />)}
            {!exams.isFetching && !exams.isError && exams.data?.pagination.totalItems === 0 && !monitoring.loading && !monitoring.error && openSchedules.length === 0 && (
              <p className="p-6 text-sm text-slate-500">Không có đề chờ duyệt hoặc ca thi đang mở.</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-950">Truy cập nhanh</h2>
          <p className="mt-1 text-[13px] text-slate-500">Các luồng Admin dùng thường xuyên.</p>
          <div className="mt-5 grid grid-cols-1 gap-3">
            <QuickAction icon={<GraduationCap size={18} />} label="Quản lý lớp học phần" onClick={() => navigate('/admin/class-sections')} />
            <QuickAction icon={<Database size={18} />} label="Ngân hàng câu hỏi chung" onClick={() => navigate('/admin/shared-question-bank')} />
            <QuickAction icon={<CalendarClock size={18} />} label="Lịch thi và phân công" onClick={() => navigate('/admin/exam-schedules')} />
            <QuickAction icon={<BarChart3 size={18} />} label="Báo cáo toàn trường" onClick={() => navigate('/admin/reports')} />
          </div>
        </section>
      </div>
    </AdminLayout>
  )
}

function KpiCard({
  title,
  value,
  subtitle,
  icon,
  tone = 'emerald',
}: {
  title: string
  value: string
  subtitle: string
  icon: ReactNode
  tone?: 'emerald' | 'amber' | 'rose'
}) {
  const toneClassName = {
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
  }[tone]

  return (
    <section className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:shadow-sm">
      <div>
        <p className="text-xs font-medium text-slate-500">{title}</p>
        <p className="mt-1 text-2xl font-semibold text-slate-950">{value}</p>
        <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
      </div>
      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${toneClassName}`}>
        {icon}
      </div>
    </section>
  )
}

function QueueItem({
  badge,
  title,
  description,
  actionLabel,
  onAction,
}: {
  badge: ReactNode
  title: string
  description: string
  actionLabel: string
  onAction: () => void
}) {
  return (
    <div className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {badge}
          <p className="text-sm font-semibold text-slate-950">{title}</p>
        </div>
        <p className="text-[13px] text-slate-500">{description}</p>
      </div>
      <AdminButton tone="secondary" onClick={onAction}>{actionLabel}</AdminButton>
    </div>
  )
}

function QuickAction({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition-colors hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
    >
      {icon}
      {label}
    </button>
  )
}
