import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { getWebRtcConfiguration } from './webrtc.service'

const original = { secret: process.env.TURN_SHARED_SECRET, urls: process.env.TURN_URLS }
after(() => {
  for (const [key, value] of [['TURN_SHARED_SECRET', original.secret], ['TURN_URLS', original.urls]]) {
    if (value === undefined) delete process.env[key!]
    else process.env[key!] = value
  }
})

test('unconfigured local development uses STUN without inventing credentials', () => {
  delete process.env.TURN_SHARED_SECRET
  delete process.env.TURN_URLS
  assert.deepEqual(getWebRtcConfiguration('user'), {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }], expiresAt: null,
  })
})

test('TURN credentials match the Coturn REST HMAC and expire within six hours', () => {
  const secret = 'test-only-secret-'.repeat(4)
  process.env.TURN_SHARED_SECRET = secret
  process.env.TURN_URLS = 'turn:relay.example.com:3478?transport=udp,turn:relay.example.com:3478?transport=tcp'
  const now = 1_800_000_123_000
  const result = getWebRtcConfiguration('private-user-id', now)
  const relay = result.iceServers[1] as { urls: string[]; username: string; credential: string }
  assert.equal(relay.urls.length, 2)
  assert.equal(relay.credential, createHmac('sha1', secret).update(relay.username).digest('base64'))
  assert.equal(relay.username.includes('private-user-id'), false)
  assert.equal(JSON.stringify(result).includes(secret), false)
  const remaining = Date.parse(result.expiresAt!) - now
  assert.ok(remaining > 5 * 60 * 60 * 1000 && remaining <= 6 * 60 * 60 * 1000)
  assert.deepEqual(getWebRtcConfiguration('private-user-id', now + 1000), result)
  assert.notDeepEqual(getWebRtcConfiguration('other-user-id', now), result)
})

test('partially configured or invalid TURN fails instead of silently losing relay support', () => {
  process.env.TURN_SHARED_SECRET = 'a'.repeat(64)
  for (const urls of ['', 'https://relay.example.com', 'turn:relay.example.com:3478\ninjected=true']) {
    process.env.TURN_URLS = urls
    assert.throws(() => getWebRtcConfiguration('user'), /configuration is unavailable/)
  }
  delete process.env.TURN_SHARED_SECRET
  process.env.TURN_URLS = 'turn:relay.example.com:3478'
  assert.throws(() => getWebRtcConfiguration('user'), /configuration is unavailable/)
})
