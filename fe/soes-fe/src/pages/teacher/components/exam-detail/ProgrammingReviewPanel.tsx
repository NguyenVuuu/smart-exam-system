import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getApiErrorMessage } from '../../../../api/errors'
import { reviewProgrammingSubmission, getProgrammingReview, decideProgrammingReview, markProgrammingReviewViewed, type ProgrammingReview } from '../../api/teacher-learning.api'
import { useAccountQuery } from '../../../../hooks/useAccountQuery'

export default function ProgrammingReviewPanel({ attemptId, examQuestionId }: {
  attemptId: string
  examQuestionId: string
}) {
  const saved = useAccountQuery(['programming-requirement-review', attemptId, examQuestionId], () => getProgrammingReview(attemptId, examQuestionId))
  const [manualReview, setReview] = useState<ProgrammingReview | null>(null)
  const review = saved.data?.review ?? manualReview
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [openedReviewAt, setOpenedReviewAt] = useState<string | null>(null)
  const needsReview = ['FLAGGED', 'UNCERTAIN'].includes(saved.data?.status ?? '')
  const warningOpened = !needsReview || Boolean(saved.data?.viewedAt || saved.data?.decision) || Boolean(saved.data?.reviewedAt && openedReviewAt === saved.data.reviewedAt)
  const openWarning = async () => {
    if (!saved.data?.reviewedAt) return
    setOpenedReviewAt(saved.data.reviewedAt)
    setLoading(true); setError('')
    try { saved.setData(await markProgrammingReviewViewed(attemptId, examQuestionId, saved.data.reviewedAt)) }
    catch (cause) { setError(getApiErrorMessage(cause, 'Chưa lưu được trạng thái đã xem. Vui lòng mở lại cảnh báo trước khi chốt điểm.')) }
    finally { setLoading(false) }
  }
  const { reload } = saved
  const pending = ['PENDING', 'QUEUED_AUTO', 'PROCESSING'].includes(saved.data?.status ?? '')
  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => void reload(), 5000)
    return () => window.clearInterval(timer)
  }, [pending, reload])
  const decide = async (decision: 'CONFIRMED' | 'DISMISSED') => {
    setLoading(true); setError('')
    try { saved.setData(await decideProgrammingReview(attemptId, examQuestionId, decision, note.trim())) }
    catch (cause) { setError(getApiErrorMessage(cause, 'Không thể lưu kết quả xem xét.')) }
    finally { setLoading(false) }
  }

  const analyze = async () => {
    setLoading(true)
    setError('')
    try { setReview(await reviewProgrammingSubmission(attemptId, examQuestionId)); await reload() }
    catch (cause) { setError(getApiErrorMessage(cause, 'Chưa thể phân tích bài lập trình. Vui lòng thử lại sau.')) }
    finally { setLoading(false) }
  }

  return <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="font-semibold text-blue-900">Phân tích mã nguồn bằng AI</p>
        <p className="text-xs text-slate-600">AI tự đọc tiêu đề và mô tả, đối chiếu yêu cầu với mã đã nộp và kết quả Judge; điểm chấm không thay đổi.</p>
      </div>
      <button type="button" disabled={loading} onClick={() => void analyze()}
        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
        <Sparkles size={14} /> {loading ? 'Đang xử lý...' : review ? 'Tải lại nhận xét' : 'Phân tích bài làm'}
      </button>
    </div>
    {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    {saved.isError && <p role="alert" className="mt-3 text-red-700">Không thể tải phân tích đã lưu. <button type="button" className="underline" onClick={() => void reload()}>Thử lại</button></p>}
    {pending && <p role="status" className="mt-3 text-slate-600">AI đang chờ phân tích hoặc đang đọc đề và đối chiếu bài làm. Điểm testcase không thay đổi.</p>}
    {saved.data?.status === 'FAILED' && <p className="mt-3 text-amber-800">Chưa phân tích được. Đây không phải kết luận bài làm sai; giảng viên có thể nhấn Phân tích bài làm để thử lại.</p>}
    {needsReview && !saved.data?.viewedAt && !saved.data?.decision && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
      <p className="text-xs">Câu này có cảnh báo AI chưa được mở xem. Cần mở từng cảnh báo trước khi chốt điểm bài thi.</p>
      <button type="button" disabled={loading} onClick={() => void openWarning()} className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold hover:bg-amber-200 disabled:opacity-50">Xem cảnh báo yêu cầu</button>
    </div>}
    {needsReview && saved.data?.viewedAt && <p className="mt-3 text-xs text-slate-600">Đã mở xem cảnh báo yêu cầu. Giảng viên có thể chốt điểm sau khi đã xem các câu còn lại.</p>}
    {review && warningOpened && <div className="mt-4 space-y-4 text-slate-800">
      {(saved.data?.requirements.length ?? 0) > 0 && <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">Đối chiếu yêu cầu từ đề bài</h3>
        {saved.data?.requirements.map((requirement, index) => {
          const assessment = review.requirementAssessments?.find(item => item.requirementIndex === index)
          const detected = review.detectedRequirements?.[index - (saved.data!.requirements.length - (review.detectedRequirements?.length ?? 0))]
          const label = assessment?.status === 'COMPLIANT' ? 'Có căn cứ đáp ứng' : assessment?.status === 'NEEDS_REVIEW' ? 'Có dấu hiệu chưa đáp ứng — cần rà soát' : 'Chưa đủ căn cứ'
          return <div key={index} className="rounded-lg border border-blue-100 bg-white p-3">
            <p className="font-semibold">{requirement}</p>
            {detected && <blockquote className="mt-1 border-l-2 border-blue-200 pl-2 text-xs text-slate-600">Trích {detected.source === 'TITLE' ? 'tiêu đề' : 'mô tả'}: “{detected.sourceQuote}”</blockquote>}
            <p className={`mt-1 text-xs font-semibold ${assessment?.status === 'NEEDS_REVIEW' ? 'text-amber-800' : 'text-slate-600'}`}>{label}</p>
            <p className="mt-1">{assessment?.reasoning ?? 'Giảng viên cần kiểm tra thêm.'}</p>
            {assessment?.evidence && <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-slate-100 p-2 text-xs">{assessment.evidence}</pre>}
          </div>
        })}
        {['FLAGGED', 'UNCERTAIN'].includes(saved.data?.status ?? '') && <div className="space-y-2 rounded-lg border border-amber-200 p-3">
          {saved.data?.decision && <p className="font-semibold">Giảng viên đã {saved.data.decision === 'CONFIRMED' ? 'xác nhận cần xử lý yêu cầu' : 'bác bỏ cảnh báo'}: {saved.data.note}</p>}
          <label className="block text-xs font-semibold">Kết luận của giảng viên (tối thiểu 5 ký tự)
            <textarea value={note} onChange={event => setNote(event.target.value)} rows={2} maxLength={1000} className="mt-1 block w-full rounded border border-slate-200 bg-white p-2 font-normal" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={loading || note.trim().length < 5} onClick={() => void decide('CONFIRMED')} className="rounded bg-amber-100 px-3 py-2 text-xs font-semibold disabled:opacity-50">Xác nhận cần xử lý</button>
            <button type="button" disabled={loading || note.trim().length < 5} onClick={() => void decide('DISMISSED')} className="rounded bg-slate-200 px-3 py-2 text-xs font-semibold disabled:opacity-50">Bác bỏ cảnh báo</button>
          </div>
          <p className="text-xs text-slate-600">Thao tác này chỉ lưu kết luận xem xét, không thay đổi điểm bài thi.</p>
        </div>}
      </section>}
      {review.requirementExtractionUncertain && <p className="text-amber-800">Chưa xác định đầy đủ yêu cầu từ đề. Giảng viên cần đọc lại đề; chưa đủ căn cứ để kết luận bài không đáp ứng.</p>}
      {saved.data?.status === 'DONE' && <p className="text-slate-600">AI chưa nhận diện ràng buộc cách giải bắt buộc để cảnh báo. Giảng viên vẫn có thể đối chiếu nhận xét với đề bài.</p>}
      <section><h3 className="font-semibold text-slate-900">Kết quả kiểm thử</h3><p className="mt-1">{review.summary}</p></section>
      <section><h3 className="font-semibold text-slate-900">Cách làm trong mã sinh viên</h3>
        <p className="mt-1">{review.approach || 'Chưa đủ căn cứ để mô tả chắc chắn cách làm từ mã đã nộp.'}</p>
        {review.approach && review.approachEvidence && <code className="mt-2 block overflow-x-auto rounded-lg bg-white px-3 py-2 text-xs text-slate-700">{review.approachEvidence}</code>}
      </section>
      <section><h3 className="font-semibold text-slate-900">Độ phức tạp ước lượng</h3>
        {review.timeComplexity || review.spaceComplexity ? <>
          <p className="mt-1">Thời gian: <strong>{review.timeComplexity || 'Chưa xác định'}</strong> · Bộ nhớ: <strong>{review.spaceComplexity || 'Chưa xác định'}</strong></p>
          {review.complexityReasoning && <p className="mt-1 text-slate-600">{review.complexityReasoning}</p>}
          {review.timeComplexityEvidence && <p className="mt-1 text-xs text-slate-500">Căn cứ thời gian: <code>{review.timeComplexityEvidence}</code></p>}
          {review.spaceComplexityEvidence && <p className="mt-1 text-xs text-slate-500">Căn cứ bộ nhớ: <code>{review.spaceComplexityEvidence}</code></p>}
        </> : <p className="mt-1 text-slate-600">Chưa đủ căn cứ từ mã để ước lượng đáng tin cậy.</p>}
      </section>
      {review.suggestions.length > 0 && <section><h3 className="font-semibold text-slate-900">Điểm cần kiểm tra và cải thiện</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {review.suggestions.map((suggestion, index) => <li key={index}>{suggestion}</li>)}
        </ul>
      </section>}
      <p className="border-t border-blue-100 pt-2 text-xs text-slate-600">{review.caveat}</p>
    </div>}
  </div>
}
