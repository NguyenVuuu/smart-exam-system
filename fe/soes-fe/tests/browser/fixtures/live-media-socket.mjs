const handlers = new Map()
const dispatch = (event, data) => { for (const handler of handlers.get(event) ?? []) void handler(data) }
const socket = {
  connected: true,
  on(event, handler) { const set = handlers.get(event) ?? new Set(); set.add(handler); handlers.set(event, set) },
  off(event, handler) { handlers.get(event)?.delete(handler) },
  timeout() { return socket },
  emit(event, ...args) {
    if (event.startsWith('live:request_')) {
      // ICE arrives before both the request acknowledgement and remote SDP.
      dispatch('live:student_candidate', { sessionId: 'test-live', candidate: { candidate: 'test-candidate' } })
      dispatch('live:offer', { id: 'test-live', offer: { type: 'offer', sdp: 'fixture' } })
      args.at(-1)(null, { ok: true, data: { id: 'test-live' } })
    } else if (event === 'live:teacher_answer' || event === 'live:keepalive') args.at(-1)(null, { ok: true })
  },
}
export function getSocket() { return socket }
export function updateSocketAuthToken() {}
export function disconnectSocket() {}
