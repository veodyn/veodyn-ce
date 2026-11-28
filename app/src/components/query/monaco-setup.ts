import * as monaco from 'monaco-editor'
import { loader } from '@monaco-editor/react'

self.MonacoEnvironment = {
  getWorker: () =>
    new Worker(new URL('monaco-editor/esm/vs/editor/editor.worker.js', import.meta.url), {
      type: 'module',
    }),
}

loader.config({ monaco })
