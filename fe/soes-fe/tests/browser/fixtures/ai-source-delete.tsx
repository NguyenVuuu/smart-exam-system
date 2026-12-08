import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import '../../../src/index.css'
import { AiRecentUploadedFiles } from '../../../src/pages/teacher/components/ai-generator/AiRecentUploadedFiles'

const file = { fileName: 'Nguồn AI.pdf', storagePath: 'teachers/teacher/subjects/subject/ai-source-files/source.pdf',
  fileSize: 1024, contentType: 'application/pdf', checksum: 'a'.repeat(64) }

export function Fixture() {
  const [files, setFiles] = useState([file])
  const [paths, setPaths] = useState([file.storagePath])
  return <><Toaster /><p>Đã chọn: {paths.length}</p>
    <AiRecentUploadedFiles subjectId="subject" files={files} loading={false} selectedPaths={paths}
      onToggle={(path, checked) => setPaths(checked ? [path] : [])}
      onRemoved={path => { setFiles(current => current.filter(item => item.storagePath !== path)); setPaths([]) }} />
  </>
}
const root = document.getElementById('root')
if (!root) throw new Error('Fixture root missing')
createRoot(root).render(<Fixture />)
