<script setup lang="ts">
import { computed } from 'vue'
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldAlert } from '@lucide/vue'
import {
  COURSE_GOALS_K001,
  ENV_CHECK_ITEMS,
  ENV_STATUS_LABELS,
  containsSensitiveCredential,
  type EnvCheckDefinition,
  type EnvCheckEntry,
  type EnvStatus,
} from '../data/e01.ts'

const props = defineProps<{
  envChecks: Record<EnvCheckDefinition['id'], EnvCheckEntry>
  disabled: boolean
}>()

const emit = defineEmits<{
  (e: 'update-env', payload: { id: EnvCheckDefinition['id']; entry: EnvCheckEntry }): void
  (e: 'focus-field', fieldId: string): void
}>()

const statusOptions: readonly EnvStatus[] = ['pending', 'verified', 'unavailable']

const pendingCount = computed(
  () => ENV_CHECK_ITEMS.filter((item) => props.envChecks[item.id].status === 'pending').length,
)

function setStatus(id: EnvCheckDefinition['id'], status: EnvStatus) {
  if (props.disabled) return
  emit('update-env', { id, entry: { ...props.envChecks[id], status } })
}

function setNote(id: EnvCheckDefinition['id'], note: string) {
  if (props.disabled) return
  emit('update-env', { id, entry: { ...props.envChecks[id], note } })
}

function clearNote(id: EnvCheckDefinition['id']) {
  if (props.disabled) return
  emit('update-env', { id, entry: { ...props.envChecks[id], note: '' } })
}
</script>

<template>
  <div class="p3-env-grid" data-testid="course-env-panel">
    <section class="p3-card" aria-labelledby="k001-heading">
      <div class="p3-card-head">
        <div>
          <span class="p3-k-badge">{{ COURSE_GOALS_K001.code }}</span>
          <h2 id="k001-heading">课程交付目标（{{ COURSE_GOALS_K001.section }}）</h2>
        </div>
      </div>

      <blockquote class="p3-goal-quote">
        {{ COURSE_GOALS_K001.deliveryGoal }}
      </blockquote>

      <p class="p3-muted">{{ COURSE_GOALS_K001.e01Task }}</p>

      <ol class="p3-milestones">
        <li v-for="m in COURSE_GOALS_K001.milestones" :key="m.version">
          <div class="p3-milestone-top">
            <strong>{{ m.version }}</strong>
            <span>{{ m.range }}</span>
          </div>
          <p>{{ m.desc }}</p>
        </li>
      </ol>

      <p class="p3-footnote">{{ COURSE_GOALS_K001.assessmentNote }}</p>
    </section>

    <section class="p3-card" aria-labelledby="k002-heading">
      <div class="p3-card-head">
        <div>
          <span class="p3-k-badge">K002</span>
          <h2 id="k002-heading">连接环境核对栏（1.2 SQL Server 与 SSMS）</h2>
        </div>
        <span class="p3-pill" :class="pendingCount === 0 ? 'is-ok' : 'is-pending'" data-testid="env-summary-badge">
          <CheckCircle2 v-if="pendingCount === 0" />
          <ClipboardCheck v-else />
          {{ pendingCount === 0 ? '已全部人工登记' : `${pendingCount} / ${ENV_CHECK_ITEMS.length} 项待验` }}
        </span>
      </div>

      <div class="p3-boundary-banner" role="note">
        <ShieldAlert />
        <span>
          <strong>无真实数据库连接：</strong>本栏仅用于课堂人工核对与状态登记，不测试网络、不保存账号密码或连接密钥，也不评分。未经目标机房实际运行留证前，不标注“SQL Server 实测”。
        </span>
      </div>

      <div class="p3-env-list">
        <article
          v-for="item in ENV_CHECK_ITEMS"
          :key="item.id"
          class="p3-env-row"
          :data-testid="'env-row-' + item.id"
        >
          <div class="p3-env-meta">
            <div>
              <strong>{{ item.label }}</strong>
              <small>{{ item.guidance }}</small>
            </div>
            <div class="p3-env-statuses" role="group" :aria-label="item.label + '核对状态'">
              <button
                v-for="st in statusOptions"
                :key="st"
                type="button"
                class="p3-chip-btn"
                :aria-pressed="envChecks[item.id].status === st"
                :disabled="disabled"
                :data-testid="`env-${item.id}-${st}`"
                @click="setStatus(item.id, st)"
              >
                {{ ENV_STATUS_LABELS[st] }}
              </button>
            </div>
          </div>

          <label class="p3-env-note-label" :for="'env-note-' + item.id">
            <span>人工核对备注</span>
            <input
              :id="'env-note-' + item.id"
              type="text"
              autocomplete="off"
              :disabled="disabled"
              :placeholder="item.placeholder"
              :value="envChecks[item.id].note"
              @focus="emit('focus-field', 'env-note-' + item.id)"
              @input="setNote(item.id, ($event.target as HTMLInputElement).value)"
            />
          </label>

          <p
            v-if="containsSensitiveCredential(envChecks[item.id].note)"
            class="p3-cred-warn"
            role="alert"
            :data-testid="'cred-warn-' + item.id"
          >
            <AlertTriangle />
            <span>检测到疑似账号/密码或密钥写法，请勿在本栏写入任何凭据。</span>
            <button type="button" class="link-btn" @click="clearNote(item.id)">清空此项</button>
          </p>
        </article>
      </div>
    </section>
  </div>
</template>
