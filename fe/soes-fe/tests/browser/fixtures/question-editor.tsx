import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../../src/index.css'
import QuestionEditorModal from '../../../src/pages/teacher/components/question-bank/QuestionEditorModal'
import type { Question } from '../../../src/pages/teacher/types/teacher-question-bank.types'

const subjects = [{ id: 'sql', name: 'Cơ sở dữ liệu SQL' }]
const initialQuestion: Question = {
  id: 'sum', subjectId: 'sql', subjectName: subjects[0].name,
  teacherId: 'teacher', teacherName: 'Giảng viên kiểm thử', bankScope: 'PERSONAL', reviewStatus: 'PRIVATE',
  type: 'PROGRAMMING', difficulty: 'MEDIUM', title: 'Viết chương trình Java tính tổng hai số nguyên',
  content: new URLSearchParams(location.search).has('plain')
    ? 'Viết chương trình Java tính tổng hai số nguyên'
    : '<p>Viết chương trình Java tính tổng hai số nguyên</p>',
  programmingLanguage: 'JAVA', timeLimitMs: 2000, memoryLimitMb: 256, maxCodeSizeKb: 256,
  testCases: [{ id: 'saved-test', input: '1 2', expectedOutput: '3', isHidden: false }],
  createdAt: '2026-12-02T00:00:00Z',
}

export function Fixture() {
  const [question, setQuestion] = useState(initialQuestion)
  const [open, setOpen] = useState(false)
  return <>
    <button onClick={() => setOpen(true)}>Chỉnh sửa câu lập trình</button>
    <output data-testid="saved-question">{JSON.stringify(question)}</output>
    <QuestionEditorModal isOpen={open} onClose={() => setOpen(false)}
      onSave={(update) => setQuestion((current) => ({ ...current, ...update }))}
      initialQuestion={question} examType="MIXED" subjects={subjects} />
  </>
}

createRoot(document.getElementById('root')!).render(<Fixture />)
