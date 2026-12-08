import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  const mock = await readFile(new URL('./fixtures/socket-client.mjs', import.meta.url), 'utf8')
  await page.route('**/node_modules/.vite/deps/socket__io-client.js*', route => route.fulfill({ contentType: 'application/javascript', body: mock }))
})

test('socket changes identity on account switch, keeps video connected on token refresh and closes on logout', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/socket-recovery.html')
  await page.getByRole('button', { name: 'Test lifecycle' }).click()
  const result = JSON.parse((await page.getByLabel('result').textContent())!)
  expect(result).toEqual({ afterRefresh: 1, switchedCorrectly: true, recoveredDisconnectedSocket: true,
    disconnectedOnLogout: true, fallbackEnabled: true })
})

