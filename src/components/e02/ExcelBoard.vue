<script setup lang="ts">
import { ref } from 'vue'
import { Check, FileSpreadsheet, Highlighter } from '@lucide/vue'
import { E02_CONFLICT_ITEMS, E02_EXCEL_FILES } from '../../lesson/e02.ts'

const props = defineProps<{
  marked: readonly string[]
}>()

const emit = defineEmits<{
  mark: [id: string]
  close: []
}>()

const board = ref<HTMLElement>()

function isMarked(id: string) {
  return props.marked.includes(id)
}

function focusBoard() {
  const target =
    board.value?.querySelector<HTMLElement>('.e02-board-chip') ??
    board.value?.querySelector<HTMLElement>('.e02-board-close')
  target?.focus({ preventScroll: true })
}

defineExpose({ focusBoard })
</script>

<template>
  <section ref="board" class="e02-board" data-testid="e02-excel-board" aria-label="三份最终版 Excel 投影对照">
    <header class="e02-board-head">
      <div>
        <h2>三份“最终版”撞车：直接覆盖哪一份，会丢掉什么？</h2>
        <p>虚构教学样本 · 点击下方冲突点可在投影上圈选/取消，与工单记录实时同步</p>
      </div>
      <span class="e02-board-count" data-testid="e02-board-count">
        <Highlighter />已圈选 {{ marked.length }} / {{ E02_CONFLICT_ITEMS.length }} 处
      </span>
    </header>

    <div class="e02-board-grid">
      <article v-for="file in E02_EXCEL_FILES" :key="file.id" class="e02-board-sheet" :data-file="file.id">
        <div class="e02-sheet-head">
          <span class="e02-sheet-title"><FileSpreadsheet />{{ file.filename }}</span>
          <span class="e02-sheet-meta">{{ file.savedAt }} · {{ file.editor }}</span>
        </div>
        <div class="e02-sheet-rows">
          <div
            v-for="row in file.rows"
            :key="row.id"
            class="e02-sheet-row"
            :class="[
              'is-' + (row.status ?? 'normal'),
              { 'is-marked': row.conflictId && isMarked(row.conflictId) },
            ]"
          >
            <div class="e02-sheet-row-top">
              <strong>{{ row.orderHint }}</strong>
              <span>{{ row.qty }}</span>
            </div>
            <div class="e02-sheet-row-detail">
              <span>地址：<b>{{ row.address }}</b></span>
              <span>合作社：{{ row.coop }}（{{ row.phone }}）</span>
              <span>单价：<b>{{ row.price }}</b> · 备注：{{ row.note }}</span>
            </div>
          </div>
        </div>
      </article>
    </div>

    <div class="e02-board-chips" role="group" aria-label="投影圈选冲突点">
      <button
        v-for="item in E02_CONFLICT_ITEMS"
        :key="item.id"
        type="button"
        class="e02-board-chip"
        :class="{ active: isMarked(item.id) }"
        :aria-pressed="isMarked(item.id)"
        :data-testid="'e02-board-conflict-' + item.id"
        @click="emit('mark', item.id)"
      >
        <Check v-if="isMarked(item.id)" />
        <span>{{ item.label }}</span>
      </button>
    </div>

    <footer class="e02-board-foot">
      <span>点击冲突词条圈选证据，再点一次取消。</span>
      <button type="button" class="e02-board-close" data-testid="e02-board-close" @click="emit('close')">
        <kbd>Esc</kbd>返回工作区
      </button>
    </footer>
  </section>
</template>
