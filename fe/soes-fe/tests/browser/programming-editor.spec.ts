import { expect, test } from '@playwright/test'
import type { Monaco } from '@monaco-editor/react'
import type * as monaco from 'monaco-editor'
import { getLibraryCandidates, registerProgrammingCompletions } from '../../src/pages/student/components/take-exam/code-editor/programming-completions'
import { getProgrammingSource } from '../../src/pages/student/components/take-exam/code-editor/programming-starters'
import { getProgrammingTypeCandidates } from '../../src/pages/student/components/take-exam/code-editor/programming-types'
import { getProgrammingSnippetCandidates } from '../../src/pages/student/components/take-exam/code-editor/programming-snippets'

test('Java main and sysout expand in Monaco and Tab moves out of the print argument', async ({ page }) => {
  test.setTimeout(30_000)
  await page.goto('/tests/browser/fixtures/java-snippets.html')
  const input = page.getByRole('textbox', { name: 'Editor content' })
  await expect(input).toBeFocused()
  await page.keyboard.type('main')
  await page.evaluate(() => (window as Window & { triggerSuggest: () => void }).triggerSuggest())
  await expect(page.locator('[role="listitem"]').filter({ hasText: 'main' }).first()).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.locator('#source')).toContainText('public static void main(String[] args)')
  await page.keyboard.type('sysout')
  await page.evaluate(() => (window as Window & { triggerSuggest: () => void }).triggerSuggest())
  await expect(page.locator('[role="listitem"]').filter({ hasText: 'sysout' }).first()).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.type('"Hello"')
  await page.keyboard.press('Tab')
  await page.keyboard.type(' // done')
  await expect(page.locator('#source')).toContainText('System.out.println("Hello"); // done')
  await expect(page.locator('#source')).not.toContainText('sysout')
})

test('Java templates are scoped to fresh Java lines, not C, C++ or member access', () => {
  const snippets = getProgrammingSnippetCandidates('JAVA', '    ')
  expect(snippets.find(({ name }) => name === 'main')?.snippet).toBe('public static void main(String[] args) {\n\t$0\n}')
  expect(snippets.find(({ name }) => name === 'psvm')?.snippet).toBe(snippets.find(({ name }) => name === 'main')?.snippet)
  expect(snippets.find(({ name }) => name === 'sysout')?.snippet).toBe('System.out.println(${1});$0')
  expect(snippets.find(({ name }) => name === 'sout')?.snippet).toBe(snippets.find(({ name }) => name === 'sysout')?.snippet)
  for (const language of ['C', 'CPP'] as const) expect(getProgrammingSnippetCandidates(language, '')).toEqual([])
  for (const prefix of ['System.', 'other.', '// ', 'String text = "']) {
    expect(getProgrammingSnippetCandidates('JAVA', prefix)).toEqual([])
  }
})

test('shows a valid program until the student has written or saved source', () => {
  expect(getProgrammingSource('CPP', undefined, undefined)).toContain('int main()')
  expect(getProgrammingSource('C', undefined, undefined)).toContain('int main(void)')
  expect(getProgrammingSource('JAVA', undefined, undefined)).toContain('public class Main')
  expect(getProgrammingSource('JAVA', undefined, 'saved draft')).toBe('saved draft')
  expect(getProgrammingSource('JAVA', 'current edit', 'saved draft')).toBe('current edit')
  expect(getProgrammingSource('JAVA', '', 'saved draft')).toBe('')
})

test('offers Java library methods only after the matching class', () => {
  const math = getLibraryCandidates('JAVA', 'Math.')
  expect(math.find(({ name }) => name === 'max')).toMatchObject({
    signature: 'Math.max(left, right)',
    snippet: 'max(${1:left}, ${2:right})',
  })
  expect(math.some(({ name }) => name === 'sort')).toBe(false)
  expect(getLibraryCandidates('JAVA', '').map(({ name }) => name)).toContain('Math')
  expect(getLibraryCandidates('JAVA', 'other.')).toEqual([])
})

test('keeps C and C++ suggestions in their respective languages', () => {
  expect(getLibraryCandidates('C', '').map(({ name }) => name)).toContain('printf')
  expect(getLibraryCandidates('C', '').map(({ name }) => name)).not.toContain('sort')
  expect(getLibraryCandidates('CPP', 'std::').map(({ name }) => name)).toContain('sort')
  expect(getLibraryCandidates('CPP', 'std::').map(({ name }) => name)).not.toContain('printf')
})

test('suggests only valid type names for each language', () => {
  const cTypes = getProgrammingTypeCandidates('C', '').map(({ name }) => name)
  expect(cTypes).toContain('int')
  expect(cTypes).toContain('char')
  expect(cTypes).not.toContain('string')

  const cppTypes = getProgrammingTypeCandidates('CPP', '').map(({ name }) => name)
  expect(cppTypes).toContain('string')
  expect(getProgrammingTypeCandidates('CPP', 'std::')).toContainEqual({ name: 'string', header: '<string>', isClass: true })
  expect(getProgrammingTypeCandidates('CPP', 'std::').map(({ name }) => name)).not.toContain('int')

  const javaTypes = getProgrammingTypeCandidates('JAVA', '').map(({ name }) => name)
  expect(javaTypes).toContain('String')
  expect(javaTypes).toContain('ArrayList')
  expect(javaTypes).not.toContain('string')
  expect(getProgrammingTypeCandidates('JAVA', '').find(({ name }) => name === 'ArrayList')?.importPath).toBe('java.util.ArrayList')
  expect(getProgrammingTypeCandidates('JAVA', 'Math.')).toEqual([])
})

test('registers Java completions with the typed range and cleans up providers', async () => {
  const providers = new Map<string, monaco.languages.CompletionItemProvider>()
  const monacoApi = {
    Range: class {
      constructor(public startLineNumber: number, public startColumn: number, public endLineNumber: number, public endColumn: number) {}
    },
    languages: {
      CompletionItemKind: { Class: 1, Function: 2, Keyword: 3, Snippet: 4 },
      CompletionItemInsertTextRule: { InsertAsSnippet: 4 },
      registerCompletionItemProvider(language: string, provider: monaco.languages.CompletionItemProvider) {
        providers.set(language, provider)
        return { dispose: () => { providers.delete(language) } }
      },
    },
  } as unknown as Monaco

  const dispose = registerProgrammingCompletions(monacoApi)
  const model = {
    getValue: () => 'Math.ma',
    getPositionAt: () => ({ lineNumber: 1, column: 1 }),
    getLineContent: () => 'Math.ma',
    getWordUntilPosition: () => ({ word: 'ma', startColumn: 6, endColumn: 8 }),
  } as unknown as monaco.editor.ITextModel
  const completionList = await Promise.resolve(providers.get('java')!.provideCompletionItems(
    model,
    { lineNumber: 1, column: 8 } as monaco.Position,
    {} as monaco.languages.CompletionContext,
    {} as monaco.CancellationToken,
  ))

  expect(completionList?.suggestions.find(({ label }) => label === 'max')).toMatchObject({
    insertText: 'max(${1:left}, ${2:right})',
    range: { startColumn: 6, endColumn: 8 },
  })
  expect(completionList?.suggestions.some(({ label }) => label === 'int')).toBe(false)

  const typeModel = {
    getValue: () => 'ArrayL',
    getPositionAt: () => ({ lineNumber: 1, column: 1 }),
    getLineContent: () => 'ArrayL',
    getWordUntilPosition: () => ({ word: 'ArrayL', startColumn: 1, endColumn: 7 }),
  } as unknown as monaco.editor.ITextModel
  const typeCompletions = await Promise.resolve(providers.get('java')!.provideCompletionItems(
    typeModel,
    { lineNumber: 1, column: 7 } as monaco.Position,
    {} as monaco.languages.CompletionContext,
    {} as monaco.CancellationToken,
  ))
  expect(typeCompletions?.suggestions.find(({ label }) => label === 'ArrayList')).toMatchObject({
    kind: 1,
    documentation: 'Cần thêm import java.util.ArrayList;',
    insertText: 'ArrayList',
    range: { startColumn: 1, endColumn: 7 },
    additionalTextEdits: [{ text: 'import java.util.ArrayList;\n', range: { startLineNumber: 1, startColumn: 1 } }],
  })
  const snippetModel = {
    getValue: () => '    sysout',
    getPositionAt: () => ({ lineNumber: 1, column: 1 }),
    getLineContent: () => '    sysout',
    getWordUntilPosition: () => ({ word: 'sysout', startColumn: 5, endColumn: 11 }),
  } as unknown as monaco.editor.ITextModel
  const snippetCompletions = await Promise.resolve(providers.get('java')!.provideCompletionItems(
    snippetModel, { lineNumber: 1, column: 11 } as monaco.Position,
    {} as monaco.languages.CompletionContext, {} as monaco.CancellationToken,
  ))
  expect(snippetCompletions?.suggestions.find(({ label }) => label === 'sysout')).toMatchObject({
    kind: 4, insertText: 'System.out.println(${1});$0', insertTextRules: 4,
    range: { startColumn: 5, endColumn: 11 },
  })
  dispose()
  expect(providers.size).toBe(0)
})
