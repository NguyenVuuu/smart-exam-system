import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import '../../../src/index.css'
import ExamNetworkInput from '../../../src/components/common/ExamNetworkInput'
import StudentLiveTable from '../../../src/pages/teacher/components/proctoring/StudentLiveTable'
import ViolationLogTable from '../../../src/pages/teacher/components/proctoring/ViolationLogTable'
import { useLiveProctorSocket } from '../../../src/pages/teacher/hooks/useLiveProctorSocket'
import type { ProctoringSessionRecord, ViolationRecord } from '../../../src/pages/teacher/types/teacher-exam.types'

export function NetworkField({ tone }: { tone: 'blue' | 'emerald' }) {
  const [value, setValue] = useState('')
  return <section aria-label={tone}><ExamNetworkInput value={value} onChange={setValue} tone={tone} /></section>
}
export function Fixture() {
  const [sessions, setSessions] = useState<ProctoringSessionRecord[]>([])
  const [violations, setViolations] = useState<ViolationRecord[]>([])
  const [, setViolationPagination] = useState({ page: 1, pageSize: 20, totalItems: 0, totalPages: 1 })
  const [, setScheduleTitle] = useState('')
  const live = useLiveProctorSocket({ scheduleId: 'schedule', violationPage: 1, debouncedViolationSearch: '',
    selectedViolationStudentId: 'ALL', selectedViolationType: 'ALL', setSessions, setViolations,
    setViolationPagination, setScheduleTitle })
  return <>
    <Toaster /><NetworkField tone="blue" /><NetworkField tone="emerald" />
    <StudentLiveTable sessions={sessions.slice(0, 1)} liveAttemptId={null} liveStreamType="WEBCAM"
      onStartLive={() => undefined} onStopLive={live.stopLive} onExtendTime={() => undefined} onForceSubmit={() => undefined} />
    <ViolationLogTable violations={violations} onViewEvidence={() => undefined} />
  </>
}
createRoot(document.getElementById('root')!).render(<Fixture />)
