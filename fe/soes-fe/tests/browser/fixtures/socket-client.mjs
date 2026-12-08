export function io(_url, options) {
  const handlers = new Map()
  const state = window.socketFixture = { handshakes: [], joins: 0, rejectJoin: true, fallbackEnabled: options.tryAllTransports === true, deadline: new Date(Date.now() + 300_000).toISOString() }
  const dispatch = (event, data) => { for (const handler of handlers.get(event) ?? []) handler(data) }
  const socket = {
    connected: false, active: false,
    on(event, handler) { const set = handlers.get(event) ?? new Set(); set.add(handler); handlers.set(event, set); return socket },
    off(event, handler) { handlers.get(event)?.delete(handler); return socket },
    timeout() { return socket },
    connect() {
      if (socket.connected) return socket
      options.auth(({ token }) => { state.handshakes.push(token); socket.connected = true; socket.active = true; dispatch('connect') })
      return socket
    },
    disconnect() { socket.connected = false; socket.active = false; dispatch('disconnect'); return socket },
    emit(event, _payload, callback) {
      if (event !== 'proctoring:join_attempt') return socket
      state.joins++
      callback(null, state.rejectJoin ? { ok: false } : { ok: true, deadlineAt: state.deadline })
      state.rejectJoin = false
      return socket
    },
  }
  window.addEventListener('fixture:socket-event', event => dispatch(event.detail.event, event.detail.data))
  window.addEventListener('fixture:reconnect', () => { socket.disconnect(); socket.connect() })
  return socket
}
