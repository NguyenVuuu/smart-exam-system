import { io, type Socket } from 'socket.io-client'
import { tokenStorage } from '../utils/token'
import { jwtDecode } from 'jwt-decode'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api'
const SOCKET_URL = API_URL.replace(/\/api\/?$/, '')

let socket: Socket | null = null
let connectionIdentity: string | null = null

function tokenIdentity(token: string | null): string | null {
  if (!token) return null
  try {
    const payload = jwtDecode<{ sub: string; role: string; profileId: string }>(token)
    if (payload.sub && payload.role && payload.profileId) return JSON.stringify([payload.sub, payload.role, payload.profileId])
  } catch { /* Invalid tokens are still rejected by the server. */ }
  return token
}

function reconnectForIdentity(token: string | null) {
  if (!socket || !token) return
  const identity = tokenIdentity(token)
  if (identity !== connectionIdentity) {
    connectionIdentity = identity
    socket.disconnect()
  }
  if (!socket.connected) socket.connect()
}

export function getSocket() {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false,
      withCredentials: true,
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      // Read the current token for every handshake, including automatic reconnects.
      auth: (callback) => {
        const token = tokenStorage.getAccessToken()
        connectionIdentity = tokenIdentity(token)
        callback({ token })
      },
    })
  }

  reconnectForIdentity(tokenStorage.getAccessToken())
  return socket
}

export function updateSocketAuthToken(token: string) {
  reconnectForIdentity(token)
}

export function disconnectSocket() {
  const previous = socket
  socket = null
  connectionIdentity = null
  previous?.disconnect()
}
