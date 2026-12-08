import { apiClient } from '../api/axios'

export async function getRtcConfiguration(): Promise<RTCConfiguration> {
  const { data } = await apiClient.get<{ data: { iceServers: RTCIceServer[] } }>('/webrtc/configuration', { timeout: 8_000 })
  const configuration = { iceServers: data.data.iceServers }
  // The authenticated backend supplies short-lived TURN credentials. Local ICE overrides
  // remain supported, but are never a place for the server's shared authentication secret.
  if (configuration.iceServers.some(server => [server.urls].flat().some(url => /^turns?:/.test(url)))) return configuration
  const value = import.meta.env.VITE_RTC_ICE_SERVERS
  if (!value) return configuration
  try {
    const servers: unknown = JSON.parse(value)
    if (Array.isArray(servers) && servers.length > 0 && servers.every((server) =>
      server && typeof server === 'object' &&
      ('urls' in server) &&
      (typeof server.urls === 'string' || Array.isArray(server.urls))
    )) return { iceServers: servers as RTCIceServer[] }
  } catch { /* Invalid configuration falls back to STUN. */ }
  return configuration
}
