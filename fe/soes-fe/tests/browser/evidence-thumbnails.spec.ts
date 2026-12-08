import { expect, test } from '@playwright/test'

test('grading thumbnails authenticate evidence requests and render the image from a blob', async ({ page }) => {
  const evidencePath = '/api/teacher/proctoring/schedules/schedule/violations/violation/evidence/evidence'
  let authorization = ''
  let fetches = 0
  await page.route(url => url.pathname === evidencePath, async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'Access-Control-Allow-Origin': 'http://127.0.0.1:5174',
        'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Authorization,Content-Type',
      } })
      return
    }
    authorization = route.request().headers().authorization
    fetches++
    await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="blue"/></svg>', headers: {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:5174', 'Access-Control-Allow-Credentials': 'true',
    } })
  })
  await page.goto('/tests/browser/fixtures/deploy-routing.html')
  await page.evaluate(async path => {
    const { default: React } = await import('/node_modules/.vite/deps/react.js')
    const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js')
    const { tokenStorage } = await import('/src/utils/token.ts')
    const { default: EvidenceThumbnail } = await import('/src/pages/teacher/components/proctoring/EvidenceThumbnail.tsx')
    tokenStorage.setAccessToken('synthetic-evidence-token')
    const container = document.createElement('div')
    document.body.replaceChildren(container)
    ReactDOM.createRoot(container).render(React.createElement(EvidenceThumbnail, { imageUrl: path }))
  }, evidencePath)
  const image = page.getByRole('img', { name: 'Vi phạm', exact: true })
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate(element => element.naturalWidth)).toBe(10)
  expect(authorization).toBe('Bearer synthetic-evidence-token')
  expect(fetches).toBe(1)
  expect(await image.getAttribute('src')).toMatch(/^blob:/)
})
