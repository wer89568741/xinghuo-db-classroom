<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckCircle2, FileText, FolderOpen, MessageSquare, Sparkles } from '@lucide/vue'
import {
  COOP_EVIDENCE,
  WAREHOUSE_EVIDENCE,
  getFirstNeighborMessage,
  type Hero,
} from '../../phase3/src/data/e01'
import CharacterAvatar from './CharacterAvatar.vue'

const props = withDefaults(
  defineProps<{
    hero?: Hero
    entryCount?: number
  }>(),
  { hero: 'tang', entryCount: 1 },
)

const attachmentOpen = ref(false)
const circledIds = ref<string[]>([])
const draftNote = ref('')

const neighborMsg = computed(() => getFirstNeighborMessage(props.hero))
const seatLabel = computed(() => (props.hero === 'tang' ? '唐悦 · B 桌' : '陈一航 · A 桌'))

function openAttachment(ev: MouseEvent) {
  if (ev.detail > 1) return
  attachmentOpen.value = true
}

function toggleEvidence(id: string) {
  if (circledIds.value.includes(id)) {
    circledIds.value = circledIds.value.filter((item) => item !== id)
  } else {
    circledIds.value = [...circledIds.value, id]
  }
}
</script>

<template>
  <div class="ag04-desk-ui" data-testid="e01-preview-desktop">
    <header class="ag04-desk-topbar">
      <div class="ag04-desk-owner">
        <CharacterAvatar :who="hero" size="sm" />
        <div>
          <strong>{{ seatLabel }}的电脑 · 第 01 次课（工单 01）</strong>
          <span>教学模拟桌面 · 已连续进入 {{ entryCount }} 次（组件实例保持连续）</span>
        </div>
      </div>
      <div class="ag04-desk-badges">
        <span class="ag04-chip">附件状态：{{ attachmentOpen ? '已展开对照' : '待点开' }}</span>
        <span class="ag04-chip">已圈选证据：{{ circledIds.length }} 处</span>
      </div>
    </header>

    <div class="ag04-desk-grid">
      <!-- 左侧：邻座首条私信 + 便签 -->
      <aside class="ag04-desk-sidebar">
        <section class="ag04-card">
          <div class="ag04-card-head">
            <MessageSquare :size="16" />
            <strong>星火 IM · 邻座私信</strong>
          </div>
          <div class="ag04-dm-row" data-testid="neighbor-dm">
            <CharacterAvatar :who="neighborMsg.from" size="sm" />
            <div class="ag04-dm-bubble">
              <div class="ag04-dm-sender">{{ neighborMsg.fromName }}（{{ neighborMsg.fromSeat }} 桌）</div>
              <p>{{ neighborMsg.text }}</p>
            </div>
          </div>
        </section>

        <section class="ag04-card is-note">
          <div class="ag04-card-head">
            <Sparkles :size="16" />
            <strong>桌面便签</strong>
          </div>
          <p class="ag04-note-text">{{ neighborMsg.stickyNote }}</p>
        </section>

        <section class="ag04-card">
          <label class="ag04-card-head" for="ag04-desk-note">
            <FileText :size="16" />
            <strong>本课草稿（跨进出保留）</strong>
          </label>
          <textarea
            id="ag04-desk-note"
            v-model="draftNote"
            data-testid="desktop-draft-input"
            rows="3"
            placeholder="在此记录疑点，返回办公室再进入仍会原样保留…"
          ></textarea>
        </section>
      </aside>

      <!-- 右侧：E01 可点击展开的纸单附件 -->
      <section class="ag04-desk-main">
        <div v-if="!attachmentOpen" class="ag04-folded-card" data-testid="e01-attachment-closed">
          <div class="ag04-folded-icon"><FolderOpen :size="36" /></div>
          <h2>工单 01 · 同单电子附件（对折）</h2>
          <p>
            许岚刚交到你手上的纸单已有同单拍照附件。点开后并排核对「桥头合作社」与「仓库登记」两张原始单据。
          </p>
          <button
            type="button"
            class="ag04-open-btn"
            data-testid="open-e01-attachment"
            @click="openAttachment"
          >
            <FileText :size="18" />展开 E01 附件
          </button>
        </div>

        <div v-else class="ag04-slips-wrap" data-testid="e01-attachment-opened">
          <div class="ag04-slips-head">
            <strong>工单 01 · 并排纸单对照（点击字段可圈选证据）</strong>
            <span>共同订单号缺失 · 悬念保留至 E02</span>
          </div>

          <div class="ag04-slips-grid">
            <article class="ag04-slip is-coop">
              <h3>桥头合作社 · 要货拍照单</h3>
              <ul>
                <li v-for="item in COOP_EVIDENCE" :key="item.id">
                  <button
                    type="button"
                    class="ag04-token"
                    :class="{ selected: circledIds.includes(item.id), hi: item.highlight }"
                    :data-testid="'evidence-' + item.id"
                    @click="toggleEvidence(item.id)"
                  >
                    <span>{{ item.label }}</span>
                    <strong>{{ item.value }}</strong>
                    <CheckCircle2 v-if="circledIds.includes(item.id)" :size="14" />
                  </button>
                </li>
              </ul>
            </article>

            <article class="ag04-slip is-warehouse">
              <h3>仓库 · 发货登记单</h3>
              <ul>
                <li v-for="item in WAREHOUSE_EVIDENCE" :key="item.id">
                  <button
                    type="button"
                    class="ag04-token"
                    :class="{ selected: circledIds.includes(item.id), hi: item.highlight }"
                    :data-testid="'evidence-' + item.id"
                    @click="toggleEvidence(item.id)"
                  >
                    <span>{{ item.label }}</span>
                    <strong>{{ item.value }}</strong>
                    <CheckCircle2 v-if="circledIds.includes(item.id)" :size="14" />
                  </button>
                </li>
              </ul>
            </article>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.ag04-desk-ui {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: linear-gradient(145deg, #e7f3ee 0%, #dce9f5 52%, #f4efe6 100%);
  color: #16253a;
  font-family: "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif;
  padding: 18px 22px 52px;
  gap: 14px;
  overflow: auto;
}

.ag04-desk-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-radius: 14px;
  background: rgba(255, 252, 244, 0.94);
  border: 1px solid rgba(22, 37, 58, 0.12);
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
}

.ag04-desk-owner {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ag04-desk-owner strong {
  display: block;
  font-size: 15px;
}

.ag04-desk-owner span {
  display: block;
  font-size: 12px;
  color: #475569;
}

.ag04-desk-badges {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.ag04-chip {
  font-size: 12px;
  font-weight: 700;
  padding: 5px 10px;
  border-radius: 999px;
  background: #e2ecf7;
  color: #17344d;
}

.ag04-desk-grid {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
  gap: 14px;
}

.ag04-desk-sidebar {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ag04-card {
  background: rgba(255, 252, 244, 0.95);
  border: 1px solid rgba(22, 37, 58, 0.12);
  border-radius: 14px;
  padding: 12px 14px;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06);
}

.ag04-card.is-note {
  background: #fff9db;
  border-color: #eab308;
}

.ag04-card-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  margin-bottom: 8px;
  color: #17344d;
}

.ag04-dm-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.ag04-dm-bubble {
  flex: 1;
  background: #edf4fb;
  border-radius: 10px;
  padding: 8px 10px;
}

.ag04-dm-sender {
  font-size: 12px;
  font-weight: 700;
  color: #1e40af;
}

.ag04-dm-bubble p {
  margin: 4px 0 0;
  font-size: 14px;
}

.ag04-note-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #713f12;
}

.ag04-card textarea {
  width: 100%;
  resize: vertical;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 8px 10px;
  font: inherit;
  font-size: 13px;
  background: #fff;
  color: #0f172a;
}

.ag04-desk-main {
  background: rgba(255, 252, 244, 0.96);
  border: 1px solid rgba(22, 37, 58, 0.12);
  border-radius: 16px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
}

.ag04-folded-card {
  margin: auto;
  max-width: 460px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 24px;
  border-radius: 16px;
  border: 2px dashed #c2543a;
  background: #fff7ed;
}

.ag04-folded-icon {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  background: #ffedd5;
  color: #c2543a;
  display: grid;
  place-items: center;
}

.ag04-folded-card h2 {
  margin: 0;
  font-size: 20px;
}

.ag04-folded-card p {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: #475569;
}

.ag04-open-btn {
  margin-top: 6px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  border-radius: 10px;
  padding: 10px 20px;
  background: #c2543a;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.ag04-open-btn:hover {
  background: #a5432c;
}

.ag04-slips-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
}

.ag04-slips-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.ag04-slips-head span {
  font-size: 12px;
  font-weight: 700;
  color: #b45309;
  background: #fef3c7;
  padding: 4px 10px;
  border-radius: 999px;
}

.ag04-slips-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.ag04-slip {
  border-radius: 12px;
  padding: 12px 14px;
  border: 1px solid #cbd5e1;
  background: #fff;
}

.ag04-slip.is-coop {
  border-top: 4px solid #c2543a;
}

.ag04-slip.is-warehouse {
  border-top: 4px solid #2c5a8f;
}

.ag04-slip h3 {
  margin: 0 0 10px;
  font-size: 15px;
}

.ag04-slip ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ag04-token {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  color: #0f172a;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.ag04-token.hi {
  background: #fffbeb;
  border-color: #fcd34d;
}

.ag04-token.selected {
  background: #dbeafe;
  border-color: #2563eb;
  color: #1e3a8a;
}

@media (max-width: 960px) {
  .ag04-desk-grid,
  .ag04-slips-grid {
    grid-template-columns: 1fr;
  }
}
</style>
