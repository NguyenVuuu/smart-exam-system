import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useAttemptRealtime } from '../../../src/pages/student/hooks/take-exam/useAttemptRealtime'
import { useTakeExam } from '../../../src/pages/student/hooks/take-exam/useTakeExam'
import { takeExamQueryKeys } from '../../../src/pages/student/hooks/take-exam/useTakeExamApi'
import type { TakeExamSession } from '../../../src/pages/student/types/take-exam.types'
import { tokenStorage } from '../../../src/utils/token'

const client = new QueryClient()
const key = takeExamQueryKeys.attempt('schedule', 'attempt')
const session = { attemptId: 'attempt', deadlineAt: new Date(Date.now() + 300_000).toISOString(), questions: [] } as unknown as TakeExamSession
client.setQueryData(key, session)
tokenStorage.setAccessToken(`e30.${btoa(JSON.stringify({ sub: 'student', role: 'STUDENT', profileId: 'student' }))}.fixture`)
const answers = {}
export function Fixture() {
  const { data } = useQuery({ queryKey: key, queryFn: async () => session, staleTime: Infinity })
  useAttemptRealtime({ enabled: true, scheduleId: 'schedule', attemptId: 'attempt' })
  const exam = useTakeExam({ scheduleId: 'schedule', attemptId: 'attempt', session: data!, answers })
  return <output aria-label="seconds">{exam.secondsRemaining}</output>
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><Fixture /></QueryClientProvider>)
