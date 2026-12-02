import { expect, test } from '@playwright/test'

test('leaving the attempt exits fullscreen after guards stop; StrictMode keeps an active attempt fullscreen', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { default: React } = await import('/node_modules/.vite/deps/react.js')
    const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js')
    const { useExamFullscreenCleanup } = await import('/src/pages/student/hooks/take-exam/useExamFullscreenCleanup.ts')
    const { useExamIntegrityGuard } = await import('/src/pages/student/hooks/take-exam/useExamIntegrityGuard.ts')
    let active: Element | null = document.documentElement
    let exits = 0
    const reports: string[] = []
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => active })
    document.exitFullscreen = async () => {
      exits++
      active = null
      document.dispatchEvent(new Event('fullscreenchange'))
    }
    const pause = () => new Promise((resolve) => setTimeout(resolve, 100))
    function Attempt() {
      useExamFullscreenCleanup()
      useExamIntegrityGuard({
        enabled: true, enableTabLock: true, requireFullscreen: true,
        blockCopyPaste: false, blockRightClick: false, inactivityMs: 0,
        onViolation: (payload) => { reports.push(payload.violationType) },
      })
      return null
    }
    const container = document.createElement('div')
    document.body.append(container)
    const root = ReactDOM.createRoot(container)
    root.render(React.createElement(React.StrictMode, null, React.createElement(Attempt)))
    await pause()
    const exitsAfterMount = exits
    root.unmount()
    await pause()
    container.remove()
    return { exitsAfterMount, exits, fullscreen: Boolean(active), reports }
  })
  expect(result).toEqual({ exitsAfterMount: 0, exits: 1, fullscreen: false, reports: [] })
})

test('leaving an attempt tolerates inactive fullscreen and rejected browser cleanup', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { default: React } = await import('/node_modules/.vite/deps/react.js')
    const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js')
    const { useExamFullscreenCleanup } = await import('/src/pages/student/hooks/take-exam/useExamFullscreenCleanup.ts')
    let active: Element | null = null
    let exits = 0
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => active })
    document.exitFullscreen = async () => { exits++; throw new Error('Browser rejected exit') }
    const pause = () => new Promise((resolve) => setTimeout(resolve, 100))
    function Attempt() { useExamFullscreenCleanup(); return null }
    const container = document.createElement('div')
    document.body.append(container)
    for (const fullscreen of [false, true]) {
      active = fullscreen ? document.documentElement : null
      const root = ReactDOM.createRoot(container)
      root.render(React.createElement(Attempt))
      await pause()
      root.unmount()
      await pause()
    }
    container.remove()
    return exits
  })
  expect(result).toBe(1)
  expect(errors).toEqual([])
})
