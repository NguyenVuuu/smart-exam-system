import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasIpChanged, ipChangeSeverity, requireExamNetwork } from './exam-ip.policy'
import { studentViolationSeverity } from './violation.policy'

test('campus rejects unapproved or unknown IPs on entry, online allows any network', () => {
  const campus = { locationMode: 'CAMPUS' as const, allowedIpRanges: ['192.0.2.0/24', '2001:db8::/64'] }
  assert.doesNotThrow(() => requireExamNetwork(campus, '::ffff:192.0.2.10'))
  assert.doesNotThrow(() => requireExamNetwork(campus, '2001:db8::1'))
  for (const ip of ['unknown', '192.0.3.1']) {
    assert.throws(() => requireExamNetwork(campus, ip), { statusCode: 403 })
  }
  assert.doesNotThrow(() => requireExamNetwork({ locationMode: 'ONLINE', allowedIpRanges: [] }, '192.0.3.1'))
  assert.equal(ipChangeSeverity(campus, '192.0.3.1'), 'HIGH')
  assert.equal(ipChangeSeverity(campus, '192.0.2.10'), 'LOW')
  assert.equal(ipChangeSeverity({ locationMode: 'ONLINE', allowedIpRanges: [] }, '192.0.3.1'), 'LOW')
})

test('equivalent IPs and initially unknown sessions do not create change warnings', () => {
  assert.equal(hasIpChanged('::ffff:192.0.2.1', '192.0.2.1'), false)
  assert.equal(hasIpChanged('2001:0db8::1', '2001:db8::1'), false)
  assert.equal(hasIpChanged('unknown', '192.0.2.1'), false)
  assert.equal(hasIpChanged('192.0.2.1', '192.0.2.2'), true)
})

test('students cannot forge server-generated IP warnings', () => {
  const flags = { enableTabLock: true, requireFullscreen: true, enableWebcam: true,
    enableScreenMonitoring: true, blockCopyPaste: true, blockRightClick: true }
  for (const type of ['IP_CHANGED', 'SHARED_IP'] as const) {
    assert.throws(() => studentViolationSeverity(type, flags), { statusCode: 403 })
  }
})
