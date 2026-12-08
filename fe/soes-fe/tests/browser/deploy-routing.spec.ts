import { expect, test } from '@playwright/test'

test('auth routing honors its optional proxy while business requests keep the external API and bearer token', async ({ page }) => {
  let authUrl = ''
  let apiUrl = ''
  let authorization = ''
  await page.route(url => ['/api/auth/login', '/api/teacher/exams'].includes(url.pathname), async route => {
    const headers = {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:5174', 'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Authorization,Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    }
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }
    if (route.request().url().endsWith('/auth/login')) authUrl = route.request().url()
    else {
      apiUrl = route.request().url()
      authorization = route.request().headers().authorization
    }
    await route.fulfill({ json: { success: true }, headers })
  })
  await page.goto('/tests/browser/fixtures/deploy-routing.html')
  await page.getByRole('button', { name: 'Login', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('ok')
  const configuration = page.getByTestId('deployment-config')
  const apiOrigin = new URL((await configuration.getAttribute('data-api-base'))!, page.url()).origin
  const authOrigin = new URL((await configuration.getAttribute('data-auth-base'))!, page.url()).origin
  expect(new URL(authUrl).origin).toBe(authOrigin)
  await page.getByRole('button', { name: 'Exams', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('ok')
  await expect.poll(() => apiUrl).not.toBe('')
  expect(new URL(apiUrl).origin).toBe(apiOrigin)
  expect(authorization).toBe('Bearer demo-access')
})

test('concurrent page reads recover from an expired access token without a page reload', async ({ page }) => {
  let refreshes = 0
  let reads = 0
  const paths = ['/api/teacher/exams', '/api/teacher/questions/audit', '/api/auth/refresh-token']
  await page.route(url => paths.includes(url.pathname), async route => {
    const headers = {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:5174', 'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Authorization,Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    }
    const request = route.request()
    if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return }
    if (new URL(request.url()).pathname === '/api/auth/refresh-token') {
      refreshes++
      await new Promise(resolve => setTimeout(resolve, 100))
      await route.fulfill({ json: { success: true, data: { accessToken: 'refreshed-access' } }, headers })
      return
    }
    reads++
    const authenticated = request.headers().authorization === 'Bearer refreshed-access'
    await route.fulfill({ status: authenticated ? 200 : 401, json: { success: authenticated, data: { items: [] } }, headers })
  })
  await page.goto('/tests/browser/fixtures/deploy-routing.html')
  const result = await page.evaluate(async () => {
    const { apiClient } = await import('/src/api/axios.ts')
    const { tokenStorage } = await import('/src/utils/token.ts')
    tokenStorage.setAccessToken('expired-access')
    const responses = await Promise.all([apiClient.get('/teacher/exams'), apiClient.get('/teacher/questions/audit')])
    return responses.map(response => response.status)
  })
  expect(result).toEqual([200, 200])
  expect(refreshes).toBe(1)
  expect(reads).toBe(4)
})
