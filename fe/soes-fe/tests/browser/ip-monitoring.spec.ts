import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  const socket = await readFile(new URL('./fixtures/proctor-socket.mjs', import.meta.url), 'utf8')
  await page.route('**/src/api/socket.ts*', route => route.fulfill({ contentType: 'application/javascript', body: socket }))
})

test('both network fields fetch current IP, preserve existing ranges and allow retry', async ({ page }) => {
  let requests = 0
  await page.route('**/api/system-settings/client-ip', async route => {
    requests++
    await route.fulfill({ status: requests === 1 ? 503 : 200, contentType: 'application/json',
      body: JSON.stringify(requests === 1 ? { success: false } : { success: true, data: { ipAddress: '192.0.2.10' } }) })
  })
  await page.goto('/tests/browser/fixtures/ip-monitoring.html')
  const teacher = page.getByRole('region', { name: 'blue', exact: true })
  await teacher.getByRole('button', { name: 'Lấy IP hiện tại' }).click()
  await expect(teacher.getByRole('alert')).toBeVisible()
  await teacher.getByRole('textbox').fill('198.51.100.0/24')
  await teacher.getByRole('button', { name: 'Lấy IP hiện tại' }).click()
  await expect(teacher.getByRole('textbox')).toHaveValue('198.51.100.0/24, 192.0.2.10')
  await teacher.getByRole('button', { name: 'Lấy IP hiện tại' }).click()
  await expect(teacher.getByRole('textbox')).toHaveValue('198.51.100.0/24, 192.0.2.10')
  const admin = page.getByRole('region', { name: 'emerald', exact: true })
  await admin.getByRole('button', { name: 'Lấy IP hiện tại' }).click()
  await expect(admin.getByRole('textbox')).toHaveValue('192.0.2.10')
})

test('realtime IP warnings display metadata and a badge without duplicate counts', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/ip-monitoring.html')
  await expect(page.getByText('Fixture 0', { exact: true })).toBeVisible()
  const changed = { id: 'changed', scheduleId: 'schedule', attemptId: 'fixture-0',
    studentId: 'student-0', studentCode: 'US0', studentName: 'Fixture 0', type: 'IP_CHANGED',
    timestamp: '2026-12-09T01:00:00Z', severity: 'LOW', endedAt: '2026-12-09T01:00:00Z', durationSeconds: 0,
    metadata: { oldIp: '192.0.2.1', newIp: '192.0.2.2', warningOnly: true } }
  await page.evaluate(warning => {
    window.dispatchEvent(new CustomEvent('fixture:violation', { detail: warning }))
    window.dispatchEvent(new CustomEvent('fixture:violation', { detail: warning }))
  }, changed)
  await expect(page.getByText('1 cảnh báo IP', { exact: true })).toBeVisible()
  await expect(page.getByText('1 tín hiệu', { exact: true })).toBeVisible()
  await expect(page.getByText('192.0.2.1 → 192.0.2.2', { exact: true })).toBeVisible()
  await page.evaluate(warning => window.dispatchEvent(new CustomEvent('fixture:violation', { detail: warning })), {
    ...changed, id: 'shared', type: 'SHARED_IP', metadata: { ipAddress: '192.0.2.2', studentCount: 2, warningOnly: true },
  })
  await expect(page.getByText('2 cảnh báo IP', { exact: true })).toBeVisible()
  await expect(page.getByText('2 thí sinh cùng IP 192.0.2.2. Cần kiểm tra thêm.', { exact: true })).toBeVisible()
})
