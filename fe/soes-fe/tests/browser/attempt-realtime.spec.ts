import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  const mock = await readFile(new URL('./fixtures/socket-client.mjs', import.meta.url), 'utf8')
  await page.route('**/node_modules/.vite/deps/socket__io-client.js*', route => route.fulfill({ contentType: 'application/javascript', body: mock }))
})

test('attempt room retries transient joins without a camera and resynchronizes its deadline on reconnect', async ({ page }) => {
  await page.clock.install()
  await page.goto('/tests/browser/fixtures/attempt-realtime.html')
  await expect.poll(() => page.evaluate(() => window.socketFixture?.joins)).toBe(1)
  await page.clock.fastForward(5_500)
  await expect.poll(() => page.evaluate(() => window.socketFixture.joins)).toBe(2)
  const before = Number(await page.getByLabel('seconds').textContent())
  await page.evaluate(() => {
    window.socketFixture.deadline = new Date(Date.now() + 900_000).toISOString()
    window.dispatchEvent(new Event('fixture:reconnect'))
  })
  await page.clock.fastForward(1_000)
  await expect.poll(async () => Number(await page.getByLabel('seconds').textContent())).toBeGreaterThan(before + 500)
})

test('a teacher extension updates the active countdown immediately and ignores other attempts', async ({ page }) => {
  await page.clock.install()
  await page.goto('/tests/browser/fixtures/attempt-realtime.html')
  await page.clock.fastForward(1_000)
  const before = Number(await page.getByLabel('seconds').textContent())
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('fixture:socket-event', { detail: { event: 'proctoring:time-extended', data: {
      scheduleId: 'schedule', attemptId: 'other', extraMinutes: 20, newDeadline: new Date(Date.now() + 2000_000).toISOString(),
    } } }))
  })
  expect(Number(await page.getByLabel('seconds').textContent())).toBe(before)
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('fixture:socket-event', { detail: { event: 'proctoring:time-extended', data: {
      scheduleId: 'schedule', attemptId: 'attempt', extraMinutes: 5, newDeadline: new Date(Date.now() + 600_000).toISOString(),
    } } }))
  })
  await page.clock.fastForward(1_000)
  await expect.poll(async () => Number(await page.getByLabel('seconds').textContent())).toBeGreaterThan(before + 250)
})
