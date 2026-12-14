<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import type { HeroId } from '../types/office.ts'
import { HERO_SCREENS } from '../engine/routes.ts'

const props = defineProps<{
  hero: HeroId
  sceneKey: string
  enterCount: number
  draftNote: string
}>()

const emit = defineEmits<{
  return: []
  'update:draftNote': [value: string]
}>()

const inputEl = ref<HTMLTextAreaElement | null>(null)
const focusReady = ref(false)

async function focusEditor() {
  focusReady.value = false
  await nextTick()
  inputEl.value?.focus()
  focusReady.value = document.activeElement === inputEl.value
}

onMounted(() => {
  void focusEditor()
})

watch(
  () => [props.hero, props.sceneKey] as const,
  () => {
    void focusEditor()
  },
)
</script>

<template>
  <section
    class="computer-receiver"
    aria-label="主角电脑演示接收页"
    data-testid="computer-receiver"
    :data-hero="hero"
  >
    <div class="desktop-frame">
      <header class="desktop-bar">
        <div class="desktop-id">
          <span class="orange-badge" aria-hidden="true">🍊</span>
          <div>
            <h2>{{ HERO_SCREENS[hero].label }}</h2>
            <p>演示用接收页 · 场景键：<code>{{ sceneKey }}</code> · 累计进入 {{ enterCount }} 次</p>
          </div>
        </div>
        <div class="desktop-actions">
          <span class="focus-pill" :class="{ ready: focusReady }" data-testid="focus-ready">
            {{ focusReady ? '光标与输入焦点已就绪' : '等待焦点' }}
          </span>
          <button
            type="button"
            class="return-btn"
            data-testid="btn-return-office"
            @click="emit('return')"
          >
            返回办公室（{{ HERO_SCREENS[hero].seat }} 桌）
          </button>
        </div>
      </header>

      <div class="desktop-body">
        <div class="memo-card">
          <label for="demo-draft">工作现场保留测试（返回办公室再进入后应保留此处草稿）</label>
          <textarea
            id="demo-draft"
            ref="inputEl"
            :value="draftNote"
            rows="4"
            placeholder="在此输入临时笔记以核验离座返回不丢失工作现场..."
            data-testid="receiver-draft"
            @input="emit('update:draftNote', ($event.target as HTMLTextAreaElement).value)"
            @focus="focusReady = true"
          />
        </div>
        <div class="continuity-note">
          <strong>视觉连续与交接校验：</strong>
          <ul>
            <li>推镜对准 <code>{{ HERO_SCREENS[hero].seat }}</code> 桌橙叶屏幕中心 <code>({{ HERO_SCREENS[hero].centerPct.x }}%, {{ HERO_SCREENS[hero].centerPct.y }}%)</code>，过程不插播正常比例立绘。</li>
            <li>普通离开办公室只将宿主 <code>active</code> 切为 <code>false</code>，后台生活动作挂起；点“返回办公室”后恢复原位继续。</li>
            <li>本页仅作 AG01B 接收演示，不实现正式 SQL 工位或 E01 纸单。</li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.computer-receiver {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  padding: 16px;
  background: radial-gradient(circle at 50% 42%, #daf4e5 0%, #c8ead7 58%, #b9e0cb 100%);
}

.desktop-frame {
  width: min(860px, 94%);
  background: rgba(255, 254, 253, 0.96);
  border: 1px solid rgba(11, 107, 86, 0.22);
  border-radius: 18px;
  box-shadow: 0 22px 54px rgba(24, 58, 44, 0.16);
  padding: 20px 24px;
  display: grid;
  gap: 16px;
}

.desktop-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  border-bottom: 1px solid #e6ece9;
  padding-bottom: 12px;
}

.desktop-id {
  display: flex;
  align-items: center;
  gap: 12px;
}

.orange-badge {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: #e9f8ef;
  border: 1px solid #bfe4cf;
  display: grid;
  place-items: center;
  font-size: 22px;
}

.desktop-id h2 {
  margin: 0;
  font-size: 18px;
  color: #1f353d;
}

.desktop-id p {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: #5b6d75;
}

.desktop-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.focus-pill {
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: #f1f4f3;
  color: #5e6d73;
}
.focus-pill.ready {
  background: #e6f6f0;
  color: #0b6b56;
}

.return-btn {
  padding: 8px 16px;
  border-radius: 10px;
  border: 1px solid #0b6b56;
  background: #0b6b56;
  color: #fff;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}
.return-btn:hover {
  background: #085544;
}

.desktop-body {
  display: grid;
  gap: 14px;
}

.memo-card {
  display: grid;
  gap: 6px;
}

.memo-card label {
  font-size: 13px;
  font-weight: 700;
  color: #283c44;
}

.memo-card textarea {
  width: 100%;
  resize: vertical;
  border-radius: 10px;
  border: 1.5px solid #c6dad3;
  padding: 10px 12px;
  font: inherit;
  font-size: 13.5px;
  color: #1f323b;
  background: #fbfefd;
}
.memo-card textarea:focus {
  outline: none;
  border-color: #0b6b56;
  box-shadow: 0 0 0 3px rgba(11, 107, 86, 0.14);
}

.continuity-note {
  font-size: 12.5px;
  color: #4f6169;
  background: #f6faf8;
  border: 1px solid #e1ede8;
  border-radius: 10px;
  padding: 10px 14px;
}
.continuity-note ul {
  margin: 6px 0 0;
  padding-left: 18px;
  display: grid;
  gap: 4px;
}
code {
  background: #eef4f1;
  padding: 1px 5px;
  border-radius: 4px;
  font-family: Consolas, ui-monospace, monospace;
}
</style>
