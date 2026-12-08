// Read short-lived RTC configuration from stdin; never print credentials or media.
// Requires the frontend's existing Playwright dependency and Chromium runtime.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const require = createRequire(new URL('../fe/soes-fe/package.json', import.meta.url))
const { chromium } = require('playwright')
const configuration = JSON.parse(readFileSync(0, 'utf8'))
const browser = await chromium.launch({ headless: true })
try {
  for (const transport of ['udp', 'tcp']) {
    const page = await browser.newPage()
    await page.goto('http://127.0.0.1:5174/tests/browser/fixtures/live-media.html')
    const result = await page.evaluate(async ({ configuration, transport }) => {
      const iceServers = configuration.iceServers.filter(server => server.username).map(server => ({
        ...server, urls: [server.urls].flat().filter(url => url.endsWith(`transport=${transport}`)),
      }))
      const sender = new RTCPeerConnection({ iceServers, iceTransportPolicy: 'relay' })
      const receiver = new RTCPeerConnection({ iceServers, iceTransportPolicy: 'relay' })
      const pendingSender = [], pendingReceiver = []
      sender.onicecandidate = ({ candidate }) => {
        if (!candidate) return
        if (receiver.remoteDescription) void receiver.addIceCandidate(candidate)
        else pendingReceiver.push(candidate)
      }
      receiver.onicecandidate = ({ candidate }) => {
        if (!candidate) return
        if (sender.remoteDescription) void sender.addIceCandidate(candidate)
        else pendingSender.push(candidate)
      }
      const canvas = document.createElement('canvas')
      canvas.width = 160; canvas.height = 90
      const context = canvas.getContext('2d')
      const stream = canvas.captureStream(10)
      const timer = setInterval(() => { context.fillStyle = Date.now() % 2 ? 'blue' : 'green'; context.fillRect(0, 0, 160, 90) }, 100)
      stream.getTracks().forEach(track => sender.addTrack(track, stream))
      const video = document.createElement('video')
      video.muted = true
      receiver.ontrack = ({ streams }) => { video.srcObject = streams[0]; void video.play() }
      try {
        await sender.setLocalDescription(await sender.createOffer())
        await receiver.setRemoteDescription(sender.localDescription)
        for (const candidate of pendingReceiver.splice(0)) await receiver.addIceCandidate(candidate)
        await receiver.setLocalDescription(await receiver.createAnswer())
        await sender.setRemoteDescription(receiver.localDescription)
        for (const candidate of pendingSender.splice(0)) await sender.addIceCandidate(candidate)
        const deadline = Date.now() + 30_000
        while (Date.now() < deadline) {
          const stats = await receiver.getStats()
          const inbound = [...stats.values()].find(stat => stat.type === 'inbound-rtp' && stat.kind === 'video' && stat.framesDecoded > 0)
          if (inbound) {
            const pair = [...stats.values()].find(stat => stat.type === 'candidate-pair' && stat.nominated && stat.state === 'succeeded')
            return { framesDecoded: inbound.framesDecoded, candidateType: stats.get(pair?.localCandidateId)?.candidateType }
          }
          await new Promise(resolve => setTimeout(resolve, 200))
        }
        return { framesDecoded: 0, state: receiver.connectionState }
      } finally {
        clearInterval(timer)
        stream.getTracks().forEach(track => track.stop())
        sender.close(); receiver.close()
      }
    }, { configuration, transport })
    assert.ok(result.framesDecoded > 0, `No video frames through TURN over ${transport}; state=${result.state}`)
    assert.equal(result.candidateType, 'relay')
    console.log(`PASS TURN ${transport}: synthetic video received using relay ICE`)
    await page.close()
  }
} finally { await browser.close() }
