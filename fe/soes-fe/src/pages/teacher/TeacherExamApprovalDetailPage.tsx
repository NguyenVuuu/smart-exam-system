import { ArrowLeft, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react'
import axios from 'axios'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import TeacherLayout from './components/TeacherLayout'
import TeacherPageHeader from './components/TeacherPageHeader'
import ApprovalRejectModal from './components/department-approval/ApprovalRejectModal'
import { ExamReviewContent } from './components/department-approval/ApprovalReviewModal'
import ExamReviewHistoryTab from './components/department-approval/ExamReviewHistoryTab'
import { approveExam, getExamApprovalDetail, getExamReviewHistory, rejectExam } from './api/teacher-approvals.api'
import { toReviewExam } from './mappers/teacher-review-snapshot.mapper'
import { useAccountQuery } from '../../hooks/useAccountQuery'
import type { ApprovalItem } from './types/teacher-approval.types'
import { useReviewGroupAccess } from './hooks/useReviewGroupAccess'

export default function TeacherExamApprovalDetailPage() {
  const { examId } = useParams<{ examId: string }>()
  const navigate = useNavigate()
  const accessQuery = useReviewGroupAccess()
  const [activeTab, setActiveTab] = useState<'CURRENT' | 'HISTORY'>('CURRENT')
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null)
  const [questionNotes, setQuestionNotes] = useState<Record<string, string>>({})
  const [rejectionReason, setRejectionReason] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [saving, setSaving] = useState(false)
  const query = useAccountQuery(['exam-approval-detail', examId], async () => {
    const [detail, history] = await Promise.all([getExamApprovalDetail(examId!), getExamReviewHistory(examId!)])
    return { detail, history }
  }, Boolean(examId && accessQuery.data?.canReview === true))
  const detail = query.data?.detail ?? null
  const history = query.data?.history ?? []
  const exam = useMemo(() => detail ? toReviewExam(detail) : null, [detail])
  const loading = accessQuery.isLoading || query.isFetching
  const error = query.isError ? 'Không thể tải phiên bản đề hoặc bạn không có quyền xem đề này.' : null

  const selectedRound = history.find((round) => round.id === selectedHistoryId) ?? history[0] ?? null
  const readOnly = detail?.reviewRound.status === 'APPROVED'
  const finalApproval = history.find((round) => round.decision?.type === 'APPROVE')?.decision ?? null
  const selectedRoundIndex = selectedRound ? history.findIndex((round) => round.id === selectedRound.id) : -1
  const previousRound = selectedRoundIndex >= 0 ? history[selectedRoundIndex + 1] ?? null : null
  const selectedHistoryExam = useMemo(() => {
    if (!detail || !selectedRound) return null
    return toReviewExam({ ...detail, snapshot: selectedRound.snapshot })
  }, [detail, selectedRound])
  const previousHistoryExam = useMemo(() => {
    if (!detail || !previousRound) return null
    return toReviewExam({ ...detail, snapshot: previousRound.snapshot })
  }, [detail, previousRound])

  const approvalItem: ApprovalItem | null = exam ? {
    kind: 'EXAM',
    id: exam.id,
    title: exam.title,
    subjectName: exam.subjectName,
    authorId: exam.authorId,
    authorName: exam.authorName,
    createdAt: history[0]?.submittedAt ?? exam.createdAt,
    version: history[0]?.version ?? 1,
    source: exam,
  } : null

  const notes = Object.entries(questionNotes)
    .filter(([, note]) => note.trim())
    .map(([questionId, note]) => ({ questionId, note: note.trim() }))

  const handleApprove = async () => {
    if (!examId) return
    if (notes.length) {
      toast.error('Đề đang có góp ý cần sửa. Hãy gửi yêu cầu sửa hoặc xóa các góp ý trước khi duyệt.')
      return
    }
    setSaving(true)
    try {
      await approveExam(examId)
      toast.success('Đã duyệt đề thi cuối kỳ.')
      navigate('/teacher/department-approvals')
    } catch (requestError) {
      toast.error(axios.isAxiosError(requestError) && requestError.response?.status === 409
        ? 'Đề đã được người khác xử lý trước.'
        : 'Không thể duyệt đề. Vui lòng thử lại.')
    } finally {
      setSaving(false)
    }
  }

  const handleReject = async () => {
    if (!examId || (!rejectionReason.trim() && !notes.length)) return
    setSaving(true)
    try {
      await rejectExam(examId, rejectionReason, notes)
      toast.success('Đã yêu cầu tác giả sửa đề.')
      navigate('/teacher/department-approvals')
    } catch (requestError) {
      toast.error(axios.isAxiosError(requestError) && requestError.response?.status === 409
        ? 'Đề đã được người khác xử lý trước.'
        : 'Không thể gửi yêu cầu sửa đề.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <TeacherShell>
      <button
        type="button"
        onClick={() => navigate('/teacher/department-approvals')}
        className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-700"
      >
        <ArrowLeft size={17} /> Quay lại danh sách
      </button>
      <TeacherPageHeader
        title={readOnly ? "L\u1ecbch s\u1eed duy\u1ec7t \u0111\u1ec1" : "Duy\u1ec7t \u0111\u1ec1 thi cu\u1ed1i k\u1ef3"}
        description={readOnly ? "Xem l\u1ea1i c\u00e1c phi\u00ean b\u1ea3n v\u00e0 quy\u1ebft \u0111\u1ecbnh duy\u1ec7t c\u1ee7a \u0111\u1ec1." : "Xem to\u00e0n b\u1ed9 n\u1ed9i dung, l\u1ecbch s\u1eed x\u1eed l\u00fd v\u00e0 g\u1eedi quy\u1ebft \u0111\u1ecbnh duy\u1ec7t chuy\u00ean m\u00f4n."}
        icon={<ShieldCheck size={21} />}
      />

      {accessQuery.data?.canReview !== true && !accessQuery.isLoading ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">Bạn chưa là thành viên đang hoạt động của nhóm duyệt bộ môn.</div>
      ) : loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Đang tải nội dung đề duyệt...</div>
      ) : error || !exam || !approvalItem ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error ?? "Không tìm thấy đề cần duyệt."}</div>
      ) : (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{readOnly ? `L\u1ecbch s\u1eed duy\u1ec7t \u0111\u1ec1 - L\u1ea7n g\u1eedi ${approvalItem.version}` : `Duy\u1ec7t \u0111\u1ec1 thi cu\u1ed1i k\u1ef3 - L\u1ea7n g\u1eedi ${approvalItem.version}`}</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-950">{exam.title}</h2>
                <p className="mt-1 text-sm text-slate-500">{exam.subjectName} - {"Ng\u01b0\u1eddi ra \u0111\u1ec1"}: {exam.authorName}</p>
                {readOnly && finalApproval && <p className="mt-1 text-xs font-semibold text-emerald-700">{"\u0110\u01b0\u1ee3c duy\u1ec7t b\u1edfi"} {finalApproval.reviewer.fullName}</p>}
              </div>
              <div className={`rounded-xl px-4 py-3 text-right text-xs ${readOnly ? "bg-emerald-50 text-emerald-800" : "bg-blue-50 text-blue-800"}`}>
                <p className="font-semibold">{readOnly ? "\u0110\u00e3 duy\u1ec7t" : "\u0110ang ch\u1edd x\u1eed l\u00fd"}</p>
                <p className="mt-1">{exam.questions.length} cau - {exam.totalPoints} diem - {exam.defaultDurationMinutes} phut</p>
              </div>
            </div>
          </section>

          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button type="button" onClick={() => setActiveTab("CURRENT")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${activeTab === "CURRENT" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
              {readOnly ? "N\u1ed9i dung \u0111\u1ec1 \u0111\u00e3 duy\u1ec7t" : "\u0110\u1ec1 g\u1eedi duy\u1ec7t hi\u1ec7n t\u1ea1i"}
            </button>
            <button type="button" onClick={() => setActiveTab("HISTORY")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${activeTab === "HISTORY" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
              {readOnly ? `L\u1ecbch s\u1eed c\u00e1c phi\u00ean b\u1ea3n (${history.length})` : `L\u1ecbch s\u1eed y\u00eau c\u1ea7u s\u1eeda (${history.length})`}
            </button>
          </div>

          {activeTab === 'CURRENT' ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <ExamReviewContent
                exam={exam}
                questionNotes={questionNotes}
                onQuestionNoteChange={(questionId, note) => setQuestionNotes((current) => ({ ...current, [questionId]: note }))}
                interactiveNotes={!readOnly}
              />
            </section>
          ) : (
            <ExamReviewHistoryTab
              history={history}
              selectedRound={selectedRound}
              selectedExam={selectedHistoryExam}
              previousExam={previousHistoryExam}
              onSelect={(id) => setSelectedHistoryId(id)}
            />
          )}

          {activeTab === 'CURRENT' && !readOnly && <div className="sticky bottom-4 flex justify-end gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
            <button type="button" disabled={saving} onClick={() => setRejecting(true)} className="inline-flex items-center gap-2 rounded-xl bg-rose-50 px-5 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50">
              <XCircle size={17} /> Yêu cầu sửa đề
            </button>
            <button type="button" disabled={saving || notes.length > 0} onClick={() => void handleApprove()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
              <CheckCircle2 size={17} /> Duyệt chuyên môn
            </button>
          </div>}
        </div>
      )}

      {rejecting && approvalItem && (
        <ApprovalRejectModal
          item={approvalItem}
          reason={rejectionReason}
          onReasonChange={setRejectionReason}
          questionNotes={questionNotes}
          onClose={() => setRejecting(false)}
          onSubmit={() => void handleReject()}
        />
      )}
    </TeacherShell>
  )
}

function TeacherShell({ children }: { children: ReactNode }) {
  return <TeacherLayout mainClassName="space-y-6">{children}</TeacherLayout>
}
