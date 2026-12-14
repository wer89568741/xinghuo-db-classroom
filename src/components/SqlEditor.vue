<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, nextTick, watch, computed } from 'vue'
import type { editor } from 'monaco-editor/editor/editor.api.js'
import { useClassroom } from '../store/classroom.ts'

const c = useClassroom()
const box = ref<HTMLElement>()
const fallback = ref<HTMLTextAreaElement>()
const ready = ref(false)
const unavailable = ref(false)
let editorView: editor.IStandaloneCodeEditor | undefined
let stopped = false
let applying = false
let layout: ResizeObserver | undefined
const editable = computed(() => !c.blocked && !c.pending.length && !c.workBusy)
function size() {
  const w = box.value?.clientWidth ?? 500
  const h = box.value?.clientHeight ?? 200
  const maxSize = c.zoom === 'editor' ? 46 : 32
  if (c.workActive && c.workId === 'monthly')
    return Math.round(Math.max(16, Math.min((w - 66) / 21, (h - 24) / 9.4, maxSize)))
  return Math.round(Math.max(17, Math.min(w / 24, (h - 24) / 4.9, maxSize)))
}
function resize() {
  const fontSize = size()
  editorView?.updateOptions({ fontSize, lineHeight: Math.round(fontSize * 1.65) })
  editorView?.layout()
}
function cursor() {
  if (applying || stopped || (!c.labActive && !c.workActive) || c.switching || c.loading) return
  const doc = editorView?.getModel()
  const sel = editorView?.getSelection()
  if (doc && sel) {
    c.editorDoc.start = doc.getOffsetAt(sel.getStartPosition())
    c.editorDoc.end = doc.getOffsetAt(sel.getEndPosition())
  } else if (fallback.value) {
    c.editorDoc.start = fallback.value.selectionStart
    c.editorDoc.end = fallback.value.selectionEnd
  }
}
function sync() {
  applying = true
  const t = c.editorDoc
  const doc = editorView?.getModel()
  if (doc && editorView) {
    if (t.sql !== doc.getValue()) doc.setValue(t.sql)
    const a = doc.getPositionAt(t.start)
    const b = doc.getPositionAt(t.end)
    editorView.setSelection({
      startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column,
    })
    editorView.revealPositionInCenterIfOutsideViewport(a)
    if (!c.panel && !c.paused && c.zoom !== 'results') editorView.focus()
  } else if (fallback.value) {
    if (fallback.value.value !== t.sql) fallback.value.value = t.sql
    fallback.value.setSelectionRange(t.start, t.end)
    if (!c.panel && !c.paused) fallback.value.focus({ preventScroll: true })
  }
  applying = false
}
onMounted(async () => {
  if (matchMedia('(pointer: coarse)').matches && innerWidth < 740) {
    unavailable.value = true
    await nextTick()
    sync()
    return
  }
  try {
    const { monaco } = await import('./editor.ts')
    if (stopped || !box.value) return
    const fontSize = size()
    editorView = monaco.editor.create(box.value, {
      ariaLabel: '课堂 SQL 编辑器', value: c.editorDoc.sql, language: 'sql', theme: 'pine',
      fontFamily: '"Cascadia Mono", Consolas, "Microsoft YaHei UI", monospace',
      fontSize, lineHeight: Math.round(fontSize * 1.65), fontWeight: '500',
      readOnly: !editable.value, minimap: { enabled: false }, scrollBeyondLastLine: false,
      lineNumbersMinChars: 2, lineDecorationsWidth: 15, glyphMargin: false, folding: false,
      wordWrap: 'on', wrappingIndent: 'indent', renderLineHighlight: 'all',
      padding: { top: 12, bottom: 8 }, guides: { indentation: false },
      scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8, alwaysConsumeMouseWheel: false },
      occurrencesHighlight: 'off', selectionHighlight: false, matchBrackets: 'never',
      quickSuggestions: false, automaticLayout: false, contextmenu: false, fixedOverflowWidgets: true,
      stickyScroll: { enabled: false }, bracketPairColorization: { enabled: false, independentColorPoolPerBracketType: false },
      accessibilitySupport: 'auto', tabIndex: 0, insertSpaces: true, tabSize: 2, tabFocusMode: true,
    })
    editorView.onDidChangeModelContent(() => {
      if (!applying && editorView && !c.edit(editorView.getValue())) sync()
    })
    editorView.onDidChangeCursorSelection(cursor)
    editorView.onDidFocusEditorText(() => { c.editing = true })
    editorView.onDidBlurEditorText(() => { c.editing = false })
    editorView.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => c.focusedRun())
    layout = new ResizeObserver(resize)
    layout.observe(box.value)
    ready.value = true
    sync()
  } catch {
    unavailable.value = true
    await nextTick()
    sync()
  }
})
watch(() => [c.editorDoc, c.editorDoc.sql] as const, async ([t, sql], [before]) => {
  if (t !== before || editorView && editorView.getValue() !== sql) {
    await nextTick()
    if (!stopped) sync()
  }
})
watch(editable, v => editorView?.updateOptions({ readOnly: !v }))
watch(() => c.zoom, async v => { await nextTick(); resize(); if (v === 'editor') sync() })
watch(() => c.panel, async (p, before) => {
  if (!p && before && ['reference', 'hints', 'reset', 'detail', 'person', 'workReset', 'workSource', 'workHint', 'workResult'].includes(before)) {
    await nextTick()
    if (!stopped && !c.pending.length && !c.workBusy) sync()
  }
})
onBeforeUnmount(() => {
  stopped = true
  c.editing = false
  layout?.disconnect()
  const model = editorView?.getModel()
  editorView?.dispose()
  model?.dispose()
})
</script>

<template>
  <div class="editor-area">
    <div v-if="!unavailable" ref="box" class="editor-host"></div>
    <pre v-if="!ready && !unavailable" class="editor-preview">{{ c.editorDoc.sql }}</pre>
    <textarea v-if="unavailable" ref="fallback" class="editor-textarea" :value="c.editorDoc.sql"
      :readonly="!editable" spellcheck="false" autocorrect="off" autocapitalize="off"
      aria-label="课堂 SQL 编辑器" @input="c.edit(($event.target as HTMLTextAreaElement).value) ? cursor() : sync()"
      @select="cursor" @keyup="cursor" @click="cursor" @keydown.ctrl.enter.prevent="c.focusedRun()"></textarea>
  </div>
</template>
