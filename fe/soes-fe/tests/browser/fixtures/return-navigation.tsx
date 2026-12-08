import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '../../../src/index.css'
import DataTable from '../../../src/components/common/DataTable'
import { useTeacherExams } from '../../../src/pages/teacher/hooks/useTeacherExams'

const client = new QueryClient()

export function ExamList() {
  const { exams, loading, error, retry } = useTeacherExams()
  const [filtered, setFiltered] = useState(false)
  return <>
    <button onClick={() => setFiltered(true)}>Lọc còn một đề</button>
    {error && <p role="alert">{error}</p>}
    <button onClick={() => { void retry() }}>Thử lại</button>
    <DataTable data={filtered ? exams.slice(0, 1) : exams} keyExtractor={exam => exam.id} isLoading={loading}
      columns={[{ header: 'Tên đề', render: exam => <Link to="/tests/browser/fixtures/navigation-detail">{exam.title}</Link> }]} />
  </>
}

const root = document.getElementById('root')
if (!root) throw new Error('Fixture root missing')
createRoot(root).render(<QueryClientProvider client={client}><BrowserRouter><Routes>
  <Route path="/tests/browser/fixtures/return-navigation.html" element={<ExamList />} />
  <Route path="/tests/browser/fixtures/navigation-detail" element={<p>Chi tiết đề thi</p>} />
</Routes></BrowserRouter></QueryClientProvider>)
