import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { tokenStorage } from '../../../src/utils/token'
import { getSocket, updateSocketAuthToken } from '../../../src/api/socket'
import { useAuthStore } from '../../../src/store/authStore'

export function Fixture() {
  const [result, setResult] = useState('')
  const run = () => {
    const token = (sub: string, role: string, signature: string) => `e30.${btoa(JSON.stringify({ sub, role, profileId: sub }))}.${signature}`
    tokenStorage.setAccessToken(token('first', 'TEACHER', 'one'))
    const socket = getSocket()
    const refreshed = token('first', 'TEACHER', 'two')
    tokenStorage.setAccessToken(refreshed)
    updateSocketAuthToken(refreshed)
    const state = (window as unknown as { socketFixture: { handshakes: string[]; fallbackEnabled: boolean } }).socketFixture
    const afterRefresh = state.handshakes.length
    const second = token('second', 'STUDENT', 'three')
    tokenStorage.setAccessToken(second)
    getSocket()
    const switchedCorrectly = state.handshakes.length === 2 && state.handshakes[1] === second
    socket.disconnect()
    updateSocketAuthToken(second)
    const recoveredDisconnectedSocket = socket.connected && state.handshakes.length === 3
    useAuthStore.getState().logout()
    setResult(JSON.stringify({ afterRefresh, switchedCorrectly, recoveredDisconnectedSocket,
      disconnectedOnLogout: !socket.connected, fallbackEnabled: state.fallbackEnabled }))
  }
  return <><button onClick={run}>Test lifecycle</button><output aria-label="result">{result}</output></>
}
createRoot(document.getElementById('root')!).render(<Fixture />)
