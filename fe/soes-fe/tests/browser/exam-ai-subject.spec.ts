import { expect, test } from '@playwright/test'

test('exam AI modal resets source selection when subject changes and does not load without a subject', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/api/teacher/ai-question-generation/**', route => {
    const url = new URL(route.request().url())
    const subject = url.searchParams.get('subjectId')!
    requests.push(subject)
    return route.fulfill({ contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:5174', 'Access-Control-Allow-Credentials': 'true' },
      body: JSON.stringify({ success: true, data: url.pathname.endsWith('/materials') ? [] : [{
        fileName: `${subject}.pdf`, storagePath: `teachers/test/subjects/${subject}/ai-source-files/source.pdf`,
        fileSize: 10, contentType: 'application/pdf', checksum: 'a'.repeat(64),
      }] }) })
  })
  await page.goto('/tests/browser/fixtures/exam-ai-subject.html')
  await expect(page.getByText('alpha.pdf', { exact: true })).toBeVisible()
  await page.getByRole('checkbox').check()
  await page.locator('input[type=file]').setInputFiles({ name: 'selected.txt', mimeType: 'text/plain', buffer: Buffer.from('fixture') })
  await expect(page.getByText('selected.txt', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Đổi môn kiểm thử', exact: true }).click()
  await expect(page.getByText('beta.pdf', { exact: true })).toBeVisible()
  await expect(page.getByText('alpha.pdf', { exact: true })).toHaveCount(0)
  await expect(page.getByText('selected.txt', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await page.getByRole('button', { name: 'Bỏ môn kiểm thử', exact: true }).click()
  await expect(page.getByText('beta.pdf', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Đang tải file gần đây...', { exact: true })).toHaveCount(0)
  expect(requests.sort()).toEqual(['alpha', 'alpha', 'beta', 'beta'])
})
