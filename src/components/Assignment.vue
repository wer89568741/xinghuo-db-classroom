<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft, BookOpenCheck, Download, FileText, Laptop, Printer } from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { delivery, instruction, labPlan, people, requirements } from '../lesson/course.ts'
import { evidenceText, personalPage, taskText } from '../lesson/personal.ts'
import { nextBrief } from '../lesson/state.ts'
import Portrait from './Portrait.vue'
import { saveText } from '../lesson/export.ts'
import checkSQL from '../../docs/课堂样板/第10次课-练习库核对.sql?raw'
import '../personal.css'

const c = useClassroom()
const brief = computed(() => nextBrief(c.receipts[0]))
const materials = ref(false)
const print = () => window.print()
</script>

<template>
  <article class="paper-view assignment">
    <header class="paper-nav">
      <button class="subtle" @click="c.go('office')"><ArrowLeft />第 9 次课 · 办公室</button>
      <div>
        <button class="subtle" @click="c.panel = 'workSource'"><BookOpenCheck />看依据</button>
        <button class="subtle" @click="saveText('第10次课-个人任务单.txt', taskText())"><Download />下载任务单</button>
        <button class="primary" @click="print"><Printer />打印</button>
      </div>
    </header>
    <div class="personal-intro">
      <div class="handoff">
        <Portrait :who="brief.who" /><strong>{{ people[brief.who].name }}</strong>{{ brief.text }}
      </div>
      <button class="secondary" aria-controls="personal-kit" :aria-expanded="materials" @click="materials = !materials">
        <Laptop />{{ materials ? '收起机房材料' : '机房材料' }}
      </button>
    </div>
    <section v-show="materials" id="personal-kit" aria-label="机房材料">
      <div>
        <h2>分发个人实验材料</h2>
        <p>分发任务单、环境核对脚本和一份空表。核对脚本只读查询，不改库。请在 SSMS 中仅对个人练习库运行。</p>
        <p>可用浏览器打开个人记录页，离开前导出记录。也可用空白文本表。个人结果随原实验报告提交，课堂端不收集个人记录。</p>
      </div>
      <div>
        <button class="primary" @click="saveText('第10次课-个人记录.html', personalPage())"><Download />下载个人记录页</button>
        <button class="secondary" @click="saveText('第10次课-空白记录表.txt', evidenceText())"><FileText />下载空白记录表</button>
        <button class="secondary" @click="saveText('第10次课-练习库核对.sql', checkSQL)"><Download />下载环境核对脚本</button>
      </div>
    </section>
    <section class="paper">
      <div class="caption">工单 04　个人实验　90 分钟</div>
      <h1>实验二　创建和管理数据库与表</h1>
      <p>{{ instruction }}</p>
      <p><strong>试运行需求　</strong>{{ requirements }}</p>
      <ol class="plan">
        <li v-for="[time, label, text] in labPlan" :key="time">
          <span>{{ time }} 分钟</span><strong>{{ label }}</strong><p>{{ text }}</p>
        </li>
      </ol>
      <h2>交付与复核</h2>
      <p>{{ delivery }}</p>
    </section>
  </article>
</template>
