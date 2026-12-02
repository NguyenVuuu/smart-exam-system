import { expect, test } from '@playwright/test'
import { formatPlainTextToHtml } from '../../src/pages/teacher/utils/formatHtml.utils'

test('formatting paragraphs and imported Markdown repeatedly does not grow the HTML', () => {
  for (const source of [
    'Viết chương trình Java tính tổng hai số nguyên',
    '<p>Viết chương trình Java tính tổng hai số nguyên</p>',
    '<p>Đầu vào</p>\n<p>1 2<br>3 4</p>',
    '### Mô tả bài toán\nTính tổng hai số.\n\n- Đọc đầu vào\n- In kết quả',
    '```java\nSystem.out.println("$1");\n```',
  ]) {
    const formatted = formatPlainTextToHtml(source)
    let repeated = formatted
    for (let index = 0; index < 20; index++) repeated = formatPlainTextToHtml(repeated)
    expect(repeated).toBe(formatted)
    expect(repeated).not.toContain('<p><p>')
  }
})

test('existing editor HTML preserves code, dollar signs and literal Markdown markers', () => {
  const html = '<p>Giá: $5</p><pre><code>\n- item\nString text = "$1";\n</code></pre>'
  expect(formatPlainTextToHtml(html)).toBe(html)
})

for (const variant of ['html', 'plain']) {
  test(`opens a ${variant} programming question, edits test cases and saves without hanging`, async ({ page }) => {
    test.setTimeout(30_000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`/tests/browser/fixtures/question-editor.html${variant === 'plain' ? '?plain' : ''}`)
    await page.getByRole('button', { name: 'Chỉnh sửa câu lập trình', exact: true }).click()
    const editor = page.frameLocator('iframe.tox-edit-area__iframe').locator('body')
    await expect(editor).toContainText('Viết chương trình Java tính tổng hai số nguyên')
    await editor.fill('Mô tả đã chỉnh sửa: tính tổng a và b.')
    const testInput = page.locator('textarea[id^="test-input-"]')
    const testOutput = page.locator('textarea[id^="test-output-"]')
    if (!(await testInput.first().isVisible())) await page.getByText('TC #1', { exact: true }).click()
    await testInput.first().fill('10 20')
    await testOutput.first().fill('30')
    await page.getByRole('button', { name: 'Lưu Thay Đổi', exact: true }).click()
    await expect(page.getByText('Chỉnh sửa câu hỏi', { exact: true })).toHaveCount(0)
    const saved = JSON.parse(await page.getByTestId('saved-question').innerText())
    expect(saved.testCases[0]).toMatchObject({ input: '10 20', expectedOutput: '30' })
    expect(saved.content).toContain('Mô tả đã chỉnh sửa')
    expect(saved.content.length).toBeLessThan(200)
    await page.getByRole('button', { name: 'Chỉnh sửa câu lập trình', exact: true }).click()
    await expect(editor).toContainText('Mô tả đã chỉnh sửa')
    if (!(await testInput.first().isVisible())) await page.getByText('TC #1', { exact: true }).click()
    await expect(testInput.first()).toHaveValue('10 20')
    await expect(testOutput.first()).toHaveValue('30')
    await page.getByRole('button', { name: 'Hủy Bỏ', exact: true }).click()
    expect(errors).toEqual([])
  })
}
