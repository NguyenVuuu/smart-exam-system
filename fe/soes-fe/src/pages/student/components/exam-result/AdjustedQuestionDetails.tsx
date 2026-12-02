import HtmlContent from '../../../../components/common/HtmlContent'
import type { StudentAdjustedQuestion } from '../../types/score-adjustment.types'

export function AdjustedQuestionDetails({ questions }: { questions: StudentAdjustedQuestion[] }) {
  return <div className="space-y-4">{questions.map(question => <section key={question.questionId} className="space-y-3 rounded-xl border border-blue-100 bg-white p-4 text-sm text-slate-700">
    <h4 className="font-semibold text-slate-950">{question.questionNumber ? `Câu ${question.questionNumber}: ` : ''}{question.title}</h4>
    {question.questionContent && <HtmlContent content={question.questionContent} className="rounded-lg bg-slate-50 p-3 text-sm" />}
    {question.solutionRequirements && <p className="whitespace-pre-wrap">Yêu cầu bổ sung: {question.solutionRequirements}</p>}
    {question.options && <div className="space-y-2">
      <p><strong>Bạn đã chọn: </strong>{question.options.filter(option => option.wasSelected).map(option => option.label).join(', ') || 'Không chọn'}</p>
      <p><strong>Đáp án hệ thống đã dùng: </strong>{question.options.filter(option => option.wasConfiguredCorrect).map(option => option.label).join(', ') || 'Không có đáp án được ghi nhận'}</p>
      <p><strong>Đáp án đúng do giảng viên xác nhận: </strong>{question.options.some(option => option.confirmedCorrect !== null)
        ? question.options.filter(option => option.confirmedCorrect).map(option => option.label).join(', ')
        : 'Chưa được ghi nhận riêng trong lần điều chỉnh này'}</p>
      {question.options.map(option => <div key={option.label} className={`rounded-lg border p-2 ${option.confirmedCorrect ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200'}`}>
        <div className="flex gap-2"><strong>{option.label}.</strong><HtmlContent content={option.content} className="min-w-0 text-sm" /></div>
        <p className="mt-1 text-xs text-slate-500">{[option.wasSelected ? 'Bạn đã chọn' : '', option.wasConfiguredCorrect ? 'Hệ thống đã dùng để chấm' : '', option.confirmedCorrect ? 'Giảng viên xác nhận đúng' : ''].filter(Boolean).join(' · ')}</p>
      </div>)}
    </div>}
    {question.sourceCode !== undefined && <div><p className="font-semibold">Mã nguồn bạn đã nộp</p>
      <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-xs leading-5 text-slate-100">{question.sourceCode.split('\n').map((line, index) => `${index + 1} │ ${line}`).join('\n')}</pre>
    </div>}
    {question.testCases?.map((test, index) => <details key={index} className="rounded-lg border border-slate-200 p-3">
      <summary className="cursor-pointer font-medium">Test công khai {index + 1}</summary>
      {[['Đầu vào', test.input], ['Kết quả mong đợi đã cấu hình', test.expectedOutput], ['Kết quả bài làm', test.actualOutput ?? '(không có)']].map(([label, content]) => <div key={label} className="mt-2"><p className="text-xs font-semibold">{label}</p><pre className="mt-1 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs">{content}</pre></div>)}
    </details>)}
    {question.hiddenTestCaseCount > 0 && <p className="text-xs text-slate-500">Testcase ẩn được giữ kín. Giảng viên giải thích căn cứ điều chỉnh trong nhận xét dưới đây.</p>}
    <div className="rounded-lg bg-blue-50 p-3"><p className="font-semibold">Nhận xét của giảng viên</p><p className="mt-1 whitespace-pre-wrap">{question.explanation}</p></div>
  </section>)}</div>
}
