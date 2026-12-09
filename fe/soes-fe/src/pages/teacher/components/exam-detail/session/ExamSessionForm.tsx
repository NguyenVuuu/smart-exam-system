import { Clock, Eye, Globe, HelpCircle, Lock, ShieldCheck, Shuffle, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import ExamNetworkInput, { OnlineIpNotice } from '../../../../../components/common/ExamNetworkInput'
import AppNumberInput from '../../../../../components/common/AppNumberInput'
import AppSelect from '../../../../../components/common/AppSelect'
import type { CourseOffering } from '../../../types/teacher-course.types'
import type {
  ExamIpMode,
  ExamDistributionMode,
  ResultReleaseMode,
} from '../../../types/teacher-exam.types'

const inputClassName =
  'h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-normal text-slate-800 outline-none transition-colors focus:border-blue-400'
const selectButtonClassName = 'bg-gray-50'
const whiteSelectButtonClassName = 'bg-white'

function addMinutesToTime(time: string, minutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  if (!match || !Number.isFinite(minutes) || minutes <= 0) return ''
  const startTotal = Number(match[1]) * 60 + Number(match[2])
  const endTotal = Math.min(startTotal + Math.round(minutes), 23 * 60 + 59)
  const hh = String(Math.floor(endTotal / 60)).padStart(2, '0')
  const mm = String(endTotal % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

export interface ExamSessionDraft {
  courseOfferingId: string
  examDate: string
  startTime: string
  endTime: string
  durationMinutes: number
  maxAttempts: number
  password: string
  resultReleaseMode: ResultReleaseMode
  resultReleaseAt: string
  allowStudentReview: boolean
  enableTabLock: boolean
  requireFullscreen: boolean
  enableWebcam: boolean
  enableScreenMonitoring: boolean
  blockCopyPaste: boolean
  blockRightClick: boolean
  ipMode: ExamIpMode
  allowedIpRange: string
  distributionMode: ExamDistributionMode
  randomQuestionCount: number
}

export function ExamSessionForm({
  draft,
  courses,
  onChange,
  onAdd,
  fieldErrors = {},
  onFieldChange,
  submitLabel = 'Thêm ca',
  showSubmit = true,
}: {
  draft: ExamSessionDraft
  courses: CourseOffering[]
  onChange: (draft: ExamSessionDraft) => void
  onAdd: () => void
  fieldErrors?: Partial<Record<keyof ExamSessionDraft, string>>
  onFieldChange?: (field: keyof ExamSessionDraft) => void
  submitLabel?: string
  showSubmit?: boolean
}) {
  const update = <K extends keyof ExamSessionDraft>(key: K, value: ExamSessionDraft[K]) => {
    onFieldChange?.(key)
    onChange({ ...draft, [key]: value })
  }

  const handleStartTimeChange = (value: string) => {
    onFieldChange?.('startTime')
    const autoEndTime = addMinutesToTime(value, draft.durationMinutes)
    if (autoEndTime) {
      onFieldChange?.('endTime')
      onChange({ ...draft, startTime: value, endTime: autoEndTime })
      return
    }
    onChange({ ...draft, startTime: value })
  }

  return (
    <div className="space-y-4">
      <SectionTitle icon={<Users size={15} className="text-blue-600" />} title="Lớp và thời gian thi" />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <Field label="Lớp học phần" error={fieldErrors.courseOfferingId} className="md:col-span-4">
          <AppSelect
            value={draft.courseOfferingId}
            onChange={(value) => update('courseOfferingId', value)}
            buttonClassName={selectButtonClassName}
            menuClassName="z-50"
            options={[
              { value: '', label: 'Chọn lớp học phần' },
              ...courses.map((course) => ({
                value: course.id,
                label: `${course.courseCode} - ${course.subjectName} (${course.totalStudents} SV)`,
              })),
            ]}
          />
        </Field>

        <Field label="Ngày thi" error={fieldErrors.examDate}>
          <input
            type="date"
            value={draft.examDate}
            onChange={(event) => update('examDate', event.target.value)}
            className={inputClassName}
          />
        </Field>

        <Field label="Giờ mở bài" error={fieldErrors.startTime}>
          <input
            type="time"
            value={draft.startTime}
            onChange={(event) => handleStartTimeChange(event.target.value)}
            className={inputClassName}
          />
        </Field>

        <Field label="Giờ đóng ca" error={fieldErrors.endTime}>
          <input
            type="time"
            value={draft.endTime}
            onChange={(event) => update('endTime', event.target.value)}
            className={inputClassName}
          />
        </Field>

        <Field label="Thời lượng làm bài" error={fieldErrors.durationMinutes}>
          <input type="text" value={`${draft.durationMinutes} phút`} disabled
            title="Thời lượng được lấy từ cấu hình đề thi"
            className={`${inputClassName} cursor-not-allowed bg-slate-100 text-slate-500`} />
        </Field>

        <Field label="Số lần làm bài" error={fieldErrors.maxAttempts} className="md:col-start-4">
          <input
            type="number"
            min={1}
            value={draft.maxAttempts}
            onChange={(event) => update('maxAttempts', Number(event.target.value))}
            className={inputClassName}
          />
        </Field>
      </div>

      <SectionTitle icon={<Lock size={15} className="text-blue-600" />} title="Truy cập và điểm số" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label="Mật khẩu vào thi" error={fieldErrors.password}>
          <input
            value={draft.password}
            onChange={(event) => update('password', event.target.value)}
            placeholder="Không bắt buộc"
            className={inputClassName}
          />
        </Field>

        <Field label="Hiển thị điểm">
          <AppSelect
            value={draft.resultReleaseMode}
            onChange={(value) => update('resultReleaseMode', value)}
            buttonClassName={selectButtonClassName}
            menuClassName="z-50"
            options={[
              { value: 'IMMEDIATE', label: 'Hiện điểm ngay sau khi nộp' },
              { value: 'MANUAL', label: 'Ẩn điểm, giảng viên công bố sau' },
            ]}
          />
        </Field>
      </div>

      <SectionTitle icon={<Eye size={15} className="text-blue-600" />} title="Xem lại bài làm" />
      <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
        <Toggle
          checked={draft.allowStudentReview}
          onChange={(value) => update('allowStudentReview', value)}
          label="Cho phép xem lại sau khi ca thi kết thúc và điểm được công bố"
        />
      </div>

      <SectionTitle
        icon={<ShieldCheck size={15} className="text-blue-600" />}
        title="Quy định thi"
        helpText="Cấu hình giám sát màn hình để hệ thống tự động chụp ảnh màn hình khi sinh viên chuyển tab hoặc thoát toàn màn hình. Nếu không bật giám sát màn hình, hệ thống vẫn ghi nhận vi phạm chuyển tab/toàn màn hình nhưng bằng chứng sẽ là ghi chú không có ảnh. Webcam chỉ dùng cho các vi phạm liên quan camera/khuôn mặt."
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 space-y-2">
          <Toggle checked={draft.enableTabLock} onChange={(value) => update('enableTabLock', value)} label="Theo dõi chuyển tab / ứng dụng khác" />
          <Toggle checked={draft.requireFullscreen} onChange={(value) => update('requireFullscreen', value)} label="Bắt buộc toàn màn hình" />
          <Toggle checked={draft.enableWebcam} onChange={(value) => update('enableWebcam', value)} label="Giám sát webcam" />
          <Toggle checked={draft.enableScreenMonitoring} onChange={(value) => update('enableScreenMonitoring', value)} label="Giám sát màn hình" />
          <Toggle checked={draft.blockCopyPaste} onChange={(value) => update('blockCopyPaste', value)} label="Chặn copy/paste" />
          <Toggle checked={draft.blockRightClick} onChange={(value) => update('blockRightClick', value)} label="Chặn chuột phải" />
        </div>

        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-normal text-slate-700">
            <Globe size={14} className="text-blue-600" />
            <span>Kiểm soát IP</span>
          </div>
          <AppSelect
            value={draft.ipMode}
            onChange={(value) => update('ipMode', value)}
            buttonClassName={whiteSelectButtonClassName}
            menuClassName="z-50"
            options={[
              { value: 'HOME', label: 'Thi tại nhà / Online' },
              { value: 'CAMPUS', label: 'Giới hạn IP trường' },
            ]}
          />
          {draft.ipMode === 'CAMPUS' && (
            <>
              <ExamNetworkInput
                value={draft.allowedIpRange}
                onChange={(value) => update('allowedIpRange', value)}
              />
              {fieldErrors.allowedIpRange && <p className="text-xs text-rose-600">{fieldErrors.allowedIpRange}</p>}
            </>
          )}
          {draft.ipMode !== 'CAMPUS' && <OnlineIpNotice />}
        </div>
      </div>

      <SectionTitle icon={<Shuffle size={15} className="text-blue-600" />} title="Phân phối đề khi sinh viên vào thi" />
      <div className={`grid grid-cols-1 gap-3 ${showSubmit ? 'md:grid-cols-[1fr_auto]' : ''}`}>
        <AppSelect
          value={draft.distributionMode}
          onChange={(value) => update('distributionMode', value)}
          buttonClassName={selectButtonClassName}
          menuClassName="z-50"
          options={[
            { value: 'FIXED_ORDER', label: 'Giữ nguyên thứ tự câu hỏi' },
            { value: 'SHUFFLE_QUESTIONS', label: 'Xáo thứ tự câu hỏi' },
            { value: 'SHUFFLE_QUESTIONS_AND_OPTIONS', label: 'Xáo câu hỏi và phương án' },
            { value: 'RANDOM_SUBSET', label: 'Chọn tập câu hỏi ngẫu nhiên theo phần' },
          ]}
        />
        {draft.distributionMode === 'RANDOM_SUBSET' && (
          <Field label="Số câu hỏi ngẫu nhiên" error={fieldErrors.randomQuestionCount}>
            <AppNumberInput
              min={1}
              value={draft.randomQuestionCount}
              onChange={(value) => update('randomQuestionCount', value)}
              suffix="câu"
            />
          </Field>
        )}
        {showSubmit && (
          <button
            type="button"
            onClick={onAdd}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Clock size={15} /> {submitLabel}
          </button>
        )}
      </div>
    </div>
  )
}

function Field({
  label,
  error,
  className = '',
  children,
}: {
  label: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {error && <span className="block text-xs text-rose-600">{error}</span>}
    </label>
  )
}

function SectionTitle({ icon, title, helpText }: { icon: ReactNode; title: string; helpText?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
      {icon}
      <span>{title}</span>
      {helpText && (
        <span className="group relative inline-flex">
          <button
            type="button"
            aria-label={`Trợ giúp: ${title}`}
            className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 outline-none transition-colors hover:bg-blue-50 hover:text-blue-600 focus:bg-blue-50 focus:text-blue-600"
          >
            <HelpCircle size={15} />
          </button>
          <span className="pointer-events-none absolute left-7 top-1/2 z-50 hidden w-96 max-w-[calc(100vw-8rem)] -translate-y-1/2 rounded-xl border border-slate-200 bg-white p-3 text-xs font-normal leading-5 text-slate-600 shadow-xl group-hover:block group-focus-within:block">
            {helpText}
          </span>
        </span>
      )}
    </div>
  )
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-2 text-sm font-normal text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-gray-300 accent-blue-600"
      />
      <span>{label}</span>
    </label>
  )
}
