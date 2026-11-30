import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../../src/index.css'
import AIPdfGeneratorModal from '../../../src/pages/teacher/components/exam-detail/AIPdfGeneratorModal'

export function Fixture() {
  const [subject, setSubject] = useState('alpha')
  return <>
    <div className="fixed left-0 top-0 z-[9999] bg-white p-2">
      <button onClick={() => setSubject('beta')}>Đổi môn kiểm thử</button>
      <button onClick={() => setSubject('')}>Bỏ môn kiểm thử</button>
    </div>
    <AIPdfGeneratorModal subjectId={subject} examType="MULTIPLE_CHOICE" onClose={() => {}} onApprovedAdd={() => {}} />
  </>
}
const root = document.getElementById('root')
if (!root) throw new Error('Fixture root missing')
createRoot(root).render(<Fixture />)
