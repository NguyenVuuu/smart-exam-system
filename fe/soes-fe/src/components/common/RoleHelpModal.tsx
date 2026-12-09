import {
  ArrowRight,
  BookOpen,
  Bot,
  CalendarClock,
  ClipboardList,
  Database,
  FileCheck,
  GraduationCap,
  HelpCircle,
  ScanFace,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { UserRole } from '../../types/auth.types'

interface HelpItem {
  title: string
  description: string
  icon: ReactNode
  path?: string
}

interface RoleHelpConfig {
  badge: string
  title: string
  subtitle: string
  accent: 'blue' | 'emerald'
  items: HelpItem[]
  tips: string[]
}

const ROLE_HELP_CONTENT: Partial<Record<UserRole, RoleHelpConfig>> = {
  STUDENT: {
    badge: 'Sinh viên',
    title: 'Hướng dẫn sử dụng Cổng Sinh viên',
    subtitle: 'Quy trình học tập, tham gia lớp học phần, thi trực tuyến và tra cứu kết quả.',
    accent: 'blue',
    items: [
      {
        title: '1. Đăng ký & Xác minh khuôn mặt',
        description: 'Hoàn tất đăng ký khuôn mặt lần đầu (trên web hoặc ứng dụng di động). Khi vào bài thi có yêu cầu giám sát, hệ thống sẽ xác minh lại khuôn mặt trước khi bắt đầu.',
        icon: <ScanFace size={18} />,
      },
      {
        title: '2. Lớp học phần & Tài liệu',
        description: 'Theo dõi bài đăng thông báo, danh sách bài thi, tải tài liệu học tập và xem thành viên trong từng lớp học phần.',
        icon: <BookOpen size={18} />,
        path: '/student/subjects',
      },
      {
        title: '3. Trợ lý học tập AI',
        description: 'Hỏi đáp theo tài liệu của lớp, làm bài luyện tập và rà soát các chủ đề cần ôn tập trước kỳ thi.',
        icon: <Bot size={18} />,
        path: '/student/learning',
      },
      {
        title: '4. Làm bài thi & Quy định phòng thi',
        description: 'Kiểm tra lịch thi tại mục Bài thi. Trong khi thi, giữ khuôn mặt trong khung hình camera, không chuyển tab hoặc thoát chế độ toàn màn hình nếu ca thi yêu cầu.',
        icon: <ClipboardList size={18} />,
        path: '/student/exams',
      },
      {
        title: '5. Xem điểm & Gửi phúc khảo',
        description: 'Sau khi giảng viên công bố điểm, bạn có thể xem chi tiết bài làm (nếu ca thi cho phép) và gửi yêu cầu phúc khảo trực tiếp trên trang kết quả.',
        icon: <GraduationCap size={18} />,
        path: '/student/scores',
      },
    ],
    tips: [
      'Đảm bảo ánh sáng đều và cấp quyền Camera / Chia sẻ màn hình trước giờ thi ít nhất 5–10 phút.',
      'Thông báo bài đăng mới, tài liệu mới, ca thi mới và kết quả điểm sẽ hiển thị realtime ở biểu tượng chuông.',
    ],
  },
  TEACHER: {
    badge: 'Giảng viên',
    title: 'Hướng dẫn sử dụng Cổng Giảng viên',
    subtitle: 'Quản lý lớp học phần, ngân hàng câu hỏi, đề thi, coi thi realtime và chấm phúc khảo.',
    accent: 'blue',
    items: [
      {
        title: '1. Lớp học phần, Bài đăng & Tài liệu',
        description: 'Đăng thông báo trên bảng tin lớp học phần và tải tài liệu học tập (PDF, DOCX, PPTX) cho sinh viên; bật/tắt chia sẻ tài liệu cho Trợ lý AI.',
        icon: <BookOpen size={18} />,
        path: '/teacher/courses',
      },
      {
        title: '2. Ngân hàng câu hỏi & Gắn chủ đề AI',
        description: 'Soạn câu hỏi trắc nghiệm/lập trình, dùng AI gợi ý chủ đề hoặc sinh câu hỏi tự động từ tài liệu, và rà soát chất lượng câu hỏi trước khi dùng.',
        icon: <Database size={18} />,
        path: '/teacher/question-bank',
      },
      {
        title: '3. Tạo đề thi & Sinh đề tự động',
        description: 'Tạo đề thủ công hoặc theo ma trận tự động. Đề cuối kỳ cần gửi qua quy trình Duyệt chuyên môn trước khi tổ chức thi.',
        icon: <ClipboardList size={18} />,
        path: '/teacher/exams',
      },
      {
        title: '4. Lịch coi thi & Giám sát ca thi Live',
        description: 'Theo dõi ca thi được phân công, xem camera/màn hình trực tiếp, nhận cảnh báo vi phạm realtime và xử lý gia hạn giờ hoặc buộc nộp bài.',
        icon: <ShieldAlert size={18} />,
        path: '/teacher/proctoring',
      },
      {
        title: '5. Kết quả, Xuất bảng điểm & Phúc khảo',
        description: 'Xem phổ điểm, chấm tự luận/lập trình, xuất bảng điểm và xử lý các yêu cầu phúc khảo của sinh viên.',
        icon: <FileCheck size={18} />,
        path: '/teacher/grading-reports',
      },
    ],
    tips: [
      'Khi có sinh viên vi phạm trong ca thi đang giám sát, hệ thống sẽ đẩy cảnh báo toast realtime ngay trên màn hình.',
      'Trưởng bộ môn hoặc thành viên nhóm duyệt đề có thêm mục Duyệt chuyên môn để kiểm tra và phê duyệt đề cuối kỳ.',
    ],
  },
  EDUCATION_OFFICER: {
    badge: 'Giáo vụ',
    title: 'Hướng dẫn sử dụng Cổng Giáo vụ',
    subtitle: 'Điều phối học kỳ, lớp học phần, lịch thi tập trung và theo dõi công tác khảo thí.',
    accent: 'emerald',
    items: [
      {
        title: '1. Học kỳ, Bộ môn & Lớp học phần',
        description: 'Thiết lập học kỳ/năm học, quản lý cơ cấu bộ môn – môn học, tạo lớp học phần và xếp danh sách sinh viên ghi danh.',
        icon: <GraduationCap size={18} />,
        path: '/admin/class-sections',
      },
      {
        title: '2. Theo dõi đề thi & Nhóm duyệt đề',
        description: 'Theo dõi tiến độ duyệt đề thi cuối kỳ từ các bộ môn và quản lý danh sách nhóm duyệt đề.',
        icon: <FileCheck size={18} />,
        path: '/admin/exams',
      },
      {
        title: '3. Lịch thi tập trung & Phân công coi thi',
        description: 'Lập ca thi tập trung từ các đề cuối kỳ đã được duyệt, gán lớp học phần và phân công giảng viên coi thi không trùng lịch.',
        icon: <CalendarClock size={18} />,
        path: '/admin/exam-schedules',
      },
      {
        title: '4. Giám sát thi & Báo cáo',
        description: 'Theo dõi tình hình các ca thi đang diễn ra, tổng hợp cảnh báo vi phạm và xem báo cáo kết quả toàn trường.',
        icon: <ShieldAlert size={18} />,
        path: '/admin/proctoring',
      },
    ],
    tips: [
      'Các mục hiển thị trên menu bên trái phụ thuộc vào quyền hạn được Quản trị viên cấp cho tài khoản Giáo vụ.',
      'Khi đề cuối kỳ được duyệt xong, hệ thống sẽ gửi thông báo realtime kèm đường dẫn tới Lịch thi và Phân công.',
    ],
  },
  ADMIN: {
    badge: 'Quản trị viên',
    title: 'Hướng dẫn sử dụng Cổng Quản trị viên',
    subtitle: 'Quản trị toàn bộ người dùng, phân quyền, học vụ, giám sát hệ thống và cấu hình.',
    accent: 'emerald',
    items: [
      {
        title: '1. Người dùng & Phân quyền (RBAC)',
        description: 'Quản lý tài khoản Giảng viên, Sinh viên, Giáo vụ, Quản trị viên; import hàng loạt và cấu hình ma trận quyền chi tiết.',
        icon: <Users size={18} />,
        path: '/admin/users',
      },
      {
        title: '2. Học vụ & Ngân hàng câu hỏi chung',
        description: 'Quản lý học kỳ, bộ môn, môn học, lớp học phần và kiểm duyệt câu hỏi đóng góp vào ngân hàng câu hỏi chung.',
        icon: <ShieldCheck size={18} />,
        path: '/admin/shared-question-bank',
      },
      {
        title: '3. Tổ chức thi & Giám sát toàn hệ thống',
        description: 'Theo dõi đề thi, lịch thi tập trung, giám sát ca thi trực tiếp và xem báo cáo thống kê toàn trường.',
        icon: <CalendarClock size={18} />,
        path: '/admin/exam-schedules',
      },
      {
        title: '4. Audit Log & Cấu hình hệ thống',
        description: 'Tra cứu nhật ký thao tác hệ thống (Audit Log) và cấu hình thông tin đơn vị, quy tắc thi mặc định, Trợ lý AI.',
        icon: <ScrollText size={18} />,
        path: '/admin/settings',
      },
    ],
    tips: [
      'Bạn có thể tùy chỉnh quy tắc thi mặc định và thông số AI trong mục Cấu hình để áp dụng thống nhất toàn trường.',
      'Sử dụng Audit Log để kiểm tra lịch sử thay đổi dữ liệu quan trọng và phân quyền.',
    ],
  },
}

interface RoleHelpModalProps {
  role: UserRole
  open: boolean
  onClose: () => void
}

export default function RoleHelpModal({ role, open, onClose }: RoleHelpModalProps) {
  const navigate = useNavigate()
  const config = ROLE_HELP_CONTENT[role] ?? ROLE_HELP_CONTENT.TEACHER!

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  const isEmerald = config.accent === 'emerald'
  const badgeStyle = isEmerald
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : 'bg-blue-50 text-blue-700 border-blue-200'
  const iconStyle = isEmerald
    ? 'bg-emerald-50 text-emerald-600'
    : 'bg-blue-50 text-blue-600'
  const buttonStyle = isEmerald
    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
    : 'bg-blue-600 hover:bg-blue-700 text-white'
  const tipBoxStyle = isEmerald
    ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
    : 'border-blue-200 bg-blue-50/60 text-blue-900'

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      onMouseDown={onClose}
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="role-help-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-start gap-3">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
              <HelpCircle size={22} />
            </div>
            <div>
              <span className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase ${badgeStyle}`}>
                {config.badge}
              </span>
              <h2 id="role-help-modal-title" className="mt-1 text-lg font-bold text-slate-950">
                {config.title}
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">{config.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            className="cursor-pointer rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* Desktop Table View */}
            <table className="hidden w-full border-collapse text-left text-sm sm:table">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="w-[30%] px-4 py-3">Chức năng</th>
                  <th className="px-4 py-3">Hướng dẫn sử dụng</th>
                  <th className="w-[120px] px-4 py-3 text-right">Đi nhanh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {config.items.map((item) => (
                  <tr key={item.title} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-start gap-2.5">
                        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconStyle}`}>
                          {item.icon}
                        </span>
                        <span className="font-semibold text-slate-900">{item.title}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs leading-relaxed text-slate-600">
                      {item.description}
                    </td>
                    <td className="px-4 py-3.5 text-right align-top">
                      {item.path ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose()
                            navigate(item.path!)
                          }}
                          className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            isEmerald
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                          }`}
                        >
                          <span>Mở</span>
                          <ArrowRight size={13} />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobile Table Rows */}
            <div className="divide-y divide-slate-100 sm:hidden">
              {config.items.map((item) => (
                <div key={item.title} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconStyle}`}>
                        {item.icon}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                    </div>
                    {item.path && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose()
                          navigate(item.path!)
                        }}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          isEmerald
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        <span>Mở</span>
                        <ArrowRight size={12} />
                      </button>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">{item.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-xl border p-4 ${tipBoxStyle}`}>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              <Settings size={14} /> Lưu ý nhanh
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed">
              {config.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className={`cursor-pointer rounded-xl px-5 py-2 text-sm font-semibold shadow-xs transition-colors ${buttonStyle}`}
          >
            Đã hiểu
          </button>
        </div>
      </section>
    </div>
  )
}
