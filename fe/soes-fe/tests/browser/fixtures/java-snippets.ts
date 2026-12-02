import * as monaco from 'monaco-editor'
import type { Monaco } from '@monaco-editor/react'
import { registerProgrammingCompletions } from '../../../src/pages/student/components/take-exam/code-editor/programming-completions'

registerProgrammingCompletions(monaco as Monaco)
const editor = monaco.editor.create(document.getElementById('editor')!, {
  value: 'public class Main {\n    \n}', language: 'java',
  automaticLayout: true, minimap: { enabled: false },
  quickSuggestions: false,
  snippetSuggestions: 'top', tabCompletion: 'on',
})
editor.setPosition({ lineNumber: 2, column: 5 })
editor.focus()
editor.onDidChangeModelContent(() => { document.getElementById('source')!.textContent = editor.getValue() })

;(window as Window & { acceptSuggestion: () => Promise<void> }).acceptSuggestion = async () => {
  editor.trigger('test', 'editor.action.triggerSuggest', {})
  await new Promise((resolve) => window.setTimeout(resolve, 50))
  editor.trigger('test', 'acceptSelectedSuggestion', {})
}
