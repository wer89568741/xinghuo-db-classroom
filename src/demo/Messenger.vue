<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { Forward, Send, Square, Trash2, UsersRound } from '@lucide/vue'
import Portrait from '../components/Portrait.vue'
import type { Actor, Hero } from '../lesson/course.ts'
import { isSensitiveE01Text } from '../lesson/e01.ts'
import { cast, outline, type Step } from './outline.ts'
import { peerNotes, peerPrompts } from './Conversation.vue'

const props = defineProps<{ lesson: 1 | 10; page: Step; context: string; active: boolean; hero: Hero; sent?: boolean }>()
const contacts = computed(() => (['xu', 'lu', 'su', 'chen', 'tang', 'zhou'] as Actor[]).filter(who => who !== props.hero))
const role = ref<Actor>(props.lesson === 1 ? 'xu' : 'lu')
const topic = computed(() => outline[props.lesson].find(([id]) => id === props.page)?.[1] ?? '湘农鲜达')
const draft = ref('')
const log = ref<HTMLElement>()
const editor = ref<HTMLInputElement>()
const inviting = ref(false)
const pending = shallowRef<AbortController>()
type Turn = { question: string; answer: string; from?: Actor; preset?: boolean }
const threads = ref<Partial<Record<Actor, Turn[]>>>({})
const turns = computed(() => threads.value[role.value] ?? [])
const last = computed(() => turns.value.at(-1))
const peer = computed(() => peerNotes(role.value, props.lesson, props.page, props.context, props.sent))
const status = ref<'hint' | 'preset' | 'waiting' | 'live' | 'offline' | 'blocked' | 'stopped'>('hint')
const notice = ref('')
const label = { hint: '预设提示', preset: '预设接话', waiting: '正在回复…', live: 'DeepSeek', offline: '离线提示', blocked: '未发送', stopped: '已中断' }

// 只依赖课堂公布的任务和选择。联系人无权读取窗口内容、邮件草稿或其他会话。
const hint = computed(() => {
  const { lesson, page, context } = props
  if (role.value === 'chen' || role.value === 'tang') return role.value === 'chen' ? '我也在跟这个项目。咱俩碰一下进度？' : '来得正好，我也想跟你对对思路。'
  if (page === 'mail' || page === 'office') return ({
    xu: '我把任务发到工作邮箱了。先看附件，拿不准的地方再来问我。',
    lu: '先读一遍工单。哪一步不好验证，咱们就从哪儿拆。',
    su: '先看任务要求，等会儿咱们挑个容易出错的例子试试。',
    zhou: '桥头合作社还等着答复。你们看过任务，有业务问题随时问我。',
  })[role.value]
  if (role.value === 'lu') {
    if (page === 'connect') return '在 SSMS 里先核对实例和目标库。连得上，和连对了，是两回事。'
    if (page === 'excel' || page === 'dbms') return '两个人从同一个旧版本改起。第二次保存后，先改的那一处还在吗？'
    const clues: Record<string, string> = {
      reship: '要补发的话，先用哪条证据确认这两张纸说的是同一单？',
      complete: '“本车已发完”指的是一辆车，还是整张订单？',
      verify: '分两车送的话，除了订单号，还要用什么区分这两次发货？',
      'predict-stop': '先记下“外键会拦住”的猜测。试写前后，各数一次订单行数。',
      'predict-pass': '先记下“能写入”的猜测。先查 C1，试写后再查订单表。',
      'build-no': '先查客户表。第一张订单写入时，它引用的 C1 在不在？',
      'alter-no': '产地列有了，原来的 P1 那行也有值了吗？',
      'peer-no': '行数对得上，还得比一下两台机器上新增的产地列。',
    }
    if (Object.hasOwn(clues, context)) return clues[context]
    if (page === 'negative') return '库存刚好为零和库存为负，分开试一次，记得回查。'
    if (page === 'owner') return '别光数订单。第 5 单的客户号，在客户表里能找到吗？'
    if (page === 'peer') return '让同桌从另一份空库开始，记录第一次卡住的地方。'
    if (page === 'alter') return '改表前把 P1 的库存记下来，改完再比一次。'
    return lesson === 1 ? '先说一件单据能证明的事，再说一件还得找人核实的事。' : '先画出订单与客户的关系，再决定从哪张表开始。'
  }
  return (lesson === 1 ? {
    xu: '给合作社回信时，哪些能确定，哪些还要仓库确认？',
    su: '假如同一天同一个人订了两次冰糖橙，你会怎么区分？',
    zhou: '仓库只说这一车发完了。合作社想知道的是整单还要不要等。',
  } : {
    xu: '同桌拿到脚本，能自己从空库跑一遍吗？交接时给我看回查记录。',
    su: '对照时只改一个条件，先记下预期，再看原始反馈和回查。',
    zhou: '订单里写的客户号，仓库拿它能找到收货人吗？',
  })[role.value]
})

function bottom() {
  void nextTick(() => { if (log.value) log.value.scrollTop = log.value.scrollHeight })
}
function interrupt() {
  inviting.value = false
  if (!pending.value) return
  pending.value.abort()
  pending.value = undefined
  status.value = 'stopped'
  notice.value = '回复已停止，可以重新提问。'
  bottom()
}
function select(who: Actor) {
  interrupt()
  role.value = who
  draft.value = notice.value = ''
  status.value = last.value?.preset ? 'preset' : last.value ? 'live' : 'hint'
  bottom()
}
function clear() {
  threads.value = {}
  select(role.value)
}
watch(() => [props.lesson, props.hero], ([lesson, hero], [oldLesson, oldHero]) => {
  if (lesson === oldLesson && hero === oldHero) return
  role.value = lesson === 1 ? 'xu' : 'lu'
  clear()
})
watch(() => [props.page, props.context, props.sent], () => {
  interrupt()
  notice.value = ''
  status.value = last.value?.preset ? 'preset' : last.value ? 'live' : 'hint'
  bottom()
})
watch(() => props.active, active => {
  if (active) bottom()
  else interrupt()
}, { flush: 'sync' })
onMounted(() => window.addEventListener('blur', interrupt))
onBeforeUnmount(() => {
  window.removeEventListener('blur', interrupt)
  interrupt()
})

function askPeer(key: keyof typeof peerPrompts) {
  if (!props.active || !peer.value || pending.value) return
  inviting.value = false
  notice.value = ''
  status.value = 'preset'
  threads.value[role.value] = [...turns.value.slice(-11), {
    question: peerPrompts[key], answer: peer.value[key], preset: true,
  }]
  bottom()
}

// 点名只转述上句公开回复。切换联系人本身不发请求，离线、拦截和中断均不写入历史。
function invite(who: Actor) {
  if (!props.active || !last.value || pending.value) return
  const from = role.value
  const quote = last.value.answer
  select(who)
  void ask(from, quote)
}
async function ask(from?: Actor, quote?: string) {
  const question = from ? cast[from][0] + '说：“' + quote + '” 请从你的岗位接一句。' : draft.value.trim()
  if (!props.active || pending.value || !question) return
  draft.value = ''
  inviting.value = false
  const text = question.normalize('NFKC').replace(/\s/g, '')
  if (isSensitiveE01Text(text) || /学号|姓名|手机号|身份证|成绩|批改|真实订单|住址|密码|密钥|口令|账号|令牌|@|(?:\d[-.]?){6}/.test(text)) {
    status.value = 'blocked'
    notice.value = '请只问合成案例，去掉私人信息和凭据。'
    bottom()
    return
  }
  const current = role.value
  const controller = new AbortController()
  pending.value = controller
  status.value = 'waiting'
  notice.value = ''
  bottom()
  const timer = window.setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch('/api/demo/ask', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({
        role: current, lesson: props.lesson, page: props.page, context: props.context, question,
        history: from ? [] : turns.value.slice(-2).map(({ question, answer }) => ({ question, answer })),
      }),
    })
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (pending.value !== controller) return
    if (controller.signal.aborted || !['live', 'offline', 'blocked'].includes(data.mode) || typeof data.answer !== 'string') throw new Error()
    status.value = data.mode
    if (data.mode === 'live') {
      threads.value[current] = [...turns.value.slice(-11), { question, answer: data.answer, from }]
    } else notice.value = data.answer
  } catch {
    if (pending.value !== controller) return
    status.value = 'offline'
    notice.value = '暂时连不上。' + hint.value
  } finally {
    window.clearTimeout(timer)
    if (pending.value === controller) {
      pending.value = undefined
      bottom()
      void nextTick(() => { if (props.active) editor.value?.focus({ preventScroll: true }) })
    }
  }
}
</script>

<template>
  <section class="messenger" aria-label="星火即时通讯" :data-mode="status" :data-speaker="role">
    <div class="im-layout">
      <nav class="im-roster" aria-label="联系人">
        <div class="im-group"><UsersRound />研发一组</div>
        <button v-for="who in contacts" :key="who" :data-contact="who" :aria-pressed="role === who"
          :aria-label="cast[who][1] + ' ' + cast[who][0]" @click="select(who)">
          <Portrait :who="who"/>
          <span>{{ cast[who][0] }}<small>{{ cast[who][1] }}</small></span>
        </button>
      </nav>
      <div class="im-thread">
        <div class="im-heading">
          <div><strong>{{ cast[role][0] }}</strong> {{ cast[role][1] }}<small>第 {{ lesson }} 课　{{ topic }}</small></div>
          <button aria-label="清空对话" title="清空本次任务的所有对话" @click="clear"><Trash2 />清空</button>
        </div>
        <div ref="log" class="im-log" role="log" aria-label="对话记录" aria-live="polite">
          <div class="im-line">
            <Portrait :who="role"/>
            <div><small>预设提示</small><div class="im-bubble">{{ hint }}</div></div>
          </div>
          <template v-for="(turn, i) in turns" :key="i">
            <div class="im-line im-mine">
              <Portrait :who="hero"/>
              <div class="im-bubble">{{ turn.from ? '请接着' + cast[turn.from][0] + '的话说说你的看法。' : turn.question }}</div>
            </div>
            <div class="im-line">
              <Portrait :who="role"/>
              <div><small>{{ cast[role][0] }} · {{ turn.preset ? '预设接话' : 'DeepSeek' }}</small><div class="im-bubble">{{ turn.answer }}</div></div>
            </div>
          </template>
          <div v-if="status === 'live'" class="im-invite">
            <button :aria-expanded="inviting" @click="inviting = !inviting; bottom()"><Forward />{{ inviting ? '取消点名' : '请同事接话' }}</button>
            <div v-if="inviting">
              <small>只转述上面这一句回复</small>
              <button v-for="who in contacts.filter(w => w !== role)" :key="who" :aria-label="'请' + cast[who][0] + '接话'" @click="invite(who)">{{ cast[who][0] }}</button>
            </div>
          </div>
          <div v-else-if="pending || notice" class="im-notice" role="status"><b>{{ label[status] }}</b> {{ notice }}</div>
        </div>
        <form class="im-compose" @submit.prevent="ask()">
          <div v-if="peer && !pending" class="im-local">
            <small>预设交流</small>
            <button v-for="(text,key) in peerPrompts" :key="key" type="button" :data-peer="key" @click="askPeer(key)">{{ text }}</button>
          </div>
          <input ref="editor" v-model="draft" aria-label="向同事提问" autocomplete="off" :disabled="!!pending"
            :placeholder="last ? '继续追问' + cast[role][0] + '…' : '发消息给' + cast[role][0] + '…'" maxlength="180" />
          <small>在线仅问合成案例，勿填隐私或凭据</small>
          <button v-if="pending" class="im-stop" type="button" @click="interrupt"><Square />中断</button>
          <button v-else class="im-send" type="submit" :disabled="!draft.trim() || !active"><Send />{{ last ? '追问' : '发送' }}</button>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.messenger { container: im / inline-size; width:100%; height:100%; min-height:0; min-width:0; flex:1; overflow:hidden; background:#f4f6f9; color:#20314b; font-family:"Microsoft YaHei UI","Microsoft YaHei",sans-serif; line-height:1.45 }
.im-layout { height:100%; display:grid; grid-template-columns:clamp(158px,25%,235px) minmax(0,1fr); font-size:clamp(15px,2.1cqw,23px); text-align:left; --edge:#d6e0eb; --quiet:#53667b }
.messenger button { display:inline-flex; align-items:center; justify-content:center; gap:.35em; color:inherit; background:transparent; border:0; padding:.34em .58em; font:inherit; cursor:pointer; border-radius:5px; white-space:nowrap }
.messenger button:focus-visible { outline:2px solid #246cbc; outline-offset:-2px }
.messenger button:disabled { opacity:.52; cursor:default }
.messenger button:not(:disabled):hover { color:#12477e; background:#e2ebf7 }
.messenger svg { width:1.05em; height:1.05em; flex:none }
.messenger small { display:block; color:var(--quiet); font-size:max(12px,.8em); line-height:1.5; font-weight:400 }
.messenger .portrait { display:block; width:2.25em; height:2.25em; border-radius:7px; overflow:hidden; flex:none; background:#e2ecf6 }
.messenger .portrait :deep(img) { width:100%; height:100%; display:block; object-fit:cover; object-position:center 18% }
.im-roster, .im-log { overflow:auto; overscroll-behavior:contain; scrollbar-width:thin }
.im-roster { background:#ebf0f6; border-right:1px solid var(--edge); padding:.4em }
.im-group { display:flex; align-items:center; gap:.5em; padding:.65em; color:var(--quiet); font-size:.9em }
.im-roster button { width:100%; justify-content:flex-start; gap:.68em; padding:.72em .62em; text-align:left; font-weight:600 }
.im-roster button[aria-pressed=true] { background:#cfdef1; color:#15385f }
.im-thread { min-height:0; display:grid; grid-template-rows:auto minmax(0,1fr) auto }
.im-heading { display:flex; align-items:center; justify-content:space-between; gap:.4em; padding:.56em .9em; border-bottom:1px solid var(--edge); background:#fbfcfe }
.im-heading strong { font-size:1.12em; margin-right:.32em }
.im-heading button, .im-invite button { font-size:.86em; color:#295b8c }
.im-log { padding:.9em; user-select:text; background:#f4f6f9 }
.im-line { display:flex; align-items:flex-start; gap:.62em; margin-bottom:.9em }
.im-line > div { max-width:82%; min-width:0 }
.im-line small { margin-bottom:.2em }
.im-bubble { position:relative; width:fit-content; padding:.48em .78em; border-radius:7px; background:white; box-shadow:0 1px 2px #28446714; overflow-wrap:anywhere; line-height:1.58 }
.im-bubble::before { content:""; position:absolute; top:.7em; left:-.23em; width:.54em; height:.54em; background:inherit; transform:rotate(45deg) }
.im-mine { flex-direction:row-reverse }
.im-mine .im-bubble { background:#b9efcc }
.im-mine .im-bubble::before { left:auto; right:-.23em }
.im-invite { margin:-.62em 0 0 2.55em }
.im-invite small { padding-left:.6em }
.im-notice { padding:.42em; text-align:center; font-size:.9em; color:#53667b }
.im-compose { background:white; display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:.3em .5em; padding:.48em .84em .62em; border-top:1px solid var(--edge) }
.im-compose:focus-within { border-top-color:#3981be }
.im-compose input { grid-column:1/-1; font:inherit; color:inherit; background:transparent; padding:.2em 0; min-width:0; border:0; outline:none; width:100%; user-select:text }
.im-compose button, .im-compose button:not(:disabled):hover { padding:.34em .95em; background:#117357; color:white; font-weight:600 }
.im-compose button.im-stop { background:#a04130 }
.im-compose button:not(:disabled):hover { filter:brightness(.9) }
.im-compose .im-local { grid-column:1/-1; display:flex; flex-wrap:wrap; align-items:center; gap:.36em; margin-bottom:.2em }
.im-compose .im-local button { padding:.38em .56em; font-size:.88em; font-weight:500; background:#e3eef9; color:#245685 }
@container im (max-width:590px) {
  .im-layout { grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr) }
  .im-roster { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); padding:4px; border:0; border-bottom:1px solid var(--edge) }
  .im-roster button { flex-direction:column; justify-content:center; gap:2px; font-size:14px; padding:4px 0 }
  .im-roster small, .im-group { display:none }
  .im-roster .portrait { width:29px; height:29px }
  .im-heading, .im-compose { padding:.38em .68em }
  .im-log { padding:.75em .56em }
  .im-line > div { max-width:calc(100% - 3em) }
}
</style>
