<script setup lang="ts">
import { workStatus, type WorkRun } from '../lesson/workshop.ts'
defineProps<{ run: WorkRun; title: string }>()
</script>
<template>
  <article class="work-evidence">
    <div class="caption">{{ title }} · 第 {{ run.id }} 次 · {{ run.version }}</div>
    <p>预测　{{ run.prediction }}　/　{{ workStatus[run.result.status] }}</p>
    <pre>{{ run.sql }}</pre>
    <p v-if="run.result.message" class="error-text">{{ run.result.message }}</p>
    <p v-if="run.result.before">原价　{{ run.result.before.join('、') }} 元　回查　{{ run.result.after?.join('、') }} 元</p>
    <p v-if="run.result.affected !== null">影响 {{ run.result.affected }} 行</p>
    <div v-if="run.result.columns.length" class="query-results">
      <table>
        <thead><tr><th v-for="(head,i) in run.result.columns" :key="i">{{ head }}</th></tr></thead>
        <tbody><tr v-for="(row,i) in run.result.rows" :key="i"><td v-for="(v,j) in row" :key="j">{{ v ?? 'NULL' }}</td></tr></tbody>
      </table>
      <small v-if="run.result.clipped">结果已截取，最多 12 行、6 列，每格 100 字。</small>
    </div>
    <p v-if="run.result.crossCheck !== 'none'" class="small-text">第二份合成单据复核　{{ run.result.crossCheck === 'pass' ? '结果随订单和成交社正确变化' : '有差异，请重新核对计算方法' }}</p>
  </article>
</template>
