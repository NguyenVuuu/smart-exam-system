import { useEffect, useState } from 'react'
import { BookOpen, ClipboardList, LoaderCircle, Sparkles } from 'lucide-react'
import AppSelect from '../../../components/common/AppSelect'
import AgentAnswerMarkdown from '../../../components/common/AgentAnswerMarkdown'
import { getApiErrorMessage } from '../../../api/errors'
import { createPracticeSet, getPracticeSet, listPracticeSets, submitPracticeSet,
  type PracticeSet, type PracticeSummary, type StudyMaterial, type TopicInsight } from '../api/student-learning.api'
import StudentMaterialPicker from './StudentMaterialPicker'
import PracticeProgrammingQuestion from './PracticeProgrammingQuestion'

function buildAdaptiveTopicInstruction(topic: TopicInsight | undefined, kind: 'CHOICE' | 'PROGRAMMING') {
  if (!topic) return ''
  const weakFoundation = topic.percentage < 50
  if (kind === 'PROGRAMMING') {
    return weakFoundation
      ? `Tạo bài lập trình củng cố nền tảng về ${topic.name}, chú trọng cấu trúc cơ bản, đầu vào/đầu ra rõ ràng và tránh lỗi cài đặt hay gặp.`
      : `Tạo bài lập trình vận dụng về ${topic.name}, tập trung xử lý trường hợp biên, phân tích luồng xử lý và tránh bẫy logic.`
  }
  return weakFoundation
    ? `Tạo câu hỏi trắc nghiệm củng cố kiến thức nền về ${topic.name}, tập trung định nghĩa cốt lõi, cơ chế hoạt động và các nhầm lẫn cơ bản.`
    : `Tạo câu hỏi trắc nghiệm vận dụng về ${topic.name}, ưu tiên phân biệt trường hợp, đọc hiểu luồng thực thi và tránh lỗi sai thường gặp.`
}

export default function StudentPracticePanel({ materials, topics, initialTopicId }: {
  materials: StudyMaterial[]; topics: TopicInsight[]; initialTopicId?: string
}) {
  const initialTopic = topics.find((topic) => topic.topicId === initialTopicId)
  const initialSubjectId = initialTopic?.subjectId ?? ''
  const initialMaterials = materials.filter((item) => item.courseOffering.subject.id === initialSubjectId)
  const [subjectId, setSubjectId] = useState(initialSubjectId)
  const [materialId, setMaterialId] = useState(initialMaterials.length === 1 ? initialMaterials[0].id : '')
  const [focusTopicId, setFocusTopicId] = useState(initialTopic?.needsPractice ? initialTopic.topicId : '')
  const [kind, setKind] = useState<'CHOICE' | 'PROGRAMMING'>('CHOICE')
  const [instruction, setInstruction] = useState(() => buildAdaptiveTopicInstruction(initialTopic, 'CHOICE'))
  const [instructionCustomized, setInstructionCustomized] = useState(false)
  const [questionCount, setQuestionCount] = useState(initialTopic ? '5' : '0')
  const [sets, setSets] = useState<PracticeSummary[]>([])
  const [current, setCurrent] = useState<PracticeSet | null>(null)
  const [choices, setChoices] = useState<Record<string, number>>({})
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const weakTopics = topics.filter((topic) => topic.subjectId === subjectId && topic.needsPractice)
  const count = Number(questionCount)
  const validCount = /^\d+$/.test(questionCount) && count >= 1 && count <= 20
  const pageCount = Math.ceil((current?.items.length ?? 0) / 5)

  useEffect(() => { listPracticeSets().then(setSets).catch(() => {}) }, [])

  const open = async (id: string) => {
    setBusy(true); setError('')
    try { setCurrent(await getPracticeSet(id)); setChoices({}); setCodes({}); setPage(0) }
    catch { setError('Không thể mở bài luyện.') }
    finally { setBusy(false) }
  }

  const create = async () => {
    if (!materialId || !validCount) return
    setBusy(true); setCreating(true); setError('')
    try {
      const next = await createPracticeSet(materialId, count, focusTopicId || undefined, instruction.trim() || undefined, kind)
      setCurrent(next); setChoices({}); setCodes({}); setPage(0)
      listPracticeSets().then(setSets).catch(() => {})
    } catch (cause) { setError(getApiErrorMessage(cause, 'Chưa thể tạo bài luyện. Vui lòng thử lại sau.')) }
    finally { setBusy(false); setCreating(false) }
  }

  const submit = async () => {
    if (!current || current.items.some((item) => item.kind === 'PROGRAMMING'
      ? !(codes[item.id] ?? item.starterCode).trim() : choices[item.id] === undefined)) return
    setBusy(true); setError('')
    try {
      setCurrent(await submitPracticeSet(current.id,
        current.items.map((item) => item.kind === 'PROGRAMMING'
          ? { itemId: item.id, sourceCode: codes[item.id] ?? item.starterCode }
          : { itemId: item.id, selectedIndex: choices[item.id] })))
      listPracticeSets().then(setSets).catch(() => {})
    } catch { setError('Không thể nộp bài luyện. Hãy thử lại.') }
    finally { setBusy(false) }
  }

  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
      <span className="rounded-xl bg-blue-50 p-2.5 text-blue-600"><BookOpen size={20} /></span>
      <div>
        <h2 className="font-bold text-slate-950">Bài luyện từ tài liệu lớp học</h2>
        <p className="mt-1 text-sm text-slate-500">Chọn tài liệu, mô tả nội dung muốn luyện và số câu phù hợp.</p>
      </div>
    </div>
    <div className="space-y-5 p-5">
      <StudentMaterialPicker materials={materials} subjectId={subjectId} materialId={materialId}
        onSubjectChange={(value) => { setSubjectId(value); setMaterialId(''); setFocusTopicId('') }}
        onMaterialChange={setMaterialId} />
      {materials.length === 0 && <p className="text-sm text-slate-500">Chưa có tài liệu phù hợp để tạo bài luyện. Hãy kiểm tra tài liệu trong lớp học phần.</p>}
      {materialId && weakTopics.length > 0 && <div className="space-y-2">
        <span className="block text-sm font-semibold text-slate-700">Chủ đề cần ưu tiên <span className="font-normal text-slate-400">(tùy chọn)</span></span>
        <AppSelect value={focusTopicId} options={[
          { value: '', label: 'Ôn tập chung' },
          ...weakTopics.map((topic) => ({ value: topic.topicId,
            label: `${topic.name} · ${topic.percentage}% qua ${topic.questionCount} lượt trả lời` })),
        ]} onChange={(value) => {
          setFocusTopicId(value)
          if (!instructionCustomized) {
            const selectedTopic = weakTopics.find((t) => t.topicId === value)
            setInstruction(buildAdaptiveTopicInstruction(selectedTopic, kind))
          }
          if (value && questionCount === '0') setQuestionCount('5')
        }} ariaLabel="Chủ đề yếu cần ưu tiên"
          buttonClassName="h-11 border-slate-200" />
      </div>}
      <div className="space-y-2">
        <span className="block text-sm font-semibold text-slate-700">3. Loại bài luyện</span>
        <AppSelect value={kind} options={[
          { value: 'CHOICE', label: 'Trắc nghiệm' },
          { value: 'PROGRAMMING', label: 'Viết mã (chấm bằng Judge)' },
        ]} onChange={(value) => {
          const nextKind = value as 'CHOICE' | 'PROGRAMMING'
          setKind(nextKind)
          if (!instructionCustomized) {
            const activeTopic = topics.find((t) => t.topicId === focusTopicId)
            setInstruction(buildAdaptiveTopicInstruction(activeTopic, nextKind))
          }
        }}
          ariaLabel="Loại bài luyện" buttonClassName="h-11 border-slate-200" />
      </div>
      <div className="space-y-2">
        <label htmlFor="practice-instruction" className="block text-sm font-semibold text-slate-700">4. Bạn muốn luyện nội dung nào? <span className="font-normal text-slate-400">(tùy chọn)</span></label>
        <textarea id="practice-instruction" value={instruction} onChange={(event) => {
          setInstruction(event.target.value)
          setInstructionCustomized(event.target.value.trim().length > 0)
        }}
          maxLength={500} rows={3} placeholder={kind === 'PROGRAMMING' ? 'Ví dụ: Tạo bài Java về vòng lặp và mảng, có đầu vào, đầu ra và trường hợp biên.' : 'Ví dụ: Tạo câu hỏi về vòng lặp và mảng Java, có giải thích đáp án.'}
          className="w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        <p className="text-right text-xs text-slate-400">{instruction.length}/500 ký tự</p>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl bg-slate-50 px-4 py-4">
        <div className="space-y-2">
          <label htmlFor="practice-count" className="block text-sm font-semibold text-slate-700">Số câu muốn tạo</label>
          <input id="practice-count" type="number" min={1} max={20} step={1} inputMode="numeric"
            value={questionCount} onFocus={(event) => event.target.select()}
            onChange={(event) => setQuestionCount(event.target.value)}
            aria-invalid={!validCount} aria-describedby="practice-count-hint"
            className="h-11 w-32 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          <p id="practice-count-hint" className="text-xs text-slate-500">Từ 1 đến 20 câu</p>
        </div>
        <button type="button" disabled={!materialId || !validCount || busy} onClick={() => void create()}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
          {creating ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {creating ? 'Đang tạo và kiểm tra...' : `Tạo ${count} câu ôn tập`}
        </button>
      </div>
      {creating && <div role="status" className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        <LoaderCircle size={18} className="mt-0.5 shrink-0 animate-spin" />
        <p>{kind === 'PROGRAMMING'
          ? 'AI đang sinh bài tập lập trình và thiết kế bộ test case theo tài liệu...'
          : 'AI đang sinh câu hỏi và kiểm tra đáp án theo tài liệu trước khi hiển thị.'}</p>
      </div>}
      <p className="text-xs text-slate-500">Bài luyện không tính vào điểm hoặc lượt thi chính thức. Đối chiếu đáp án với tài liệu sau khi nộp.</p>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    {sets.length > 0 && <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><ClipboardList size={17} /> Lịch sử bài luyện</h3>
      <AppSelect value={current?.id ?? ''} options={sets.map((set) => ({
        value: set.id,
        label: `${set.subject.name} · ${set.kind === 'PROGRAMMING' ? 'Lập trình' : 'Trắc nghiệm'} · ${new Date(set.createdAt).toLocaleString('vi-VN')} · ${set.completedAt ? `${set.score}/${set._count.items} câu đúng` : 'Chưa nộp'}`,
      }))} onChange={(id) => void open(id)} disabled={busy} placeholder="Chọn bài luyện để xem lại"
        ariaLabel="Chọn bài luyện trong lịch sử" className="w-full sm:max-w-xl"
        buttonClassName="h-11 border-slate-200 bg-white" />
      <p className="text-xs text-slate-500">Chọn bài chưa nộp để làm tiếp hoặc bài đã nộp để xem đáp án và giải thích.</p>
    </div>}
    {current && !creating && <div className="space-y-4">
      {current.completedAt && <p className="font-semibold text-blue-700">Kết quả: {current.score}/{current.items.length} câu đúng</p>}
      {current.items.slice(page * 5, (page + 1) * 5).map((item) => <fieldset key={item.id} className="space-y-2 rounded-xl border border-slate-200 p-4">
        {item.kind === 'CHOICE' ? (
          <legend className="whitespace-pre-wrap px-1 font-medium text-slate-900">Câu {item.orderIndex}: {item.stem}</legend>
        ) : (
          <>
            <legend className="px-1 font-semibold text-slate-900">Câu {item.orderIndex} · Lập trình ({item.language})</legend>
            <div className="!mt-0 rounded-lg bg-slate-50/70 px-3 pb-3 pt-1.5 text-sm text-slate-800 [&>*:first-child]:mt-0 [&_h2:first-child]:mt-0 [&_h3:first-child]:mt-0">
              <AgentAnswerMarkdown text={item.stem} />
            </div>
          </>
        )}
        {item.kind === 'CHOICE' ? item.options.map((option, index) => <label key={index} className="flex items-start gap-2 text-sm text-slate-700">
          <input type="radio" name={item.id} checked={(item.result?.selectedIndex ?? choices[item.id]) === index}
            disabled={!!current.completedAt || busy} onChange={() => setChoices((previous) => ({ ...previous, [item.id]: index }))} />
          {option}{item.result?.correctIndex === index && <span className="font-semibold text-emerald-700">(Đáp án)</span>}
        </label>) : <PracticeProgrammingQuestion key={`${current.id}:${item.id}`} setId={current.id} item={item}
          value={item.result?.sourceCode ?? codes[item.id] ?? item.starterCode}
          onChange={(value) => setCodes((previous) => ({ ...previous, [item.id]: value }))}
          completed={!!current.completedAt} />}
        {item.kind === 'CHOICE' && item.result && <div className="rounded-lg border border-slate-200/80 bg-slate-50 p-2.5 text-sm text-slate-700">
          <p className="mb-1 font-semibold text-slate-800">Giải thích đáp án</p>
          <AgentAnswerMarkdown text={item.result.explanation} />
          <p className="mt-1.5 text-xs text-slate-500">
            Tham khảo: {item.result.materialTitle || 'Tài liệu lớp học'}
            {item.result.sourceLocation ? ` · ${item.result.sourceLocation}` : ''}
          </p>
        </div>}
      </fieldset>)}
      {pageCount > 1 && <nav aria-label="Trang bài luyện" className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <button type="button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium disabled:opacity-40">Trước</button>
        <span className="text-sm text-slate-600">Trang {page + 1}/{pageCount} · Đã trả lời {current.items.filter((item) => item.kind === 'PROGRAMMING' ? !!(codes[item.id] ?? item.starterCode).trim() : choices[item.id] !== undefined).length}/{current.items.length}</span>
        <button type="button" disabled={page >= pageCount - 1} onClick={() => setPage((value) => value + 1)}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium disabled:opacity-40">Tiếp</button>
      </nav>}
      {!current.completedAt && <button type="button" disabled={busy || current.items.some((item) => item.kind === 'PROGRAMMING' ? !(codes[item.id] ?? item.starterCode).trim() : choices[item.id] === undefined)}
        onClick={() => void submit()} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Nộp bài luyện</button>}
    </div>}
    </div>
  </section>
}
