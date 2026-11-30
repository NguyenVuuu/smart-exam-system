import { expect, test } from '@playwright/test'

test('deleting a recent source requires confirmation, preserves failed items and clears selection after success', async ({ page }) => {
  let requests = 0
  await page.route('**/api/teacher/ai-question-generation/uploaded-files', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:5174',
        'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'content-type' } })
      return
    }
    requests++
    expect(route.request().method()).toBe('DELETE')
    expect(route.request().postDataJSON()).toEqual({ subjectId: 'subject',
      storagePath: 'teachers/teacher/subjects/subject/ai-source-files/source.pdf' })
    await route.fulfill({ status: requests === 1 ? 409 : 200, contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:5174', 'Access-Control-Allow-Credentials': 'true' },
      body: JSON.stringify(requests === 1 ? { message: 'File đang được AI xử lý.' } : { success: true, data: { removed: true } }) })
  })
  await page.goto('/tests/browser/fixtures/ai-source-delete.html')
  const remove = page.getByRole('button', { name: 'Xóa Nguồn AI.pdf', exact: true })
  await remove.click()
  await page.getByRole('button', { name: 'Hủy', exact: true }).click()
  expect(requests).toBe(0)
  await remove.click()
  await page.getByRole('button', { name: 'Xóa file', exact: true }).click()
  await expect(page.getByText('File đang được AI xử lý.', { exact: true })).toBeVisible()
  await expect(remove).toBeVisible()
  await expect(page.getByText('Đã chọn: 1', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Xóa file', exact: true }).click()
  await expect(remove).toHaveCount(0)
  await expect(page.getByText('Đã chọn: 0', { exact: true })).toBeVisible()
  expect(requests).toBe(2)
})
