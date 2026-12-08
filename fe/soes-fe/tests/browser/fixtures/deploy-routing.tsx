import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { apiClient } from '../../../src/api/axios'
import { tokenStorage } from '../../../src/utils/token'

export function DeploymentRouting() {
  const [result, setResult] = useState('')
  async function send(auth: boolean) {
    setResult('loading')
    tokenStorage.setAccessToken('demo-access')
    try {
      if (auth) await apiClient.post('/auth/login', { email: 'demo@example.test', password: 'fixture-only' })
      else await apiClient.get('/teacher/exams')
      setResult('ok')
    } catch { setResult('failed') }
  }
  const apiBase = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api'
  return <div data-testid="deployment-config" data-api-base={apiBase}
    data-auth-base={import.meta.env.VITE_AUTH_API_URL || apiBase}>
    <button onClick={() => { void send(true) }}>Login</button>
    <button onClick={() => { void send(false) }}>Exams</button>
    <p role="status">{result}</p>
  </div>
}

const root = document.getElementById('root')
if (!root) throw new Error('Fixture root is missing')
createRoot(root).render(<DeploymentRouting />)
