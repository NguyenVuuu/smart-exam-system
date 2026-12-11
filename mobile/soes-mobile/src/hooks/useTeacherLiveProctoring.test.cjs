/* global __dirname */
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

const student = {
  attemptId: 'attempt-1', studentId: 'student-1', studentName: 'Nguyễn An', studentCode: 'SV001',
  isOnline: true, attemptStatus: 'IN_PROGRESS', webcamStatus: 'ACTIVE', screenShareStatus: 'ACTIVE', lastHeartbeatAt: null,
}
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const availability = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../utils/liveProctoring.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: availability })

// Run the actual hook with deterministic transport/native adapters. No device,
// server, or wall-clock delay is needed to exercise signaling races and cleanup.
function setup({ initialStudents = [student], initialAppState = 'active' } = {}) {
  let cursor = 0
  const slots = []
  const effects = []
  const same = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]))
  const react = {
    useState(initial) {
      const index = cursor++
      slots[index] ??= { value: initial }
      return [slots[index].value, value => { slots[index].value = typeof value === 'function' ? value(slots[index].value) : value }]
    },
    useRef(initial) {
      const index = cursor++
      slots[index] ??= { current: initial }
      return slots[index]
    },
    useCallback(callback, deps) {
      const index = cursor++
      if (!same(slots[index]?.deps, deps)) slots[index] = { value: callback, deps }
      return slots[index].value
    },
    useEffect(callback, deps) {
      const index = cursor++
      if (!same(slots[index]?.deps, deps)) {
        slots[index]?.cleanup?.()
        slots[index] = { deps }
        effects.push(() => { slots[index].cleanup = callback() })
      }
    },
  }
  const outgoing = []
  let sequence = 0
  let onRequest
  let onJoin
  let items = initialStudents
  let listHandler = async () => items
  const listCalls = []
  class FakeSocket extends EventEmitter {
    connected = true
    timeout() { return this }
    emit(event, payload, ack) {
      outgoing.push({ event, payload })
      if (event === 'proctoring:join_schedule') {
        if (onJoin) onJoin(ack)
        else ack(null, { ok: true, data: { items } })
      }
      else if (event.startsWith('live:request_')) {
        const id = `session-${++sequence}`
        if (onRequest) onRequest({ id, ack, event })
        else ack(null, { ok: true, data: { id } })
      } else if (ack) ack(null, { ok: true })
      return true
    }
    server(event, payload) { super.emit(event, payload) }
  }
  const socket = new FakeSocket()
  const peers = []
  class Peer extends EventEmitter {
    connectionState = 'new'
    remoteDescription = null
    addedCandidates = []
    frames = 0
    constructor() { super(); peers.push(this) }
    addEventListener(event, callback) { this.on(event, callback) }
    async setRemoteDescription(offer) { this.remoteDescription = offer }
    async addIceCandidate(candidate) { this.addedCandidates.push(candidate) }
    async createAnswer() { return { type: 'answer', sdp: 'answer-sdp' } }
    async setLocalDescription(answer) { this.localDescription = answer }
    async getStats() { return new Map([['video', { type: 'inbound-rtp', kind: 'video', framesDecoded: this.frames }]]) }
    close() { this.connectionState = 'closed'; this.closed = true; this.emit('connectionstatechange') }
  }
  const ended = []
  const timers = new Map()
  let timerId = 0
  const appState = new EventEmitter()
  const nativeAppState = { currentState: initialAppState, addEventListener(event, callback) { appState.on(event, callback); return { remove: () => appState.off(event, callback) } } }
  const emitAppState = appState.emit.bind(appState)
  appState.emit = (event, ...args) => {
    if (event === 'change') nativeAppState.currentState = args[0]
    return emitAppState(event, ...args)
  }
  const modules = {
    react,
    'react-native': { AppState: nativeAppState },
    'expo-router': { useFocusEffect: callback => react.useEffect(callback, [callback]) },
    '../api/client': { apiClient: { get: async () => ({ data: { data: { iceServers: [{ urls: 'turn:relay.test', username: 'temporary-user', credential: 'temporary-password' }] } } }) } },
    '../api/teacher-proctoring.api': { listProctoringStudents: (...args) => { listCalls.push(args); return listHandler(...args) }, endProctoringLive: async id => { ended.push(id) } },
    '../api/teacher-proctoring.socket': { getTeacherSocket: async () => socket },
    '../components/teacher/proctoring/rtc': { getWebRtc: () => ({ RTCPeerConnection: Peer, RTCIceCandidate: class { constructor(value) { Object.assign(this, value) } }, RTCSessionDescription: class { constructor(value) { Object.assign(this, value) } } }) },
    '../utils/liveProctoring': availability,
  }
  const source = fs.readFileSync(path.join(__dirname, 'useTeacherLiveProctoring.ts'), 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  vm.runInNewContext(compiled, {
    exports, require: name => { assert.ok(modules[name], `Unexpected import: ${name}`); return modules[name] },
    setTimeout: (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay }); return id },
    clearTimeout: id => timers.delete(id),
    setInterval: (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay, interval: true }); return id },
    clearInterval: id => timers.delete(id),
  })
  const render = () => {
    cursor = 0
    const result = exports.useTeacherLiveProctoring('schedule-1')
    effects.splice(0).forEach(effect => effect())
    return result
  }
  render()
  return {
    render, socket, outgoing, peers, ended, timers, appState,
    onRequest: callback => { onRequest = callback },
    onJoin: callback => { onJoin = callback },
    items: value => { items = value },
    listHandler: callback => { listHandler = callback },
    listCalls,
    tick: async delay => {
      for (const [id, timer] of [...timers]) if (timer.delay === delay) {
        if (!timer.interval) timers.delete(id)
        timer.callback()
      }
      await flush()
    },
    cleanup: () => { slots.forEach(slot => slot?.cleanup?.()) },
  }
}

test('early screen offer and ICE are answered after request acknowledgement; only decoded video is live', async t => {
  const h = setup()
  t.after(h.cleanup)
  await flush()
  h.onRequest(({ id, ack, event }) => {
    assert.equal(event, 'live:request_screen')
    h.socket.server('live:offer', { id, offer: { type: 'offer', sdp: 'screen-sdp' } })
    h.socket.server('live:student_candidate', { sessionId: id, candidate: { candidate: 'early-ice', sdpMid: '0' } })
    ack(null, { ok: true, data: { id } })
  })
  await h.render().start(student, 'SCREEN')
  assert.equal(h.peers[0].remoteDescription.sdp, 'screen-sdp')
  assert.equal(h.peers[0].addedCandidates[0].candidate, 'early-ice')
  assert.equal(h.outgoing.find(item => item.event === 'live:teacher_answer').payload.sessionId, 'session-1')
  h.peers[0].connectionState = 'connected'
  h.peers[0].emit('connectionstatechange')
  await h.tick(1_000)
  assert.equal(h.render().status, 'CONNECTING')
  h.peers[0].frames = 1
  await h.tick(1_000)
  assert.equal(h.render().status, 'CONNECTED')
  assert.ok(![...h.timers.values()].some(timer => timer.delay === 20_000))
})

test('switching streams closes the peer and ends the late session without replacing the new one', async t => {
  const h = setup()
  t.after(h.cleanup)
  await flush()
  const other = { ...student, attemptId: 'attempt-2' }
  h.items([student, other])
  await h.render().reload()
  let lateAck
  h.onRequest(({ ack }) => { lateAck = ack })
  const first = h.render().start(student, 'WEBCAM')
  await flush()
  h.onRequest(({ id, ack }) => ack(null, { ok: true, data: { id } }))
  await h.render().start(other, 'SCREEN')
  lateAck(null, { ok: true, data: { id: 'session-1' } })
  await first
  assert.ok(h.peers[0].closed)
  assert.ok(h.ended.includes('session-1'))
  assert.equal(h.render().selection.student.attemptId, 'attempt-2')
  h.render().stop()
  assert.ok(h.ended.includes('session-2'))
  assert.ok([...h.timers.values()].every(timer => timer.delay === 10_000))
})

test('connected peer without decoded frames times out and releases the session', async t => {
  const h = setup()
  t.after(h.cleanup)
  await flush()
  await h.render().start(student, 'WEBCAM')
  h.peers[0].connectionState = 'connected'
  h.peers[0].emit('connectionstatechange')
  await h.tick(20_000)
  assert.equal(h.render().status, 'IDLE')
  assert.ok(h.render().error.includes('20'))
  assert.ok(h.ended.includes('session-1'))
  assert.ok([...h.timers.values()].every(timer => timer.delay === 10_000))
})

test('backgrounding stops video; unmount removes only its own socket listeners', async () => {
  const h = setup()
  await flush()
  const unrelated = () => {}
  h.socket.on('connect', unrelated)
  await h.render().start(student, 'WEBCAM')
  h.appState.emit('change', 'background')
  assert.ok(h.peers[0].closed)
  assert.equal(h.render().selection, null)
  h.cleanup()
  assert.equal(h.socket.listenerCount('live:offer'), 0)
  assert.deepEqual(h.socket.listeners('connect'), [unrelated])
  assert.equal(h.appState.listenerCount('change'), 0)
})

test('offline stops active sessions; heartbeat cannot revive a finished attempt', async t => {
  const h = setup()
  t.after(h.cleanup)
  await flush()
  await h.render().start(student, 'WEBCAM')
  h.socket.server('student:offline', { attemptId: student.attemptId, attemptStatus: 'SUBMITTED' })
  h.socket.server('student:heartbeat', { attemptId: student.attemptId, isOnline: true })
  assert.equal(h.render().students[0].isOnline, false)
  assert.equal(h.render().status, 'IDLE')
  await h.render().start(student, 'SCREEN')
  assert.equal(h.peers.length, 1)
})

test('teacher disconnect stops active sessions and disables live viewing', async t => {
  const h = setup()
  t.after(h.cleanup)
  await flush()
  await h.render().start(student, 'SCREEN')
  h.socket.connected = false
  h.socket.server('disconnect')
  assert.equal(h.render().realtime, false)
  assert.equal(h.render().status, 'IDLE')
  assert.ok([...h.timers.values()].every(timer => timer.delay === 10_000))
})

test('offline event cannot be overwritten by an older in-flight REST reload', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  const stale = deferred()
  h.listHandler(() => stale.promise)
  const reload = h.render().reload()
  h.socket.server('student:offline', { attemptId: student.attemptId, scheduleId: 'schedule-1' })
  stale.resolve([student]); await reload
  assert.equal(h.render().students[0].isOnline, false)
  assert.equal(availability.canWatchLive(h.render().students[0], 'WEBCAM'), false)
  assert.equal(availability.canWatchLive(h.render().students[0], 'SCREEN'), false)
  assert.equal(h.render().students[0].webcamStatus, 'DISCONNECTED')
  assert.equal(h.render().students[0].screenShareStatus, 'STOPPED')
})

test('late schedule-join acknowledgement preserves a newer offline event', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  let joinAck
  h.onJoin(ack => { joinAck = ack })
  h.socket.server('connect')
  h.socket.server('student:offline', { attemptId: student.attemptId })
  joinAck(null, { ok: true, data: { items: [student] } }); await flush()
  assert.equal(h.render().students[0].isOnline, false)
  assert.equal(h.render().realtime, true)
})

test('polling reconciles a missed offline event, disables both streams and closes the viewer', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  await h.render().start(student, 'WEBCAM')
  h.items([{ ...student, isOnline: false, webcamStatus: 'DISCONNECTED', screenShareStatus: 'STOPPED' }])
  await h.tick(10_000)
  assert.equal(h.render().students[0].isOnline, false)
  assert.equal(availability.canWatchLive(h.render().students[0], 'SCREEN'), false)
  assert.equal(availability.canWatchLive(h.render().students[0], 'WEBCAM'), false)
  assert.equal(h.render().selection, null)
  assert.ok(h.peers[0].closed)
  assert.ok(h.ended.includes('session-1'))
})

test('a stale button callback cannot request a stream for a student who just went offline', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  const oldStart = h.render().start
  h.socket.server('student:offline', { attemptId: student.attemptId })
  h.items([{ ...student, isOnline: false }])
  await oldStart(student, 'SCREEN')
  assert.equal(h.outgoing.filter(item => item.event.startsWith('live:request_')).length, 0)
  assert.equal(h.peers.length, 0)
})

test('stopping the selected stream closes it; the other active stream remains available', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  await h.render().start(student, 'SCREEN')
  h.socket.server('student:heartbeat', { attemptId: student.attemptId, screenShareStatus: 'STOPPED', isOnline: true })
  assert.equal(h.render().selection, null)
  assert.equal(availability.canWatchLive(h.render().students[0], 'SCREEN'), false)
  assert.equal(availability.canWatchLive(h.render().students[0], 'WEBCAM'), true)
})

test('new heartbeat restores availability; an older offline event cannot disable a reconnected student', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  h.socket.server('student:offline', { attemptId: student.attemptId, lastHeartbeatAt: '2026-12-10T09:00:00Z' })
  h.socket.server('student:heartbeat', { attemptId: student.attemptId, lastHeartbeatAt: '2026-12-10T09:00:10Z', isOnline: true, webcamStatus: 'ACTIVE', screenShareStatus: 'ACTIVE' })
  h.socket.server('student:offline', { attemptId: student.attemptId, lastHeartbeatAt: '2026-12-10T09:00:00Z' })
  assert.equal(availability.canWatchLive(h.render().students[0], 'WEBCAM'), true)
  assert.equal(availability.canWatchLive(h.render().students[0], 'SCREEN'), true)
})

test('late join acknowledgement cannot re-enable viewing after teacher disconnect', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  let joinAck
  h.onJoin(ack => { joinAck = ack })
  h.socket.server('connect')
  h.socket.connected = false
  h.socket.server('disconnect')
  joinAck(null, { ok: true, data: { items: [student] } }); await flush()
  assert.equal(h.render().realtime, false)
})

test('failed schedule join retries without requiring a page reload', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  h.onJoin(ack => ack(new Error('temporary timeout')))
  h.socket.server('connect'); await flush()
  assert.equal(h.render().realtime, false)
  h.onJoin(ack => ack(null, { ok: true, data: { items: [student] } }))
  await h.tick(5_000)
  assert.equal(h.render().realtime, true)
  assert.equal(availability.canWatchLive(h.render().students[0], 'WEBCAM'), true)
})

test('heartbeat for a newly started attempt is preserved when its first roster response arrives late', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  h.items([]); await h.render().reload()
  const late = deferred()
  h.listHandler(() => late.promise)
  const request = h.render().reload()
  h.socket.server('student:heartbeat', { attemptId: student.attemptId, isOnline: true, webcamStatus: 'ACTIVE', screenShareStatus: 'ACTIVE', lastHeartbeatAt: '2026-12-10T09:00:10Z' })
  late.resolve([{ ...student, isOnline: false, webcamStatus: 'DISCONNECTED', screenShareStatus: 'STOPPED' }]); await request
  assert.equal(h.render().students[0].studentName, student.studentName)
  assert.equal(availability.canWatchLive(h.render().students[0], 'WEBCAM'), true)
  assert.equal(availability.canWatchLive(h.render().students[0], 'SCREEN'), true)
})

test('newer REST snapshot wins; background pauses polling and resume refreshes immediately', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  const stale = deferred()
  h.listHandler(() => stale.promise)
  const first = h.render().reload()
  h.listHandler(async () => [{ ...student, isOnline: false }])
  await h.render().reload()
  stale.resolve([student]); await first
  assert.equal(h.render().students[0].isOnline, false)
  h.appState.emit('change', 'background')
  const count = h.listCalls.length
  await h.tick(10_000)
  assert.equal(h.listCalls.length, count)
  h.items([{ ...student, isOnline: false }])
  h.appState.emit('change', 'active'); await flush()
  assert.ok(h.listCalls.length > count)
  assert.equal(h.render().students[0].isOnline, false)
})

test('an initially empty live roster discovers a new student on heartbeat without polling or reload', async t => {
  const h = setup({ initialStudents: [] }); t.after(h.cleanup); await flush()
  assert.equal(h.render().students.length, 0)
  const count = h.listCalls.length
  h.items([student])
  h.socket.server('student:heartbeat', { attemptId: student.attemptId, scheduleId: 'schedule-1', isOnline: true,
    webcamStatus: 'ACTIVE', screenShareStatus: 'ACTIVE', lastHeartbeatAt: '2026-12-10T09:00:00Z' })
  await h.tick(100)
  assert.equal(h.listCalls.length, count + 1)
  assert.equal(h.render().students[0].studentName, student.studentName)
  assert.equal(availability.canWatchLive(h.render().students[0], 'WEBCAM'), true)
  assert.equal(availability.canWatchLive(h.render().students[0], 'SCREEN'), true)
})

test('a right-click event discovers its student even before the first heartbeat arrives', async t => {
  const h = setup({ initialStudents: [] }); t.after(h.cleanup); await flush()
  h.items([student])
  h.socket.server('violation:created', { id: 'violation-1', attemptId: student.attemptId, scheduleId: 'schedule-1', type: 'RIGHT_CLICK' })
  await h.tick(100)
  assert.equal(h.render().students.length, 1)
  assert.equal(h.render().students[0].attemptId, student.attemptId)
})

test('a burst of unknown heartbeat/violation events coalesces into one roster fetch', async t => {
  const h = setup({ initialStudents: [] }); t.after(h.cleanup); await flush()
  h.items([student])
  const count = h.listCalls.length
  for (let i = 0; i < 20; i++) {
    h.socket.server('student:heartbeat', { attemptId: student.attemptId, isOnline: true })
    h.socket.server('violation:created', { attemptId: student.attemptId, type: 'RIGHT_CLICK' })
  }
  await h.tick(100)
  assert.equal(h.listCalls.length, count + 1)
  assert.equal(h.render().students.length, 1)
})

test('a second new student arriving during roster fetch is discovered by a queued follow-up', async t => {
  const h = setup({ initialStudents: [] }); t.after(h.cleanup); await flush()
  const firstResponse = deferred()
  const other = { ...student, attemptId: 'attempt-2', studentName: 'Sinh viên thứ hai' }
  h.listHandler(() => firstResponse.promise)
  h.socket.server('student:heartbeat', { attemptId: student.attemptId, isOnline: true })
  await h.tick(100)
  h.socket.server('student:heartbeat', { attemptId: other.attemptId, isOnline: true })
  firstResponse.resolve([student]); await flush()
  h.listHandler(async () => [student, other])
  await h.tick(100)
  assert.equal(h.render().students.length, 2)
})

test('unknown events from another schedule cannot fetch or populate this roster', async t => {
  const h = setup({ initialStudents: [] }); t.after(h.cleanup); await flush()
  const count = h.listCalls.length
  h.items([student])
  h.socket.server('student:heartbeat', { attemptId: student.attemptId, scheduleId: 'other-schedule', isOnline: true })
  h.socket.server('violation:created', { attemptId: student.attemptId, scheduleId: 'other-schedule' })
  await h.tick(100)
  assert.equal(h.listCalls.length, count)
  assert.equal(h.render().students.length, 0)
})

test('native AppState not initialized yet does not silently disable automatic roster refresh', async t => {
  const h = setup({ initialStudents: [], initialAppState: null }); t.after(h.cleanup); await flush()
  h.items([student])
  await h.tick(10_000)
  assert.equal(h.render().students.length, 1)
})

test('queued discovery is canceled on unmount without removing the violation panel listener', async () => {
  const h = setup({ initialStudents: [] }); await flush()
  const panelListener = () => {}
  h.socket.on('violation:created', panelListener)
  h.socket.server('violation:created', { attemptId: student.attemptId, scheduleId: 'schedule-1' })
  const count = h.listCalls.length
  h.cleanup()
  await h.tick(100)
  assert.equal(h.listCalls.length, count)
  assert.deepEqual(h.socket.listeners('violation:created'), [panelListener])
  assert.equal(h.timers.size, 0)
})
