import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowedIpRangesSchema, isLoopbackIp, isValidIpRule, matchesAllowedIp, normalizeIpAddress } from './ip-address'

test('normalizes IPv4 mapped addresses and equivalent IPv6 representations', () => {
  assert.equal(normalizeIpAddress('::ffff:c000:201'), '192.0.2.1')
  assert.equal(normalizeIpAddress('::ffff:192.0.2.1'), '192.0.2.1')
  assert.equal(normalizeIpAddress('2001:0DB8:0:0::1'), '2001:db8::1')
  for (const input of ['unknown', '127.1', '192.168.001.1', 'fe80::1%eth0', '1.2.3.4, 5.6.7.8']) {
    assert.equal(normalizeIpAddress(input), null)
  }
})

test('matches singleton, inclusive ranges and CIDR boundaries across IPv4 and IPv6', () => {
  for (const [ip, rule] of [
    ['192.0.2.1', '192.0.2.1'], ['::ffff:192.0.2.255', '192.0.2.0/24'],
    ['192.0.2.1', '::ffff:192.0.2.0/120'], ['192.0.2.50', '192.0.2.1 - 192.0.2.50'],
    ['2001:db8::ffff', '2001:db8::/64'], ['2001:db8::2', '2001:db8::1 - 2001:db8::2'],
    ['255.255.255.255', '0.0.0.0/0'], ['::1', '::/0'],
  ]) assert.equal(matchesAllowedIp(ip!, [rule!]), true, `${ip} in ${rule}`)
  assert.equal(matchesAllowedIp('192.0.3.0', ['192.0.2.0/24']), false)
  assert.equal(matchesAllowedIp('192.0.2.51', ['192.0.2.1-192.0.2.50']), false)
  assert.equal(matchesAllowedIp('::1', ['0.0.0.0/0']), false)
  assert.equal(matchesAllowedIp('unknown', ['0.0.0.0/0']), false)
  assert.equal(matchesAllowedIp('192.0.2.1', ['::1, 192.0.2.0/24']), true)
})

test('rejects malformed rules, reversed ranges and mixed families', () => {
  for (const rule of ['', 'example.com', '10.0.0.1/33', '::/129', '10.0.0.1/-1',
    '10.0.0.1/1.5', '10.0.0.1/', '10.0.0.1/24/2', '10.0.0.2-10.0.0.1',
    '10.0.0.1-::1', '10.0.0.1-10.0.0.2-10.0.0.3', '::ffff:10.0.0.0/24']) {
    assert.equal(isValidIpRule(rule), false, rule)
  }
  assert.deepEqual(allowedIpRangesSchema.parse(['192.0.2.1, ::1']), ['192.0.2.1', '::1'])
  assert.equal(allowedIpRangesSchema.safeParse(['192.0.2.1,']).success, false)
  assert.equal(allowedIpRangesSchema.safeParse([Array(51).fill('::1').join(',')]).success, false)
  assert.equal(isLoopbackIp('::ffff:127.0.0.2'), true)
  assert.equal(isLoopbackIp('::1'), true)
  assert.equal(isLoopbackIp('192.0.2.1'), false)
})
