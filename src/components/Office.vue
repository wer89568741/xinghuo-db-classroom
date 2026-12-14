<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowRight, Check, ChevronLeft, ChevronsRight, FileCheck2, IdCard, Monitor, Play, SkipForward, UserRound } from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { intro, people, type Hero, type Actor } from '../lesson/course.ts'
import Portrait from './Portrait.vue'
import LiveOffice from './e01/LiveOffice.vue'

const c = useClassroom()
const preview = ref<Hero>('chen')
const current = computed(() => c.ws.hero ?? preview.value)
const line = computed(() => intro[c.ws.line] ?? null)
const speaker = computed(() => c.talking && line.value ? line.value.who : current.value)
const heroes: Hero[] = ['chen', 'tang']
const staff: Actor[] = ['lu', 'su', 'xu', 'chen', 'tang', 'zhou']
const setEl = ref<HTMLElement>()
const scale = ref(1)
let ro: ResizeObserver | undefined

onMounted(() => {
  const update = () => {
    const w = setEl.value?.clientWidth ?? 1280
    if (w > 0) scale.value = w / 1280
  }
  update()
  ro = new ResizeObserver(update)
  if (setEl.value) ro.observe(setEl.value)
})
onBeforeUnmount(() => ro?.disconnect())
function activate(who: Actor) {
  if (!c.ws.hero && (who === 'chen' || who === 'tang')) preview.value = who
  else if (c.ws.hero === who) c.enter()
  else if (who === 'xu' && c.ws.briefDone) c.go('report')
  else c.showPerson(who)
}
function badge(who: Actor) {
  if (!c.ws.hero) {
    if (who === 'chen' || who === 'tang') return people[who].seat + ' 桌 · ' + people[who].name
  } else if (c.talking && speaker.value === who) return people[who].name
  else if (!c.talking) {
    if (who === 'xu' && c.completed.length === 5) return '向许岚汇报'
    if (who === c.ws.hero && c.completed.length < 5) return c.ws.serial ? '继续实验' : '打开电脑'
  }
  return c.showNames ? people[who].name : ''
}
</script>

<template>
  <section class="office-view" :class="{ entering: c.moving, 'hero-b': current === 'tang' }" aria-label="研发一组办公室">
    <div class="office-stage">
      <div ref="setEl" class="office-set">
        <div class="office-live-scale" :style="{ transform: `scale(${scale})` }">
          <LiveOffice
            class="office-live-canvas"
            :hero="current"
            :scene-key="c.group + '-office'"
            :active="!c.moving"
            :paused="c.paused || c.switching || c.loading || c.committing"
            :reduced="c.reduced"
            :show-names="c.showNames"
            :attachment-opened="false"
            @enter="c.enter()"
          />
        </div>
        <button v-for="who in staff" :key="who" :class="['hotspot', 'seat-' + who, {
          featured: !c.ws.hero ? who === current : (c.talking ? speaker === who : c.completed.length === 5 ? who === 'xu' : who === c.ws.hero),
        }]" :aria-label="people[who].name + (who === c.ws.hero ? '的电脑' : '的工位')" @click="activate(who)">
          <span v-if="who === 'zhou'" class="zhou-visitor-chip">
            <Portrait who="zhou" />
            <span>老周来电</span>
          </span>
          <span class="seat-tag" :class="{ shown: badge(who) }">
            <span v-if="!c.ws.hero && who === preview" class="seat-check"><Check /></span>
            <Monitor v-else-if="who === c.ws.hero && !c.talking && c.completed.length < 5" />
            <span v-else-if="c.talking && speaker === who" class="speech-bits"><i></i><i></i><i></i></span>
            {{ badge(who) || people[who].name }}
          </span>
        </button>
      </div>
      <button v-if="c.moving" class="skip-camera secondary" @click="c.enter(true)"><SkipForward />跳过转场</button>
    </div>

    <section v-if="!c.ws.hero" class="tray choose-tray" aria-label="选择本班主角">
      <div class="tray-copy">
        <div class="caption"><IdCard />研发一组</div>
        <h1>今天，你是谁？</h1>
        <p>全班选择一位实习生，另一位将成为你的邻座。</p>
      </div>
      <div class="choices">
        <button v-for="h in heroes" :key="h" class="role-choice" :aria-pressed="preview === h" @click="preview = h">
          <Portrait :who="h" />
          <span>{{ people[h].name }}<small>{{ people[h].seat }} 桌</small></span>
          <i><Check v-if="preview === h" /></i>
        </button>
      </div>
      <div class="start-choices">
        <button class="primary large" @click="c.choose(preview)">开始上课<ArrowRight /></button>
        <button class="link-btn" @click="c.choose(preview, true)"><ChevronsRight />直达 SQL 工位</button>
      </div>
    </section>
    <section v-else-if="c.talking && line" class="tray dialogue" aria-label="工单 04 开场">
      <Portrait :who="line.who" />
      <div class="dialogue-content" aria-live="polite">
        <div class="speaker"><strong>{{ people[line.who].name }}</strong>
          <span>{{ c.ws.hero === line.who ? '我' : line.who === 'chen' || line.who === 'tang' ? '邻座' : people[line.who].job }}</span>
          <small>工单 04</small>
          <span class="line-dots" :aria-label="(c.ws.line + 1) + ' / 4'"><i v-for="(_, i) in intro" :key="i" :class="{ on: c.ws.line === i }"></i></span>
          <button class="link-btn test-sheet" @click="c.panel = 'checklist'"><FileCheck2 />测试清单</button>
        </div>
        <p>{{ line.text }}</p>
      </div>
      <div class="story-actions">
        <button class="icon-btn" title="上一句" aria-label="上一句" :disabled="!c.ws.line" @click="c.previous"><ChevronLeft /></button>
        <button class="primary large" @click="c.advanceIntro">
          {{ c.ws.line === intro.length - 1 ? '打开电脑' : '下一句' }}<ArrowRight />
        </button>
        <button class="link-btn" @click="c.enter(true)"><SkipForward />跳过剧情</button>
      </div>
    </section>
    <section v-else class="tray return-tray">
      <div class="station-logo"><Monitor /></div>
      <div class="tray-copy">
        <div class="caption"><UserRound />{{ people[current].name }}的工位</div>
        <h1>工单 04 · 库存与订单</h1>
        <p>已核对 {{ c.completed.length }} / 5 组实验，{{ c.ws.serial ? '工作现场已保留。' : '打开自己的电脑开始验证。' }}</p>
      </div>
      <div class="return-actions">
        <button class="secondary" @click="c.go('report')"><FileCheck2 />向许岚汇报</button>
        <button class="primary large" @click="c.enter()"><Play />{{ c.ws.serial ? '继续实验' : '打开电脑' }}</button>
      </div>
    </section>
  </section>
</template>
