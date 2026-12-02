import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Database,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Layers,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import TeacherSidebar from './components/TeacherSidebar'
import TeacherTopBar from './components/TeacherTopBar'
import { useTeacherCourses } from './hooks/useTeacherCourses'
import { useEffect } from 'react'
import { useAccountQuery } from '../../hooks/useAccountQuery'
import { getQuestionAudit } from './api/teacher-questions.api'
import { getDashboardMonitoring } from './api/teacher-dashboard.api'
import { violationTypeLabels } from './constants/violationLog.constants'
import { formatDateTime } from '../../utils/date.utils'

const loadAudit = () => getQuestionAudit({ page: 1, pageSize: 1 })

export default function TeacherDashboard() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const { courses, currentSemesterId, currentSemesterName, loading, error, retry } = useTeacherCourses()
  const audit = useAccountQuery(['teacher-dashboard-audit'], loadAudit)
  const monitoring = useAccountQuery(['teacher-dashboard-monitoring'], getDashboardMonitoring)
  const { reload: reloadMonitoring } = monitoring
  useEffect(() => {
    const timer = window.setInterval(() => void reloadMonitoring(), 30_000)
    return () => window.clearInterval(timer)
  }, [reloadMonitoring])
  const courseValue = (value: number) => loading ? 'Đang tải…' : error ? '—' : value
  const refresh = () => {
    retry()
    void audit.reload()
    void monitoring.reload()
  }
  const currentCourses = courses.filter(({ semesterId }) => semesterId === currentSemesterId)
  const currentStudentCount = currentCourses.reduce((total, course) => total + course.totalStudents, 0)
  const currentExamCount = currentCourses.reduce((total, course) => total + course.totalExams, 0)

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 font-sans text-slate-800">
      <TeacherSidebar />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TeacherTopBar />

        <main className="min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-6 py-7 lg:px-8">
          {/* Welcome Banner */}
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-7 text-white shadow-md relative overflow-hidden">
            <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none" />
            <div className="relative z-10 max-w-2xl">
              <span className="px-2.5 py-1 bg-white/20 text-white rounded-full text-xs font-medium tracking-wide uppercase">
                {loading ? 'Đang tải học kỳ…' : error ? 'Không thể tải học kỳ' : currentSemesterName ?? 'Chưa thiết lập học kỳ hiện tại'}
              </span>
              <h1 className="text-2xl font-bold mt-2 tracking-tight">
                Xin chào, {user?.fullName ?? 'Giảng viên'}!
              </h1>
              <p className="text-xs text-blue-100 mt-1 leading-relaxed">
                {monitoring.isError ? 'Không thể tải tổng quan giám sát.' : !monitoring.data ? 'Đang tải tổng quan giám sát…' :
                  `${monitoring.data.openScheduleCount} ca coi thi đang mở, ${monitoring.data.violationCount} sự kiện giám sát được ghi nhận trong các ca này.`}
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-4">
                <button type="button" onClick={refresh} className="px-4 py-2 bg-white/20 hover:bg-white/30 text-white font-semibold text-xs rounded-xl">Làm mới</button>
                <button
                  onClick={() => navigate('/teacher/proctoring')}
                  className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5"
                >
                  <ShieldAlert size={15} />
                  Giám sát Ca Thi Live
                </button>
                <button
                  onClick={() => navigate('/teacher/exams/auto-generator')}
                  className="px-4 py-2 bg-white text-blue-700 hover:bg-blue-50 font-semibold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5"
                >
                  <Layers size={15} className="text-blue-600" />
                  Sinh đề tự động
                </button>
              </div>
            </div>
          </div>

          {(error || audit.isError || monitoring.isError) && <p role="alert" className="text-sm text-rose-600">
            Không thể tải một số dữ liệu tổng quan. Nhấn Làm mới để thử lại.
          </p>}

          {/* Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-gray-500">Lớp HP Phụ Trách</p>
                <p className="text-2xl font-bold text-gray-900">{courseValue(currentCourses.length)}</p>
                <p className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                  <span>{loading || error ? 'Chưa có dữ liệu' : `${currentCourses.filter(({ status }) => status === 'ACTIVE').length} lớp đang mở`}</span>
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <BookOpen size={20} />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-gray-500">Tổng Sinh Viên</p>
                <p className="text-2xl font-bold text-gray-900">{courseValue(currentStudentCount)}</p>
                <p className="text-xs text-gray-400">Đã ghi danh kỳ này</p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Users size={20} />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-gray-500">Câu Hỏi Cần Rà Soát</p>
                <p className="text-2xl font-bold text-rose-600">{audit.isError ? '—' : audit.data ? audit.data.summary.requiredQuestionCount + audit.data.summary.warningQuestionCount : 'Đang tải…'}</p>
                <p className="text-xs text-rose-600 font-medium">Câu hỏi có lỗi hoặc cảnh báo chất lượng</p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <AlertCircle size={20} />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium text-gray-500">Ca Thi Theo Lớp</p>
                <p className="text-2xl font-bold text-emerald-600">{courseValue(currentExamCount)}</p>
                <p className="text-xs text-emerald-600 font-medium">Tổng số ca thi gắn với các lớp kỳ này</p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <FileCheck size={20} />
              </div>
            </div>
          </div>

          {/* Quick Actions Bar */}
          <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-3">
            <h2 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Chức Năng Nhanh Cho Giảng Viên</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              <button
                onClick={() => navigate('/teacher/question-bank')}
                className="p-3 bg-gray-50 hover:bg-blue-50/60 border border-gray-200/60 hover:border-blue-200 rounded-xl transition-all text-left space-y-1 group"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                  <Database size={16} />
                </div>
                <p className="text-xs font-semibold text-gray-900 group-hover:text-blue-600">Ngân Hàng Câu Hỏi</p>
                <p className="text-xs text-gray-400">Soạn tay & AI</p>
              </button>

              <button
                onClick={() => navigate('/teacher/question-audit')}
                className="p-3 bg-gray-50 hover:bg-rose-50/60 border border-gray-200/60 hover:border-rose-200 rounded-xl transition-all text-left space-y-1 group"
              >
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
                  <AlertCircle size={16} />
                </div>
                <p className="text-xs font-semibold text-gray-900 group-hover:text-rose-600">Rà Soát Câu Hỏi</p>
                <p className="text-xs text-gray-400">Kiểm tra chất lượng</p>
              </button>

              <button
                onClick={() => navigate('/teacher/exams/auto-generator')}
                className="p-3 bg-gray-50 hover:bg-indigo-50/60 border border-gray-200/60 hover:border-indigo-200 rounded-xl transition-all text-left space-y-1 group"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <Layers size={16} />
                </div>
                <p className="text-xs font-semibold text-gray-900 group-hover:text-indigo-600">Sinh Đề Tự Động</p>
                <p className="text-xs text-gray-400">Theo tiêu chí</p>
              </button>

              <button
                onClick={() => navigate('/teacher/exams')}
                className="p-3 bg-gray-50 hover:bg-blue-50/60 border border-gray-200/60 hover:border-blue-200 rounded-xl transition-all text-left space-y-1 group"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                  <FileText size={16} />
                </div>
                <p className="text-xs font-semibold text-gray-900 group-hover:text-blue-600">Quản Lý Bài Thi</p>
                <p className="text-xs text-gray-400">Cấu hình & công bố</p>
              </button>

              <button
                onClick={() => navigate('/teacher/proctoring')}
                className="p-3 bg-gray-50 hover:bg-amber-50/60 border border-gray-200/60 hover:border-amber-200 rounded-xl transition-all text-left space-y-1 group"
              >
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
                  <ShieldAlert size={16} />
                </div>
                <p className="text-xs font-semibold text-gray-900 group-hover:text-amber-600">Giám Sát Ca Thi</p>
                <p className="text-xs text-gray-400">Live Proctoring</p>
              </button>

              <button
                onClick={() => navigate('/teacher/grading-reports')}
                className="p-3 bg-gray-50 hover:bg-emerald-50/60 border border-gray-200/60 hover:border-emerald-200 rounded-xl transition-all text-left space-y-1 group"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                  <FileSpreadsheet size={16} />
                </div>
                <p className="text-xs font-semibold text-gray-900 group-hover:text-emerald-600">Thống Kê Phổ Điểm</p>
                <p className="text-xs text-gray-400">Xuất điểm bài thi</p>
              </button>
            </div>
          </div>

          {/* Active Courses & Proctoring Alert Feed */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Active Courses */}
            <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-gray-900">Lớp Học Phần Đang Phụ Trách</h2>
                <button
                  onClick={() => navigate('/teacher/courses')}
                  className="text-xs text-blue-600 hover:underline flex items-center gap-1 font-medium"
                >
                  Xem tất cả <ArrowRight size={14} />
                </button>
              </div>

              <div className="space-y-3">
                {loading && <p role="status" className="py-6 text-center text-xs text-gray-500">Đang tải lớp học phần…</p>}
                {error && <p className="py-6 text-center text-xs text-rose-600">{error}</p>}
                {!loading && !error && currentCourses.map((course) => (
                  <div
                    key={course.id}
                    onClick={() => navigate(`/teacher/courses/${course.id}`)}
                    className="p-4 border border-gray-100 rounded-xl hover:border-blue-200 hover:shadow-xs cursor-pointer transition-all flex items-center justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs shrink-0">
                        {course.subjectCode.substring(0, 3)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs font-bold text-gray-900 hover:text-blue-600">{course.subjectName}</h3>
                          <span className="px-2 py-0.5 text-xs font-semibold bg-blue-100 text-blue-700 rounded-md">
                            {course.courseCode}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          Sĩ số: <span className="font-semibold text-gray-700">{course.totalStudents} sinh viên</span> • {course.semesterName}
                        </p>
                      </div>
                    </div>

                    <button className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                      <ArrowRight size={16} />
                    </button>
                  </div>
                ))}
                {!loading && !error && currentCourses.length === 0 && (
                  <p className="py-6 text-center text-xs text-gray-500">
                    Chưa có lớp học phần được phân công trong học kỳ hiện tại.
                  </p>
                )}
              </div>
            </div>

            {/* Proctoring Warning Feed Sidebar */}
            <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-4 h-fit">
              <h2 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle size={15} className="text-amber-500" />
                Sự Kiện Giám Sát Ca Thi Đang Mở
              </h2>

              <div className="space-y-3">
                {monitoring.isError ? <p className="text-xs text-rose-600">Không thể tải sự kiện giám sát.</p> : !monitoring.data ?
                  <p role="status" className="text-xs text-gray-500">Đang tải sự kiện giám sát…</p> :
                  monitoring.data.violations.length === 0 ? <p className="text-xs text-gray-500">Chưa ghi nhận sự kiện giám sát trong các ca coi thi đang mở.</p> :
                  monitoring.data.violations.map((violation) => <div key={violation.id} className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl space-y-1">
                    <div className="flex flex-wrap justify-between gap-2 text-xs font-bold text-amber-800">
                      <span>{violation.studentName} ({violation.studentCode})</span>
                      <time dateTime={violation.timestamp} className="text-xs font-mono">{formatDateTime(violation.timestamp)}</time>
                    </div>
                    <p className="text-xs text-amber-700">{violationTypeLabels[violation.type] ?? violation.type}</p>
                  </div>)}
              </div>

              <button
                onClick={() => navigate('/teacher/proctoring')}
                className="w-full py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl transition-colors text-center"
              >
                Vào Phòng Giám Sát Ca Thi →
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
