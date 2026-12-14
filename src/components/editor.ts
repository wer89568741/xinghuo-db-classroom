import * as monaco from 'monaco-editor/editor/editor.api.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import 'monaco-editor/languages/definitions/sql/register.js'
import 'monaco-editor/editor/contrib/clipboard/browser/clipboard.js'
import 'monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching.js'

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
monaco.editor.defineTheme('pine', {
  base: 'vs-dark', inherit: false, rules: [
    { token: '', foreground: 'F2F6FC', background: '1D2C3D' },
    { token: 'keyword', foreground: '91DCCC', fontStyle: 'bold' },
    { token: 'predefined', foreground: '91DCCC', fontStyle: 'bold' },
    { token: 'number', foreground: 'FFBD83' },
    { token: 'string', foreground: 'FFCF99' },
    { token: 'comment', foreground: '9DAEBD' },
    { token: 'operator', foreground: 'FFF2CB', fontStyle: 'bold' },
    { token: 'delimiter', foreground: 'CFDAE1' },
  ], colors: {
    'editor.background': '#1D2C3D', 'editor.foreground': '#F2F6FC',
    'editorLineNumber.foreground': '#8295A7', 'editorLineNumber.activeForeground': '#EFF5F9',
    'editor.lineHighlightBackground': '#283B50', 'editorCursor.foreground': '#FDC389',
    'editor.selectionBackground': '#39627B', 'editor.inactiveSelectionBackground': '#304D64',
    'editorWidget.background': '#233447', 'editorIndentGuide.background1': '#344C62',
  },
})
export { monaco }
