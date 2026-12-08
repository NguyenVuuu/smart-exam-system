import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import { useLiveProctorSocket } from '../../../src/pages/teacher/hooks/useLiveProctorSocket'
import LiveStreamPanel from '../../../src/pages/teacher/components/proctoring/LiveStreamPanel'
import type { ProctoringSessionRecord, ViolationRecord } from '../../../src/pages/teacher/types/teacher-exam.types'

export function Fixture() {
  const [sessions, setSessions] = useState<ProctoringSessionRecord[]>([])
  const [, setViolations] = useState<ViolationRecord[]>([])
  const [, setViolationPagination] = useState({ page: 1, pageSize: 20, totalItems: 0, totalPages: 1 })
  const [, setScheduleTitle] = useState('')
  const live = useLiveProctorSocket({ scheduleId: 'schedule', violationPage: 1, debouncedViolationSearch: '',
    selectedViolationStudentId: 'ALL', selectedViolationType: 'ALL',
    setSessions, setViolations, setViolationPagination, setScheduleTitle })
  const session = { attemptId: 'attempt', studentName: 'Test student', studentCode: 'TEST' } as ProctoringSessionRecord
  return <>
    <button onClick={() => void live.startLive(session, 'WEBCAM')}>Open camera</button>
    <button onClick={() => void live.startLive(session, 'SCREEN')}>Open screen</button>
    <LiveStreamPanel {...live} liveStudent={sessions[0] ?? session} onCapture={() => undefined} />
    <Toaster />
  </>
}
createRoot(document.getElementById('root')!).render(<Fixture />)
