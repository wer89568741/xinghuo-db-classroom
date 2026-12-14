<script setup lang="ts">
import { Check, CircleDashed, ChevronRight } from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { cases, sides } from '../lesson/course.ts'
import { currentRun } from '../lesson/state.ts'
import { readback, statusText } from '../lesson/feedback.ts'
const c = useClassroom()
</script>

<template>
  <div class="ledger">
    <div class="ledger-heading">
      <span>输入</span><span>无相应约束</span><span>有相应约束</span><span>复核</span>
    </div>
    <div v-for="(item,i) in cases" :key="item.id" class="ledger-row">
      <button class="jump-sample" @click="c.go('lab', i)">{{ item.input.replace('-', '−') }}<ChevronRight /></button>
      <div v-for="s in sides" :key="s">
        <button v-if="currentRun(c.ws.trials[i], s)" class="ledger-fact"
          @click="c.inspectRun(c.ws.trials[i].runs[s]!)">
          {{ statusText(c.ws.trials[i].runs[s]!) }} · {{ readback(item, c.ws.trials[i].runs[s]!) }}
          <small v-if="item.kind === 'order' && c.ws.trials[i].runs[s]?.result.actual">
            {{ c.ws.trials[i].runs[s]?.result.actual?.orphanCount }} 单无归属
          </small>
        </button>
        <span v-else>{{ c.ws.trials[i].runs[s] ? '已改稿' : '未执行' }}</span>
      </div>
      <span v-if="c.completed.includes(i)" class="matched" aria-label="已核对"><Check /></span>
      <span v-else title="待验证" aria-label="待验证"><CircleDashed /></span>
    </div>
  </div>
</template>
