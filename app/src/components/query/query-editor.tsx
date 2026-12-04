'use client'

import { useRef, useCallback, useEffect, useState } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import { useQuerySnippets } from '@/hooks/use-query-snippets'
import type { MockQuerySnippet, SchemaTable } from '@/lib/mock-data'

interface QueryEditorProps {
  value: string
  onChange: (value: string) => void
  onExecute: () => void
  onSave: () => void
  schema: SchemaTable[]
}

const EDITOR_FONT_SIZE_PX = 14

export function QueryEditor({ value, onChange, onExecute, onSave, schema }: QueryEditorProps) {
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null)

  const [monacoReady, setMonacoReady] = useState(false)
  useEffect(() => {
    let cancelled = false
    import('./monaco-setup').then(() => {
      if (!cancelled) setMonacoReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const { data: snippets } = useQuerySnippets()
  const snippetsRef = useRef<MockQuerySnippet[]>([])
  useEffect(() => {
    snippetsRef.current = snippets ?? []
  }, [snippets])

  const snippetProviderRef = useRef<{ dispose: () => void } | null>(null)
  useEffect(() => () => snippetProviderRef.current?.dispose(), [])

  const handleMount: OnMount = useCallback(
    (editor, monaco) => {
      editorRef.current = editor

      editor.addAction({
        id: 'execute-query',
        label: 'Run Query',
        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
        run: () => onExecute(),
      })

      editor.addAction({
        id: 'save-query',
        label: 'Save Query',
        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
        run: () => onSave(),
      })

      if (schema.length > 0) {
        monaco.languages.registerCompletionItemProvider('sql', {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          provideCompletionItems: (model: any, position: any) => {
            const word = model.getWordUntilPosition(position)
            const range = {
              startLineNumber: position.lineNumber,
              endLineNumber: position.lineNumber,
              startColumn: word.startColumn,
              endColumn: word.endColumn,
            }

            const suggestions: Array<{
              label: string
              kind: number
              insertText: string
              range: typeof range
              detail?: string
            }> = []

            for (const table of schema) {
              suggestions.push({
                label: table.name,
                kind: monaco.languages.CompletionItemKind.Class,
                insertText: table.name,
                range,
                detail: 'Table',
              })
              for (const col of table.columns) {
                suggestions.push({
                  label: col.name,
                  kind: monaco.languages.CompletionItemKind.Field,
                  insertText: col.name,
                  range,
                  detail: `${table.name}.${col.name} (${col.type})`,
                })
              }
            }

            return { suggestions }
          },
        })
      }

      snippetProviderRef.current = monaco.languages.registerCompletionItemProvider('sql', {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        provideCompletionItems: (model: any, position: any) => {
          const word = model.getWordUntilPosition(position)
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          }
          return {
            suggestions: snippetsRef.current.map((snippet) => ({
              label: snippet.trigger,
              kind: monaco.languages.CompletionItemKind.Snippet,
              insertText: snippet.snippet,
              insertTextRules:
                monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              range,
              detail: snippet.description,
              documentation: snippet.snippet,
            })),
          }
        },
      })
    },
    [onExecute, onSave, schema]
  )

  if (!monacoReady) return null

  return (
    <Editor
      height="100%"
      defaultLanguage="sql"
      value={value}
      onChange={(v) => onChange(v ?? '')}
      onMount={handleMount}
      theme="vs"
      options={{
        minimap: { enabled: false },
        fontSize: EDITOR_FONT_SIZE_PX,
        lineNumbers: 'on',
        scrollBeyondLastLine: false,
        wordWrap: 'on',
        automaticLayout: true,
        tabSize: 2,
        suggestOnTriggerCharacters: true,
        quickSuggestions: true,
        padding: { top: 8 },
      }}
    />
  )
}
