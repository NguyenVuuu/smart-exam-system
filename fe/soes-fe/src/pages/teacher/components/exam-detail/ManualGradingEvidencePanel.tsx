import { BookOpen } from 'lucide-react'
import type { ProgrammingEvidenceSelection } from '../../types/programming-evidence.types'
import { selectedEvidence, type useProgrammingEvidence } from './programming-evidence'
import { ProgrammingEvidenceView } from './ProgrammingEvidenceView'
import { QuestionAdjustmentFeedback } from './QuestionAdjustmentFeedback'

export function ManualGradingEvidencePanel({ query, value, onChange }: {
  query: ReturnType<typeof useProgrammingEvidence>; value: ProgrammingEvidenceSelection[];
  onChange: (value: ProgrammingEvidenceSelection[]) => void;
}) {
  const questions = query.data?.filter(question => !question.questionType || question.questionType === 'PROGRAMMING')
  return <section className="mb-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
    <div className="flex items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-blue-950"><BookOpen size={16} /> Đánh giá bài làm theo tiêu chí</h4>
      <button type="button" disabled={query.isFetching} onClick={() => { onChange([]); void query.reload() }} className="text-xs font-semibold text-blue-800 underline disabled:opacity-50">Tải lại bài làm</button>
    </div>
    <p className="text-xs leading-5 text-slate-700">Dùng để chấm phương pháp, thuật toán hoặc tiêu chí testcase chưa đánh giá được. Chọn bài lập trình để đọc yêu cầu đề và mã sinh viên, rồi ghi tiêu chí cùng nhận xét bên dưới.</p>
    {query.isError ? <p role="alert" className="text-xs text-rose-700">Không tải được bài làm. Vui lòng tải lại bài làm.</p>
      : !questions ? <p role="status" className="text-xs text-slate-500">Đang tải yêu cầu đề và mã nguồn...</p>
      : !questions.length ? <p className="text-xs text-slate-600">Bài này không có câu lập trình. Bạn vẫn có thể ghi rõ tiêu chí chấm tay trong phần nhận xét.</p>
      : questions.map(question => {
        const selected = value.find(item => item.submissionId === question.submissionId)
        return <div key={question.submissionId} className="space-y-3 rounded-lg border border-blue-100 bg-white p-3">
          <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold"><input type="checkbox" checked={Boolean(selected)} className="mt-0.5"
            onChange={() => onChange(selected ? value.filter(item => item.submissionId !== question.submissionId)
              : [...value, { submissionId: question.submissionId, fingerprint: question.fingerprint, parts: ['REQUIREMENTS', 'SOURCE_CODE'], feedback: { explanation: '' } }])} />{question.questionTitle}</label>
          {selected && <>
            <ProgrammingEvidenceView question={selectedEvidence(question, selected)} />
            <QuestionAdjustmentFeedback question={question} selection={selected}
              onChange={updated => onChange(value.map(item => item.submissionId === updated.submissionId ? updated : item))} />
            <label className="flex items-center gap-2 text-xs text-blue-900"><input type="checkbox" disabled={!question.aiReview} checked={selected.parts.includes('AI_REVIEW')}
              onChange={() => onChange(value.map(item => item.submissionId !== selected.submissionId ? item : { ...item,
                parts: item.parts.includes('AI_REVIEW') ? ['REQUIREMENTS', 'SOURCE_CODE'] : ['REQUIREMENTS', 'SOURCE_CODE', 'AI_REVIEW'] }))} />Kèm đánh giá AI (tham khảo)</label>
          </>}
        </div>
      })}
    <p className="text-xs leading-5 text-blue-900">Đề bài và mã nguồn được lưu cùng nhận xét của giảng viên. Điểm điều chỉnh do giảng viên quyết định theo tiêu chí chấm.</p>
  </section>
}
