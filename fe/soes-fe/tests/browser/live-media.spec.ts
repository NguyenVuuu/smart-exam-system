import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  const socket = await readFile(new URL('./fixtures/live-media-socket.mjs', import.meta.url), 'utf8')
  await page.route('**/src/api/socket.ts*', route => route.fulfill({ contentType: 'application/javascript', body: socket }))
  await page.route('**/api/webrtc/configuration', route => route.fulfill({ json: { data: {
    iceServers: [{ urls: 'turn:relay.example.com:3478', username: 'temporary', credential: 'temporary' }],
  } } }))
  await page.route('**/api/teacher/**', route => route.fulfill({ json: { success: true } }))
  await page.addInitScript(() => {
    window.liveFixture = { candidates: 0, muted: true, unmute: () => undefined, relayUsed: false }
    class Peer {
      remoteDescription = null
      currentRemoteDescription = null
      connectionState = 'new'
      ontrack = null
      onicecandidate = null
      onconnectionstatechange = null
      constructor(config) { window.liveFixture.relayUsed = config.iceServers[0].urls.startsWith('turn:') }
      async setRemoteDescription(description) {
        this.remoteDescription = this.currentRemoteDescription = description
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 32
        const stream = canvas.captureStream()
        const track = stream.getVideoTracks()[0]
        Object.defineProperty(track, 'muted', { get: () => window.liveFixture.muted })
        window.liveFixture.unmute = () => { window.liveFixture.muted = false; track.onunmute?.(new Event('unmute')) }
        this.ontrack?.({ track, streams: [stream] })
        this.connectionState = 'connected'
        this.onconnectionstatechange?.()
      }
      async addIceCandidate() {
        if (!this.remoteDescription) throw new Error('ICE arrived before SDP')
        window.liveFixture.candidates++
      }
      async createAnswer() { return { type: 'answer', sdp: 'fixture' } }
      async setLocalDescription() {}
      close() { this.connectionState = 'closed' }
    }
    window.RTCPeerConnection = Peer
  })
  await page.goto('/tests/browser/fixtures/live-media.html')
})

for (const kind of ['camera', 'screen']) {
  test(`${kind} waits for incoming media and retains ICE sent before the request acknowledgement`, async ({ page }) => {
    await page.getByRole('button', { name: `Open ${kind}` }).click()
    await expect(page.getByText('Trạng thái: CONNECTING', { exact: true })).toBeVisible()
    await expect.poll(() => page.evaluate(() => window.liveFixture.candidates)).toBe(1)
    expect(await page.evaluate(() => window.liveFixture.relayUsed)).toBe(true)
    await expect(page.getByText('Trạng thái: CONNECTED', { exact: true })).toHaveCount(0)
    await page.evaluate(() => window.liveFixture.unmute())
    await expect(page.getByText('Trạng thái: CONNECTED', { exact: true })).toBeVisible()
  })
}

test('a muted remote track does not cancel the missing-video timeout', async ({ page }) => {
  await page.clock.install()
  await page.getByRole('button', { name: 'Open camera' }).click()
  await expect(page.getByText('Trạng thái: CONNECTING', { exact: true })).toBeVisible()
  await page.clock.fastForward(21_000)
  await expect(page.getByText('Trạng thái: IDLE', { exact: true })).toBeVisible()
  await expect(page.getByText(/Không nhận được hình ảnh trực tiếp trong 20 giây/)).toBeVisible()
})
