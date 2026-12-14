<script setup lang="ts">
import { ref } from 'vue'
import { Citrus, Truck, CircleCheck, PencilLine } from '@lucide/vue'
import { COOP_EVIDENCE, WAREHOUSE_EVIDENCE } from '../../../work/antigravity/phase3/src/data/e01'

const props = defineProps<{ marked: string[]; lastFocusId: string | null }>()
const emit = defineEmits<{ mark: [id: string]; close: [] }>()
const sheets = [
  { title: '合作社接单纸条', icon: Citrus, items: COOP_EVIDENCE },
  { title: '仓库发货登记', icon: Truck, items: WAREHOUSE_EVIDENCE },
]
const board = ref<HTMLElement>()
function focusPaper() {
  const cells = board.value?.querySelectorAll<HTMLButtonElement>('[data-evidence]')
  if (!cells) return
  const cell = Array.from(cells).find(c => 'evidence-' + c.dataset.evidence === props.lastFocusId)
  const target = cell ?? cells[0]
  target?.focus()
}
defineExpose({ focusPaper })
</script>

<template>
  <section class="board" ref="board" data-testid="paper-board" aria-label="工单 01 投影对照">
    <header>
      <h1>这两张单据，能对上吗？</h1>
      <div class="counter" aria-live="polite"><PencilLine />已圈选 {{ marked.length }} 处</div>
    </header>
    <div class="pair">
      <article v-for="sheet in sheets" :key="sheet.title" :aria-label="sheet.title">
        <h2><component :is="sheet.icon" :stroke-width="2.2" aria-hidden="true" />{{ sheet.title }}</h2>
        <button v-for="token in sheet.items" :key="token.id"
          :data-evidence="token.id" :data-testid="'board-' + token.id" :aria-pressed="marked.includes(token.id)"
          @click="emit('mark', token.id)">
          <span>{{ token.label }}</span>
          <strong>{{ token.value }}
            <svg v-if="marked.includes(token.id)" class="pencil" viewBox="0 0 190 54" preserveAspectRatio="none" aria-hidden="true">
              <path d="M153 6C107 -2 4 5 4 27C4 55 174 58 185 28C192 9 132 1 73 8" />
            </svg>
          </strong>
          <CircleCheck v-if="marked.includes(token.id)" aria-hidden="true" class="checked" />
        </button>
      </article>
    </div>
    <footer>
      <span>点击记录圈选证据，再点一次取消。</span>
      <button @click="emit('close')" data-testid="board-close"><kbd>Esc</kbd> 返回工单</button>
    </footer>
  </section>
</template>

<style scoped>
.board {
  --pad: clamp(14px, 5vw, 120px);
  --pen: #bf3924;
  position: absolute;
  inset: 0;
  z-index: 4;
  overflow: auto;
  display: grid;
  grid-template-rows: auto minmax(25rem, 1fr) auto;
  background: #142e49;
  padding: 0 var(--pad);
  color: #fff;
  font-size: clamp(17px, min(1.65vw, 3dvh), 36px);
}
.board > header, footer, .counter, h2 { display: flex; align-items: center; }
.board > header, footer { justify-content: space-between; gap: 1em; }
.board > header { padding: 2.5dvh 0; }
h1 { color: inherit; font-size: 1.45em; }
.counter { gap: .5em; color: #ffda86; font-weight: 650; white-space: nowrap; }
.counter svg { width: 1.1em; height: 1.1em; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: clamp(12px, 2.5vw, 68px); }
article {
  --accent: #8a4c12;
  --rule: #dbc9ad;
  --tint: #ffedc5;
  background: #fffcf3;
  color: #152c45;
  border-radius: 4px;
  padding: 0 6% 2%;
  display: grid;
  grid-template-rows: 1.34fr repeat(7, minmax(0, 1fr));
  box-shadow: 0 5px 0 -1px #d6dee5, 0 8px 0 -2px #74899d;
}
article + article {
  --accent: #17518c;
  --rule: #bdcfe1;
  --tint: #dbeeff;
  background: #f4faff;
}
h2 { font-size: 1.19em; color: var(--accent); gap: .55em; border-bottom: 3px double var(--accent); }
h2 svg { width: 1.3em; height: 1.3em; }
article button {
  position: relative;
  display: grid;
  grid-template-columns: 38% auto 1fr;
  justify-content: start;
  gap: 0;
  text-align: left;
  padding: 0 .45em;
  border: 0;
  border-bottom: 1px solid var(--rule);
  border-radius: 0;
  font-size: inherit;
  color: inherit;
}
article button:hover, article button:focus-visible { background: var(--tint); }
article button:focus-visible { outline-offset: -3px; outline-color: #267bb4; }
article button span { color: #475a6d; font-size: .93em; font-weight: 550; }
article button strong { position: relative; font-size: 1.18em; font-weight: 730; line-height: 1.3; }
/* 合作社纸条上没有发货备注，空出一行，保持共同订单号对齐。 */
article button:last-child { grid-row: 8; border-top: 1px solid var(--rule); border-bottom: none; }
article + article button:nth-last-child(2) { border-bottom: none; }
article button[aria-pressed=true] strong { color: #9d2618; }
.board .pencil {
  position: absolute;
  inset: -25% -.7em;
  width: calc(100% + 1.4em);
  height: 150%;
  fill: none;
  stroke: var(--pen);
  stroke-width: 2.5;
  stroke-linecap: round;
  transform: rotate(-1.5deg);
  pointer-events: none;
}
.pencil path { vector-effect: non-scaling-stroke; }
.board .checked { width: 1.15em; height: 1.15em; justify-self: end; color: var(--pen); }
footer { padding: 2.4dvh 0 1.8dvh; color: #d8e7f4; font-size: .84em; }
footer button { padding: .4em .15em; color: white; }
footer button:hover { color: #ffda86; }
kbd { border: 1px solid #93aec7; border-radius: .25em; padding: .1em .42em; font: inherit; }
@media (max-width: 920px) {
  .board { --pad: 2.4vw; }
  article { padding-inline: 4%; }
}
@media (max-width: 670px) {
  .board { grid-template-rows: auto auto auto; font-size: 16px; }
  h1 { font-size: 1.1em; }
  .pair { grid-template-columns: 1fr; gap: 1.5em; }
  article { min-height: 25rem; }
  footer button { flex-shrink: 0; }
}
</style>
