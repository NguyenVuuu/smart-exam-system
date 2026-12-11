import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { Check, X } from 'lucide-react-native'
import { createPracticeSet, getLearningAgentError, getPracticeSet, listPracticeSets, submitPracticeSet,
  type PracticeSet, type PracticeSummary, type StudyMaterial, type StudentLearningInsights } from '../../api/student-learning.api'
import { ChoicePicker } from '../ui/ChoicePicker'
import PracticeCodeInput from './PracticeCodeInput'

const card = { padding: 16, borderRadius: 16, backgroundColor: '#fff' } as const

export default function StudentPracticeSection({ materials, topics, initialTopicId, onFocusInput }: {
  materials: StudyMaterial[]; topics: StudentLearningInsights['topics']; initialTopicId?: string
  onFocusInput: (input: React.ElementRef<typeof TextInput> | null) => void
}) {
  const instructionRef = useRef<React.ElementRef<typeof TextInput>>(null)
  const countRef = useRef<React.ElementRef<typeof TextInput>>(null)
  const initialTopic = topics.find((topic) => topic.topicId === initialTopicId)
  const initialSubjectId = initialTopic?.subjectId ?? ''
  const initialMaterials = materials.filter((item) => item.courseOffering.subject.id === initialSubjectId)
  const [selectedSubject, setSelectedSubject] = useState(initialSubjectId)
  const [selectedMaterial, setSelectedMaterial] = useState(initialMaterials.length === 1 ? initialMaterials[0].id : '')
  const [focusTopicId, setFocusTopicId] = useState(initialTopic?.needsPractice ? initialTopic.topicId : '')
  const [kind, setKind] = useState<'CHOICE' | 'PROGRAMMING'>('CHOICE')
  const [instruction, setInstruction] = useState(initialTopic
    ? `Tạo bài luyện về ${initialTopic.name}, ưu tiên khái niệm cốt lõi, ví dụ áp dụng và lỗi thường gặp.`
    : '')
  const [questionCount, setQuestionCount] = useState('0')
  const [sets, setSets] = useState<PracticeSummary[]>([])
  const [current, setCurrent] = useState<PracticeSet | null>(null)
  const [choices, setChoices] = useState<Record<string, number>>({})
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const subjects = Array.from(new Map(materials.map((item) => [item.courseOffering.subject.id, item.courseOffering.subject])).values())
  const subjectMaterials = materials.filter((item) => item.courseOffering.subject.id === selectedSubject)
  const weakTopics = topics.filter((topic) => topic.subjectId === selectedSubject && topic.needsPractice)
  const count = Number(questionCount)
  const validCount = /^\d+$/.test(questionCount) && count >= 1 && count <= 20
  const pageCount = Math.ceil((current?.items.length ?? 0) / 5)

  useEffect(() => { listPracticeSets().then(setSets).catch(() => {}) }, [])

  const create = async () => {
    if (!selectedMaterial || !validCount || busy) return
    setBusy(true); setCreating(true); setError('')
    try {
      setCurrent(await createPracticeSet(selectedMaterial, count, focusTopicId || undefined, instruction.trim() || undefined, kind)); setChoices({}); setCodes({}); setPage(0)
      listPracticeSets().then(setSets).catch(() => {})
    } catch (cause) { setError(getLearningAgentError(cause, 'Chưa thể tạo bài luyện. Vui lòng thử lại sau.')) }
    finally { setBusy(false); setCreating(false) }
  }

  const open = async (id: string) => {
    setBusy(true); setError('')
    try { setCurrent(await getPracticeSet(id)); setChoices({}); setCodes({}); setPage(0) }
    catch { setError('Không thể mở bài luyện.') }
    finally { setBusy(false) }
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

  return <View style={{ ...card, gap: 12 }}>
    <Text style={{ fontSize: 16, fontWeight: '700', color: '#0f172a' }}>Bài luyện từ tài liệu lớp học</Text>
    <Text style={{ color: '#64748b' }}>Bài luyện tách khỏi điểm thi. Câu hỏi do AI tạo nên hãy đối chiếu với tài liệu.</Text>
    <ChoicePicker label="Môn học" placeholder="Chọn môn học" options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))}
      selectedValues={selectedSubject ? [selectedSubject] : []}
      onToggle={(value) => { setSelectedSubject(value); setSelectedMaterial(''); setFocusTopicId('') }} />
    <ChoicePicker label="Tài liệu lớp học" placeholder={selectedSubject ? 'Chọn tài liệu' : 'Chọn môn học trước'}
      options={subjectMaterials.map((material) => ({ value: material.id, label: material.title || material.fileName,
        description: material.fileName }))} selectedValues={selectedMaterial ? [selectedMaterial] : []}
      onToggle={setSelectedMaterial} disabled={!selectedSubject} />
    {weakTopics.length > 0 && <View style={{ gap: 8 }}>
      <Text style={{ fontWeight: '600', color: '#334155' }}>Chủ đề ưu tiên</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => setFocusTopicId('')}
        style={{ padding: 10, borderRadius: 10, backgroundColor: focusTopicId ? '#f1f5f9' : '#dbeafe' }}>
        <Text>Ôn tập chung</Text>
      </TouchableOpacity>
      {weakTopics.map((topic) => <TouchableOpacity key={topic.topicId} accessibilityRole="button"
        onPress={() => setFocusTopicId(topic.topicId)} style={{ padding: 10, borderRadius: 10,
          backgroundColor: focusTopicId === topic.topicId ? '#dbeafe' : '#f1f5f9' }}>
        <Text>{topic.name} · {topic.percentage}% qua {topic.questionCount} câu</Text>
      </TouchableOpacity>)}
    </View>}
    <ChoicePicker label="Loại bài luyện" placeholder="Chọn loại bài luyện" options={[
      { value: 'CHOICE', label: 'Trắc nghiệm' },
      { value: 'PROGRAMMING', label: 'Viết mã (chấm bằng Judge)' },
    ]} selectedValues={[kind]} onToggle={(value) => setKind(value as 'CHOICE' | 'PROGRAMMING')} />
    <Text style={{ color: '#334155', fontWeight: '700' }}>Bạn muốn luyện nội dung nào? (tùy chọn)</Text>
    <TextInput ref={instructionRef} value={instruction} onChangeText={setInstruction} multiline maxLength={500}
      onFocus={() => onFocusInput(instructionRef.current)}
      textAlignVertical="top" placeholder={kind === 'PROGRAMMING' ? 'Ví dụ: Tạo bài Java về vòng lặp và mảng, có đầu vào, đầu ra và trường hợp biên.' : 'Ví dụ: Tạo câu hỏi về vòng lặp và mảng Java, có giải thích đáp án.'}
      placeholderTextColor="#94a3b8" style={{ minHeight: 88, borderWidth: 1, borderColor: '#cbd5e1',
        borderRadius: 10, padding: 12, color: '#0f172a' }} />
    <Text style={{ color: '#64748b', fontSize: 12, textAlign: 'right' }}>{instruction.length}/500 ký tự</Text>
    <Text style={{ color: '#334155', fontWeight: '700' }}>Số câu muốn tạo</Text>
    <TextInput ref={countRef} value={questionCount} onChangeText={setQuestionCount} keyboardType="number-pad" maxLength={2} selectTextOnFocus
      onFocus={() => onFocusInput(countRef.current)}
      accessibilityLabel="Số câu muốn tạo" style={{ width: 110, borderWidth: 1, borderColor: validCount || questionCount === '0' ? '#cbd5e1' : '#dc2626',
        borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#0f172a' }} />
    <Text style={{ color: validCount || questionCount === '0' ? '#64748b' : '#b91c1c', fontSize: 12 }}>Từ 1 đến 20 câu</Text>
    <TouchableOpacity accessibilityRole="button" disabled={!selectedMaterial || !validCount || busy} onPress={() => void create()}
      style={{ padding: 12, borderRadius: 10, backgroundColor: '#2563eb', opacity: !selectedMaterial || !validCount || busy ? 0.5 : 1 }}>
      <Text style={{ textAlign: 'center', color: '#fff', fontWeight: '700' }}>{creating ? 'Đang tạo và kiểm tra...' : `Tạo ${count} câu ôn tập`}</Text>
    </TouchableOpacity>
    {creating && <View accessibilityRole="progressbar" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10,
      padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#bfdbfe', backgroundColor: '#eff6ff' }}>
      <ActivityIndicator color="#2563eb" />
      <Text style={{ flex: 1, color: '#1e3a8a' }}>{kind === 'PROGRAMMING'
        ? 'AI đang sinh bài; hệ thống chạy lời giải với các test case trên Judge trước khi hiển thị.'
        : 'AI đang sinh câu hỏi và kiểm tra đáp án theo tài liệu trước khi hiển thị.'}</Text>
    </View>}
    {!!error && <Text accessibilityRole="alert" style={{ color: '#b91c1c', backgroundColor: '#fef2f2',
      borderColor: '#fecaca', borderWidth: 1, borderRadius: 12, padding: 12 }}>{error}</Text>}
    {current && !creating && <View style={{ gap: 12 }}>
      {!!current.completedAt && <Text style={{ color: '#1d4ed8', fontWeight: '700' }}>Kết quả: {current.score}/{current.items.length}</Text>}
      {current.items.slice(page * 5, (page + 1) * 5).map((item) => <View key={item.id} style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 }}>
        <Text style={{ fontWeight: '700', color: '#0f172a' }}>Câu {item.orderIndex}: {item.stem}</Text>
        {item.kind === 'CHOICE' ? item.options.map((option, index) => {
          const correct = item.result?.correctIndex === index
          const wrong = !!item.result && item.result.selectedIndex === index && !correct
          const selected = !item.result && choices[item.id] === index
          return <TouchableOpacity key={index} accessibilityRole="button"
            accessibilityLabel={`${option}${correct ? ', đáp án đúng' : wrong ? ', bạn chọn sai' : ''}`}
            disabled={!!current.completedAt || busy} onPress={() => setChoices((previous) => ({ ...previous, [item.id]: index }))}
            style={{ padding: 9, borderRadius: 8, borderWidth: 1,
              borderColor: correct ? '#86efac' : wrong ? '#fca5a5' : selected ? '#93c5fd' : '#e2e8f0',
              backgroundColor: correct ? '#dcfce7' : wrong ? '#fee2e2' : selected ? '#dbeafe' : '#f8fafc' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ flex: 1, color: correct ? '#166534' : wrong ? '#991b1b' : '#0f172a', fontWeight: correct || wrong ? '700' : '400' }}>
                {option}
              </Text>
              {correct ? <Check size={15} color="#166534" /> : wrong ? <X size={15} color="#991b1b" /> : null}
            </View>
          </TouchableOpacity>
        }) : <PracticeCodeInput key={`${current.id}:${item.id}`} setId={current.id} item={item}
          value={codes[item.id] ?? item.starterCode}
          onChange={(value) => setCodes((previous) => ({ ...previous, [item.id]: value }))}
          onFocusInput={onFocusInput} completed={!!current.completedAt} />}
        {item.result && <View style={{ marginTop: 8, padding: 10, backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' }}>
          {item.kind === 'PROGRAMMING' ? (
            <>
              <Text style={{ fontWeight: '700', color: '#1e293b', fontSize: 12, marginBottom: 2 }}>Giải thích thuật toán:</Text>
              <Text style={{ color: '#334155', fontSize: 12, lineHeight: 18 }}>{item.result.explanation}</Text>
            </>
          ) : (
            <>
              <Text style={{ color: '#334155', fontSize: 12, lineHeight: 18 }}>{item.result.explanation}</Text>
              <Text style={{ color: '#64748b', fontSize: 11, marginTop: 4 }}>
                Tham khảo: {item.result.materialTitle || 'Tài liệu lớp học'}
                {item.result.sourceLocation ? ` · ${item.result.sourceLocation}` : ''}
              </Text>
            </>
          )}
        </View>}
      </View>)}
      {pageCount > 1 && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <TouchableOpacity accessibilityRole="button" disabled={page === 0} onPress={() => setPage((value) => value - 1)}
          style={{ padding: 10, opacity: page === 0 ? 0.4 : 1 }}><Text>Trước</Text></TouchableOpacity>
        <Text style={{ color: '#475569' }}>Trang {page + 1}/{pageCount}</Text>
        <TouchableOpacity accessibilityRole="button" disabled={page >= pageCount - 1} onPress={() => setPage((value) => value + 1)}
          style={{ padding: 10, opacity: page >= pageCount - 1 ? 0.4 : 1 }}><Text>Tiếp</Text></TouchableOpacity>
      </View>}
      {!current.completedAt && <TouchableOpacity accessibilityRole="button" disabled={busy || current.items.some((item) => item.kind === 'PROGRAMMING' ? !(codes[item.id] ?? item.starterCode).trim() : choices[item.id] === undefined)}
        onPress={() => void submit()} style={{ padding: 12, borderRadius: 10, backgroundColor: '#059669' }}>
        <Text style={{ color: '#fff', fontWeight: '700', textAlign: 'center' }}>Nộp bài luyện</Text>
      </TouchableOpacity>}
    </View>}
    {sets.length > 0 && <ChoicePicker label="Lịch sử bài luyện" placeholder="Chọn bài luyện để xem lại"
      options={sets.map((set) => ({ value: set.id,
        label: `${set.subject.name} · ${set.kind === 'PROGRAMMING' ? 'Lập trình' : 'Trắc nghiệm'} · ${new Date(set.createdAt).toLocaleString('vi-VN')}`,
        description: set.completedAt ? `${set.score}/${set._count.items} câu đúng` : 'Chưa nộp' }))}
      selectedValues={current ? [current.id] : []} onToggle={(id) => void open(id)} disabled={busy} />}
  </View>
}
