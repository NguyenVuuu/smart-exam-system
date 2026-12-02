import { Wrench } from 'lucide-react'
import type { ProgrammingEvidenceSelection } from '../../types/programming-evidence.types'
import { selectedEvidence, type useProgrammingEvidence } from './programming-evidence'
import { ProgrammingEvidenceView } from './ProgrammingEvidenceView'
import { QuestionAdjustmentFeedback } from './QuestionAdjustmentFeedback'

export function SystemGradingEvidencePanel({ query, value, onChange }: {
  query: ReturnType<typeof useProgrammingEvidence>; value: ProgrammingEvidenceSelection[];
  onChange: (value: ProgrammingEvidenceSelection[]) => void;
}) {
  return <section className="mb-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
    <div className="flex items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-amber-950"><Wrench size={16} /> Đối chiếu cấu hình chấm</h4>
      <button type="button" disabled={query.isFetching} onClick={() => { onChange([]); void query.reload() }} className="text-xs font-semibold text-amber-800 underline disabled:opacity-50">Tải lại dữ liệu</button>
    </div>
    <p className="text-xs leading-5 text-slate-700">Dùng khi giảng viên đặt sai đáp án hoặc testcase. Chọn câu bị cấu hình sai để đối chiếu dữ liệu hệ thống đã dùng với bài làm sinh viên.</p>
    {query.isError ? <p role="alert" className="text-xs text-rose-700">Không tải được cấu hình chấm. Vui lòng tải lại dữ liệu.</p>
      : !query.data ? <p role="status" className="text-xs text-slate-500">Đang tải đáp án và kết quả chấm...</p>
      : !query.data.length ? <p className="text-xs text-slate-600">Chưa có câu hỏi để đối chiếu cấu hình.</p>
      : query.data.map(question => {
        const selected = value.find(item => item.submissionId === question.submissionId)
        const programming = !question.questionType || question.questionType === 'PROGRAMMING'
        const unavailable = programming && !question.testCases?.length
        return <div key={question.submissionId} className="space-y-3 rounded-lg border border-amber-100 bg-white p-3">
          <span className="text-[11px] font-semibold uppercase text-amber-700">{programming ? 'Cấu hình testcase' : 'Cấu hình đáp án trắc nghiệm'}</span>
          <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold"><input type="checkbox" disabled={unavailable} checked={Boolean(selected)} className="mt-0.5"
            onChange={() => onChange(selected ? value.filter(item => item.submissionId !== question.submissionId)
              : [...value, { submissionId: question.submissionId, fingerprint: question.fingerprint, parts: ['REQUIREMENTS', programming ? 'TEST_CASES' : 'ANSWER_KEY'], feedback: { explanation: '' } }])} />{question.questionTitle}</label>
          {unavailable && <p className="text-xs text-slate-500">Chưa có kết quả testcase đã lưu để đối chiếu.</p>}
          {selected && <><ProgrammingEvidenceView question={selectedEvidence(question, selected)} />
            <QuestionAdjustmentFeedback question={question} selection={selected} confirmAnswer={!programming}
              onChange={updated => onChange(value.map(item => item.submissionId === updated.submissionId ? updated : item))} /></>}
        </div>
      })}
    <p className="text-xs leading-5 text-amber-900">Ghi rõ đáp án hoặc kết quả đúng và vì sao cấu hình cũ sai trong phần giải thích bên dưới. Thao tác này lưu bằng chứng và điều chỉnh điểm bài đang chọn; không sửa đáp án hay tự chấm lại cả lớp.</p>
  </section>
}
