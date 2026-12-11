/* global __dirname */
const assert = require('node:assert/strict')
const { Buffer } = require('node:buffer')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function loadTs(relative, modules = {}, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, relative), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, require: name => { assert.ok(modules[name], `Unexpected import ${name}`); return modules[name] }, ...globals })
  return exports
}
const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve() }
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const student = { studentId: 'student-1', studentName: 'Sinh viên 1', studentCode: 'SV001', failedAttempts: 6, enrollmentImageAvailable: true, latestFailedImageAt: null }
const grant = { id: 'grant-1', grantExpiresAt: '2026-12-10T09:05:00.000Z' }

function setup() {
  let cursor = 0
  const slots = [], effects = []
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  const react = {
    useState(initial) {
      const index = cursor++
      slots[index] ??= { value: initial }
      return [slots[index].value, next => { slots[index].value = typeof next === 'function' ? next(slots[index].value) : next }]
    },
    useRef(initial) { const index = cursor++; slots[index] ??= { current: initial }; return slots[index] },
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
  const app = new EventEmitter()
  const appState = { currentState: 'active', addEventListener(event, callback) { app.on(event, callback); return { remove: () => app.off(event, callback) } } }
  const timers = new Map()
  let items = [student], onList = async () => items, onApprove = async () => grant
  const listCalls = [], approvalCalls = []
  const hook = loadTs('useTeacherFaceManualReview.ts', {
    react,
    'react-native': { AppState: appState },
    'expo-router': { useFocusEffect: callback => react.useEffect(callback, [callback]) },
    '../api/teacher-face-review.api': {
      getPendingFaceManualReviews: (...args) => { listCalls.push(args); return onList(...args) },
      approveFaceManualEntry: (...args) => { approvalCalls.push(args); return onApprove(...args) },
    },
  }, {
    setInterval: callback => { const id = timers.size + 1; timers.set(id, callback); return id },
    clearInterval: id => timers.delete(id),
  }).useTeacherFaceManualReview
  const render = () => { cursor = 0; const result = hook('schedule-1'); effects.splice(0).forEach(fn => fn()); return result }
  render()
  return {
    render, listCalls, approvalCalls, timers, app,
    items: value => { items = value },
    listHandler: fn => { onList = fn },
    approveHandler: fn => { onApprove = fn },
    tick: async () => { [...timers.values()].forEach(callback => callback()); await flush() },
    appState: async state => { appState.currentState = state; app.emit('change', state); await flush() },
    cleanup: () => slots.forEach(slot => slot?.cleanup?.()),
  }
}

test('manual approval validates reason and pending student before sending any grant request', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  assert.equal(h.render().requests.length, 1)
  await h.render().approve(student.studentId, 'ngắn')
  await h.render().approve(student.studentId, 'a'.repeat(501))
  await h.render().approve('not-pending', 'Đã kiểm tra trực tiếp')
  assert.equal(h.approvalCalls.length, 0)
  h.render().select(student.studentId)
  assert.equal(h.render().actionError, null)
})

test('double taps send one approval; server expiry is preserved and stale polling cannot restore the row', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  h.render().select(student.studentId)
  const oldList = deferred(), pendingGrant = deferred()
  h.listHandler(() => oldList.promise)
  const poll = h.render().refresh()
  h.approveHandler(() => pendingGrant.promise)
  const first = h.render().approve(student.studentId, '  Đã đối chiếu thẻ sinh viên trực tiếp  ')
  assert.equal(h.render().submittingId, student.studentId)
  h.render().close()
  assert.equal(h.render().selectedId, student.studentId)
  assert.equal(await h.render().approve(student.studentId, 'Đã đối chiếu trực tiếp'), null)
  assert.equal(h.approvalCalls.length, 1)
  assert.deepEqual(h.approvalCalls[0], ['schedule-1', student.studentId, 'Đã đối chiếu thẻ sinh viên trực tiếp'])
  pendingGrant.resolve(grant)
  assert.equal(await first, grant)
  assert.equal(h.render().selectedId, null)
  assert.equal(h.render().requests.length, 0)
  oldList.resolve([student]); await poll
  assert.equal(h.render().requests.length, 0)
  assert.equal(h.render().submittingId, null)
})

test('another proctor approving the request closes the form; a later request does not auto-open it', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  h.render().select(student.studentId)
  h.items([]); await h.render().refresh()
  assert.equal(h.render().selectedId, null)
  h.items([student]); await h.render().refresh()
  assert.equal(h.render().requests.length, 1)
  assert.equal(h.render().selectedId, null)
})

test('approval conflict refreshes authoritative pending state without reporting success', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  h.render().select(student.studentId)
  h.approveHandler(async () => { h.items([]); throw { response: { status: 409 } } })
  assert.equal(await h.render().approve(student.studentId, 'Đã xác minh trực tiếp'), null)
  await flush()
  assert.equal(h.render().requests.length, 0)
  assert.equal(h.render().selectedId, null)
  assert.ok(h.render().actionError.includes('đã thay đổi'))
})

test('permission loss clears pending images/form and does not leave a busy approval', async t => {
  const h = setup(); t.after(h.cleanup); await flush()
  h.render().select(student.studentId)
  h.approveHandler(async () => { throw { response: { status: 403 } } })
  h.listHandler(async () => { throw { response: { status: 403 } } })
  assert.equal(await h.render().approve(student.studentId, 'Đã xác minh trực tiếp'), null)
  await flush()
  assert.equal(h.render().selectedId, null)
  assert.equal(h.render().requests.length, 0)
  assert.equal(h.render().submittingId, null)
  assert.ok(h.render().error.includes('phân công coi thi'))
})

test('background stops polling; unmount removes the timer/listener and ignores late responses', async () => {
  const h = setup(); await flush()
  await h.appState('background')
  const count = h.listCalls.length
  await h.tick()
  assert.equal(h.listCalls.length, count)
  await h.appState('active')
  assert.equal(h.listCalls.length, count + 1)
  const late = deferred()
  h.listHandler(() => late.promise)
  const refresh = h.render().refresh()
  h.cleanup()
  late.resolve([]); await refresh
  assert.equal(h.render().requests.length, 1)
  assert.equal(h.timers.size, 0)
  assert.equal(h.app.listenerCount('change'), 0)
})

test('protected JPEG/PNG data remains intact, including padding and multi-chunk image bytes', () => {
  const { faceReviewImageDataUri } = loadTs('../utils/faceReviewImage.ts')
  for (const length of [1, 2, 3, 20000]) {
    const bytes = Uint8Array.from({ length }, (_, i) => (i * 37) % 256)
    for (const mime of ['image/jpeg', 'image/png']) {
      assert.equal(faceReviewImageDataUri(bytes.buffer, `${mime}; charset=binary`), `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`)
    }
  }
  assert.throws(() => faceReviewImageDataUri(new ArrayBuffer(0), 'image/jpeg'), /Empty/)
  assert.throws(() => faceReviewImageDataUri(new Uint8Array([1]).buffer, 'application/json'), /Unsupported/)
})

test('API calls use the web endpoints, reason-only body and cancellable authenticated image client', async () => {
  const calls = []
  const { faceReviewImageDataUri } = loadTs('../utils/faceReviewImage.ts')
  const api = loadTs('../api/teacher-face-review.api.ts', {
    './client': { apiClient: {
      get: async (...args) => { calls.push(['GET', ...args]); return args[1]?.responseType === 'arraybuffer'
        ? { data: new Uint8Array([255, 216, 255]).buffer, headers: { 'content-type': 'image/jpeg' } }
        : { data: { data: [student] } } },
      post: async (...args) => { calls.push(['POST', ...args]); return { data: { data: grant } } },
    } },
    '../utils/faceReviewImage': { faceReviewImageDataUri },
  })
  await api.getPendingFaceManualReviews('schedule-1')
  assert.equal(calls[0][1], '/teacher/exam-schedules/schedule-1/face/manual-reviews')
  assert.equal(await api.approveFaceManualEntry('schedule-1', 'student-1', 'Kiểm tra danh tính'), grant)
  assert.equal(calls[1][1], '/teacher/exam-schedules/schedule-1/students/student-1/face/manual-approval')
  assert.equal(JSON.stringify(calls[1][2]), JSON.stringify({ reason: 'Kiểm tra danh tính' }))
  const controller = new AbortController()
  assert.equal(await api.getFaceReviewImage('schedule-1', 'student-1', 'latest-failed', controller.signal), 'data:image/jpeg;base64,/9j/')
  assert.equal(calls[2][1], '/teacher/exam-schedules/schedule-1/students/student-1/face/review-image/latest-failed')
  assert.equal(calls[2][2].signal, controller.signal)
})
