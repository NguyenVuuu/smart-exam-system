import { expect, test } from '@playwright/test'

test('historical image URLs render through the S3 application reader without rewriting stored content', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/api/storage/**', route => {
    requests.push(route.request().url())
    return route.fulfill({ contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64') })
  })
  await page.route('https://fixture.supabase.co/**', () => { throw new Error('Legacy storage must not be contacted') })
  await page.goto('/tests/browser/fixtures/storage-assets.html')
  const legacy = page.getByRole('img', { name: 'Legacy image' })
  const current = page.getByRole('img', { name: 'S3 image' })
  await expect(legacy).toHaveAttribute('src', 'http://127.0.0.1:3000/api/storage/legacy-assets/question-images/teachers/fixture/old.png')
  await expect(current).toHaveAttribute('src', 'http://127.0.0.1:3000/api/storage/assets/question-images/teachers/fixture/new.png')
  await expect.poll(() => legacy.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBe(1)
  await expect.poll(() => current.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBe(1)
  expect(requests).toHaveLength(2)
  await expect(page.getByText('Original question content')).toBeVisible()
})
