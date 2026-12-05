import { expect, test } from '@playwright/test'

function exams(title = 'Đề thi') {
  return Array.from({ length: 15 }, (_, index) => ({
    id: String(index), title: `${title} ${index + 1}`, creator: { id: 'teacher', fullName: 'Teacher' },
    subject: { id: 'subject', code: 'JAVA', name: 'Java' }, semester: { id: 'semester', code: 'HK1', name: 'HK1' },
    format: 'OBJECTIVE', status: 'READY', approvalStatus: 'APPROVED', sections: [],
    defaultDurationMinutes: 30, studentVisibility: 'VISIBLE', questionCount: 5, scheduleCount: 1,
  }))
}

test('returning with browser back shows cached exams immediately then refreshes from the API', async ({ page }) => {
  let calls = 0
  let release: () => void = () => {}
  const responseGate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/teacher/exams?*', async route => {
    calls++
    const count = calls
    if (count === 2) await responseGate
    await route.fulfill({ contentType: 'application/json', headers: {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:5174', 'Access-Control-Allow-Credentials': 'true',
    }, body: JSON.stringify({ data: { items: exams(count === 1 ? 'Đề thi' : 'Đề cập nhật') } }) })
  })
  await page.goto('/tests/browser/fixtures/return-navigation.html')
  await page.getByRole('link', { name: 'Đề thi 1', exact: true }).click()
  await expect(page.getByText('Chi tiết đề thi', { exact: true })).toBeVisible()
  await page.goBack()
  await expect.poll(() => calls).toBe(2)
  await expect(page.getByRole('link', { name: 'Đề thi 1', exact: true })).toBeVisible()
  release()
  await expect(page.getByRole('link', { name: 'Đề cập nhật 1', exact: true })).toBeVisible()
})

test('filtering a client-paged list clamps the page instead of leaving an empty table', async ({ page }) => {
  await page.route('**/api/teacher/exams?*', route => route.fulfill({ contentType: 'application/json', headers: {
    'Access-Control-Allow-Origin': 'http://127.0.0.1:5174', 'Access-Control-Allow-Credentials': 'true',
  }, body: JSON.stringify({ data: { items: exams() } }) }))
  await page.goto('/tests/browser/fixtures/return-navigation.html')
  await expect(page.getByRole('link', { name: 'Đề thi 1', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Trang tiếp', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Đề thi 11', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Lọc còn một đề', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Đề thi 1', exact: true })).toBeVisible()
  await expect(page.getByText('1 / 1', { exact: true })).toBeVisible()
})

test('failed refresh preserves cached exams and allows retry', async ({ page }) => {
  let calls = 0
  await page.route('**/api/teacher/exams?*', route => {
    calls++
    return route.fulfill({ status: calls === 2 ? 503 : 200, contentType: 'application/json', headers: {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:5174', 'Access-Control-Allow-Credentials': 'true',
    }, body: JSON.stringify(calls === 2 ? { message: 'Unavailable' } : { data: { items: exams() } }) })
  })
  await page.goto('/tests/browser/fixtures/return-navigation.html')
  await page.getByRole('link', { name: 'Đề thi 1', exact: true }).click()
  await expect(page.getByText('Chi tiết đề thi', { exact: true })).toBeVisible()
  await page.goBack()
  await expect.poll(() => calls).toBe(2)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Đề thi 1', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect.poll(() => calls).toBe(3)
})
