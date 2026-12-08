import type { ProgrammingEvidenceQuestion } from '../../types/programming-evidence.types'
import { loopRequirementLabel } from '../../../../constants/programmingRequirements'

function plainText(value: string) {
  return /<(?:p|div|br|ul|ol|li|pre|h[1-6])(?:\s|>)/i.test(value)
    ? new DOMParser().parseFromString(value.replace(/<br\s*\/?\s*>/gi, '\n').replace(/<\/(?:p|div|li|pre|h[1-6])>/gi, '\n'), 'text/html').body.textContent ?? ''
    : value
}

export function ProgrammingEvidenceView({ question }: { question: ProgrammingEvidenceQuestion }) {
  return <div className="space-y-3 text-xs text-slate-700">
    <p>{question.answerOptions ? 'Bài làm trắc nghiệm' : `Bài nộp #${question.submissionNo}`} · {question.submittedAt ? new Date(question.submittedAt).toLocaleString('vi-VN') : 'Chưa có thời điểm nộp'} · {question.language}</p>
    <p className="break-all text-[11px] text-slate-500">{question.answerOptions ? 'Mã câu trong bài thi' : 'Mã bài nộp'}: {question.submissionId}</p>
    {question.questionContent !== undefined && <section>
      <h4 className="font-semibold">Đề bài và yêu cầu</h4>
      <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 leading-5">{plainText(question.questionContent)}</p>
      {question.solutionRequirements && <p className="mt-1 whitespace-pre-wrap">Bổ sung: {question.solutionRequirements}</p>}
      {question.loopRequirement && <p className="mt-1">{loopRequirementLabel(question.loopRequirement)}</p>}
    </section>}
    {question.sourceCode !== undefined && <section>
      <h4 className="font-semibold">Mã nguồn bài nộp (kèm số dòng)</h4>
      <pre className="mt-1 max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-5 text-slate-100">{question.sourceCode.split('\n').map((line, index) => `${String(index + 1).padStart(3)} │ ${line}`).join('\n')}</pre>
    </section>}
    {question.answerOptions && <section className="space-y-2">
      <h4 className="font-semibold">Đối chiếu đáp án đã dùng để chấm</h4>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-2"><strong>Đáp án đã cấu hình: </strong>{question.answerOptions.filter(option => option.isConfiguredCorrect).map(option => option.label).join(', ') || 'Chưa đặt đáp án'}</p>
        <p className="rounded-lg border border-blue-200 bg-blue-50 p-2"><strong>Sinh viên đã chọn: </strong>{question.answerOptions.filter(option => option.isSelected).map(option => option.label).join(', ') || 'Không chọn'}</p>
      </div>
      {question.answerOptions.map(option => <div key={option.id} className="rounded border border-slate-200 p-2">
        <p className="whitespace-pre-wrap"><strong>{option.label}.</strong> {plainText(option.content)}</p>
        <p className="mt-1 text-[11px] text-slate-500">{[option.isConfiguredCorrect ? 'Đáp án đã cấu hình' : '', option.isSelected ? 'Sinh viên chọn' : ''].filter(Boolean).join(' · ')}</p>
      </div>)}
    </section>}
    {question.testCases !== undefined && <section className="space-y-2">
      <h4 className="font-semibold">Kết quả testcase: {question.passedTestCases}/{question.totalTestCases} đạt</h4>
      <p className="text-slate-500">Dữ liệu từ lần chấm đã lưu. Giảng viên cần giải thích kết quả đúng trong mô tả điều chỉnh nếu testcase cấu hình sai.</p>
      {question.testCases.map((item, index) => <details key={item.id} className="rounded-lg border border-slate-200 p-2">
        <summary className="cursor-pointer font-medium">Test {index + 1}{item.isHidden ? ' (ẩn)' : ''} · {item.status}</summary>
        <div className="mt-2 space-y-2">
          {[['Input', item.input], ['Expected output đã cấu hình', item.expectedOutput], ['Output thực tế', item.actualOutput ?? '(không có)']].map(([label, text]) => <div key={label}><p className="font-semibold">{label}</p><pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2">{text}</pre></div>)}
          {item.errorMessage && <p className="whitespace-pre-wrap text-rose-700">{item.errorMessage}</p>}
        </div>
      </details>)}
    </section>}
    {question.aiReview && <section className="space-y-2 rounded-lg border border-blue-100 bg-blue-50/50 p-3">
      <h4 className="font-semibold">Nhận xét AI — tham khảo</h4>
      <p>{question.aiReview.summary}</p>
      {question.aiReview.detectedRequirements?.map((item, index) => <blockquote key={index} className="border-l-2 border-blue-200 pl-2">{item.sourceQuote}</blockquote>)}
      {question.aiReview.requirementAssessments?.map((item, index) => <div key={index}><p>{item.reasoning}</p>{item.evidence && <pre className="mt-1 overflow-auto whitespace-pre-wrap rounded bg-white p-2">{item.evidence}</pre>}</div>)}
      <p className="text-slate-500">{question.aiReview.caveat}</p>
    </section>}
    {question.feedback && <section className="space-y-2 rounded-lg bg-emerald-50 p-3">
      <h4 className="font-semibold">Giải thích đã lưu cho sinh viên</h4>
      <p className="whitespace-pre-wrap">{question.feedback.explanation}</p>
      {question.feedback.correctedOptionIds && <p>Đáp án giảng viên xác nhận: {question.answerOptions?.filter(option => question.feedback!.correctedOptionIds!.includes(option.id)).map(option => option.label).join(', ')}</p>}
    </section>}
  </div>
}
