import { createRoot } from 'react-dom/client'
import '../../../src/index.css'
import HtmlContent from '../../../src/components/common/HtmlContent'

const content = '<p>Original question content</p><img alt="Legacy image" src="https://fixture.supabase.co/storage/v1/object/public/question-images/teachers/fixture/old.png"><img alt="S3 image" src="http://localhost:3000/api/storage/assets/question-images/teachers/fixture/new.png">'
const root = document.getElementById('root')
if (!root) throw new Error('Fixture root missing')
createRoot(root).render(<HtmlContent content={content} />)
