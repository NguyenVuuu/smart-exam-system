import type { ProgrammingEvidenceQuestion, ProgrammingEvidenceSelection } from '../../types/programming-evidence.types'
import HtmlContent from '../../../../components/common/HtmlContent'

export function QuestionAdjustmentFeedback({ question, selection, onChange, confirmAnswer = false }: {
  question: ProgrammingEvidenceQuestion; selection: ProgrammingEvidenceSelection;
  onChange: (selection: ProgrammingEvidenceSelection) => void; confirmAnswer?: boolean;
}) {
  const feedback = selection.feedback ?? { explanation: '' }
  return <div className="space-y-3 border-t border-slate-200 pt-3">
    <p className="text-xs font-semibold text-slate-900">Giải thích gửi cho sinh viên về câu này</p>
    {confirmAnswer && question.answerOptions && <fieldset className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
      <legend className="px-1 text-xs font-semibold text-emerald-900">Đáp án đúng do giảng viên xác nhận *</legend>
      {question.answerOptions.map(option => <label key={option.id} className="flex cursor-pointer items-start gap-2 text-xs">
        <input type="checkbox" className="mt-0.5" checked={feedback.correctedOptionIds?.includes(option.id) ?? false} onChange={() => {
          const ids = feedback.correctedOptionIds ?? []
          onChange({ ...selection, feedback: { ...feedback, correctedOptionIds: ids.includes(option.id) ? ids.filter(id => id !== option.id)
            : question.questionType === 'MULTIPLE_CHOICE' ? [...ids, option.id] : [option.id] } })
        }} /><span className="font-semibold">{option.label}.</span><HtmlContent content={option.content} className="min-w-0 text-xs" />
      </label>)}
      <p className="text-[11px] text-emerald-900">Lưu đáp án xác nhận trong bằng chứng điều chỉnh; không thay đổi cấu hình đề thi.</p>
    </fieldset>}
    <label className="block text-xs font-semibold text-slate-700">Nhận xét cho câu này (ít nhất 5 ký tự) *
      <textarea rows={2} maxLength={1000} value={feedback.explanation} onChange={event => onChange({ ...selection, feedback: { ...feedback, explanation: event.target.value } })}
        placeholder="Nêu rõ câu sai ở đâu, căn cứ và cách điều chỉnh. Nếu cấu hình đáp án sai, ghi rõ đây là lỗi cấu hình."
        className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-xs font-normal" />
    </label>
    <p className="text-[11px] leading-5 text-slate-500">Sinh viên sẽ thấy nhận xét và bằng chứng của các câu đã chọn sau khi công bố điểm và ca thi kết thúc. Testcase ẩn được giữ kín.</p>
  </div>
}
