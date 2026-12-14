<script lang="ts">
// 办公室与 IM 共用同一批预设。对方只聊自己的进度，不能读到另一台电脑上的内容。
export const peerPrompts = { progress: '你做到哪了？', compare: '咱俩对对思路？' } as const
export function peerNotes(who: Actor, lesson: Lesson, page: Step, context: string, sent = false) {
  if (who !== 'chen' && who !== 'tang') return
  const chen = who === 'chen'
  const pair = (progress: string, compare: string) => ({ progress, compare })
  if (sent && ['office', 'mail', 'slips', 'questions', 'delivery', 'review'].includes(page)) {
    return lesson === 1
      ? pair(chen ? '我正整理回信后的待办。仓库那边还得有人跟进。' : '我把还没证实的事单列了，等合作社和仓库回话。',
        '等回信的工夫，咱俩各挑一句，看看它是有凭据的事实，还是猜测。')
      : pair(chen ? '我在收拾交接记录，想把第一次卡住的位置也留上。' : '我在对脚本版本和回查记录，还没跟同桌碰过结果。',
        '咱们各说一处换台电脑才容易发现的问题，看看漏没漏。')
  }
  if (page === 'office' || page === 'mail') {
    return lesson === 1
      ? pair(chen ? '我刚坐下，正准备看岚姐的邮件。你找到工位了吧？' : '我刚认完工位，还没拆附件。待会儿一起对一下？',
        '先各自读一遍邮件，咱俩再说说今天到底要交什么。')
      : pair(chen ? '我刚到，准备先确认练习库。等会儿互换脚本？' : '我把空白记录表准备好了。今天换台电脑试试咱俩的脚本。',
        '咱们先各写一版。交换时谁都别提示，看看对方会卡在哪。')
  }
  if (page === 'connect') return pair('我在核对查询窗口连的是哪个实例，还得看一眼库名。', '我先看实例，再看目标库。你怎么确认连对了？')
  if (lesson === 1) {
    if (page === 'excel' || page === 'dbms') return pair(
      chen ? '我在拿两份台账对着看，同一个商品改名还挺麻烦。' : '我在对照两次保存的版本，看看有没有改动被盖掉。',
      '咱们都从同一份旧表改起，你改数量，我改品名，最后对一下。')
    if (['map', 'criteria', 'homework', 'review'].includes(page)) return pair(
      '我在列学期末要交的东西，想把怎么复跑也写进去。', '要是明天换个人接手，你觉得哪一步最容易说不清？')
    const compare = context === 'reship' ? '要补发的话，我想先问问仓库还有没有第二车。你会先问谁？'
      : context === 'complete' ? '我对“本车”两个字不放心。你觉得它够不够用来结单？'
      : context === 'verify' ? '我先问仓库发了几批。你打算找合作社确认什么？'
      : '我从发货登记往回找。你从接单纸条出发，咱俩看看能不能对上。'
    return pair(page === 'questions' ? '我正把要问的事分给合作社和仓库，回信还在打草稿。'
      : chen ? '我数完两张纸上的箱数了，还没想好怎么回。' : '我把两张单据并排放了，正在找能把它们对应起来的那一项。', compare)
  }
  if (page === 'build' && context.startsWith('predict-')) return pair(
    '我刚写下猜测，还没试。先别告诉我答案啊。', context === 'predict-stop'
      ? '要是被拦住，你打算用哪条记录证明？我想先记下试写前的行数。'
      : '要是能写进去，那张订单应该指向谁？跑完咱们对一遍。')
  if (page === 'schema' || page === 'build') return pair(
    chen ? '我在排三张表的写入顺序，还想换个顺序试试。' : '我刚把订单和客户之间的关系画出来，正准备对行数。',
    context === 'build-no' ? '我会回到第一张订单，找找写入那一刻 C1 在不在。你从哪儿查？'
      : context === 'build-yes' ? '除了比行数，我还想抽一张订单对客户号。你挑哪张？' : '我从订单往回找它依赖的表。你的第一步呢？')
  if (page === 'alter') return pair('我在整理 P1 改表前后的两份记录。', context === 'alter-no'
    ? '我想分开看两件事，列加上了没，旧行填上值了没。你呢？' : '我会把产地和原库存一起查出来。你还会对哪一项？')
  if (page === 'negative') return pair('我把售罄跟负库存拆成两次测试了，准备逐次对照。', context.startsWith('zero')
    ? '只试零能分出这两份表吗？我想再换个数。' : '我想在同一份起点上再试试零。你会选哪个边界？')
  if (page === 'owner') return pair('我正把第 5 单跟客户表对着看。', '我想把 C999 换成 C1 再试一遍。咱俩都从四单开始行吗？')
  return pair(chen ? '我在整理脚本，准备交给你跑，先忍住不提示。' : '我在记脚本版本，想把异库首跑和同库再跑分开看。',
    context === 'peer-no' ? '我准备对照两边的列名。行数一样，结构也一定一样吗？' : '你拿空库试我的脚本，我试你的。谁先卡住就记下第一处。')
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Send, Square, X } from '@lucide/vue'
import { people, type Actor } from '../lesson/course.ts'
import { CAST_ASSETS } from '../../work/antigravity/ag04/src/portraits.ts'
import { cast, type Lesson, type Step } from './outline.ts'

const props = defineProps<{ role:Actor; lesson:Lesson; page:Step; context:string; sent?:boolean; reduced?:boolean }>()
const emit=defineEmits<{ close:[]; talk:[role:Actor] }>()
const question = ref('')
const line = ref('')
const state = ref<'hint'|'preset'|'waiting'|'live'|'offline'|'blocked'|'stopped'>('hint')
const names = computed(() => cast[props.role])
const peer = computed(() => peerNotes(props.role, props.lesson, props.page, props.context, props.sent))
type Exchange = {question:string; answer:string}
let history: Exchange[] = []
let pending: AbortController | undefined
function stop() {
  pending?.abort()
  pending = undefined
  state.value = 'stopped'
  line.value = '已中断。可以换个问题，或回电脑继续。'
}
watch(() => [props.role, props.page, props.lesson, props.context, props.sent], () => {
  stop()
  line.value = question.value = ''
  state.value = 'hint'
  history = []
})
onBeforeUnmount(stop)

function askPeer(key: keyof typeof peerPrompts) {
  if (!peer.value || pending) return
  line.value = peer.value[key]
  state.value = 'preset'
  history = [...history.slice(-1), { question:peerPrompts[key], answer:line.value }]
}

const hint = computed(() => {
  const { role, lesson, page, context } = props
  if (role === 'chen' || role === 'tang') return role === 'chen' ? '我也在忙这张工单。要不要碰一下进度？' : '正好，我也想听听你是怎么想的。'
  if (role === 'lu') {
    if (page === 'connect') return '先看看查询窗口上方，你现在连的是哪一个实例、哪一个库？'
    if (page === 'office') return '先坐。点亮着的电脑看看今天要做什么，卡住了再叫我。'
    if (lesson === 1) {
      if (context === 'reship') return '先别急着减。你能在两张纸上找到同一个订单号吗？'
      if (context === 'complete') return '你再看一眼，“本车”和“整单”说的是一回事吗？'
      if (context === 'verify') return '想得稳。要是一个订单分两车送，你会让仓库多记什么？'
      if (page === 'excel' || page === 'dbms') return '两人从同一个旧版本改起，后保存的那份里还有前一个人的改动吗？'
      return '先把你亲眼看到的和你猜的分开。哪条记录能帮你核实？'
    }
    if (context === 'predict-stop') return '你们猜会拦住。那失败后订单表该有几行？跑完数一下。'
    if (context === 'predict-pass') return '你们猜能写入。先查 C1 在不在，再试写，看看订单表里有几行。'
    if (context === 'build-no') return '第一单指向 C1。写它的那一刻，客户表里找得到 C1 吗？'
    if (context === 'alter-no') return '列有了，老行就有值了吗？挑 P1 看看。'
    if (context === 'peer-no') return '你本机改过的那一步，同桌拿到的文件里也写了吗？'
    if (page === 'build' || page === 'schema') return '先画一条线，订单上的客户号要去哪里找？'
    if (page === 'peer') return '别只看行数。换台机器，看看新增的那一列还在不在。'
    if (page === 'alter') return '改表前先留下 P1 的记录。改完，你准备用哪几项跟它比？'
    if (page === 'owner') return '如果只数订单行数，能看出哪一单找不到客户吗？'
    if (page === 'negative') return '售罄和库存为负是两回事。把这两个输入分开试。'
    return '把自己的电脑想成一台空机器。脚本偷偷依赖了哪些已有的东西？'
  }
  if (page === 'office') return {
    xu:'欢迎加入研发一组。今天先弄清楚，哪些事能向合作社承诺。', su:'我负责找那些看起来正常、一试就出问题的情况。', zhou:'我刚跟桥头合作社通完电话。他们最怕货发错人。'
  }[role]
  return (lesson === 1 ? {
    xu:'要回合作社的电话了。哪句话你有把握说，哪句话还得问仓库？',
    su:'假如同一天有两个同名的收货人呢？你靠什么区分？', zhou:'要是补发错了，多出的运费该算谁的？',
  } : {
    xu:'你说可以交接了。哪份记录能证明同桌在新库里也跑通了？',
    su:'我会挑一个刚好合法的值和一个刚好越界的值，分开试。', zhou:'客户要追问第 5 单发给谁，你从哪儿查？',
  })[role]
})
// 仅在老师点名时接话，给下一位同事的是上一句公开台词，不带提问者的输入或历史。
const colleague = computed<Actor>(()=>props.role==='su'?'lu':props.lesson===1 && props.role!=='tang'?'tang':'su')
async function invite() {
  if (state.value!=='live') return
  const last = names.value[0]+'说：“'+line.value+'” 请从你的岗位接一句，换一个角度提示。'
  const to=colleague.value
  emit('talk',to)
  await nextTick()
  if(props.role!==to || pending) return
  question.value=last
  await ask()
}
async function ask() {
  const text = question.value.trim()
  if (!text || pending) return
  const controller = new AbortController()
  pending = controller
  state.value = 'waiting'
  question.value = ''
  const timer = window.setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch('/api/demo/ask', {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
      body: JSON.stringify({ role:props.role, lesson:props.lesson, page:props.page, context:props.context,
        question:text, history:history.slice(-2) }),
    })
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (pending !== controller) return
    if (!['live','offline','blocked'].includes(data.mode) || typeof data.answer !== 'string') throw new Error()
    state.value = data.mode
    line.value = data.answer
    if (data.mode === 'live') history = [...history.slice(-1), { question:text, answer:data.answer }]
  } catch {
    if (pending !== controller) return
    state.value = 'offline'
    line.value = '暂时连不上，先看这条课堂提示。' + hint.value
  } finally {
    window.clearTimeout(timer)
    if (pending === controller) pending = undefined
  }
}
</script>

<template>
  <section class="subtitle" role="dialog" :aria-label="names[0]+'的对话'" :data-mode="state">
    <div class="actor-art" :key="role" :class="{'is-still':reduced}">
      <img :src="CAST_ASSETS[role].portrait" :style="{objectPosition:'center '+CAST_ASSETS[role].eyeFocusY}" alt=""/>
    </div>
    <div class="speaker"><b>{{ names[1] }} · {{ names[0] }}</b>
      <small v-if="people[role].name !== names[0]">{{ people[role].name }}</small>
      <small class="mode">{{ {hint:'预设提示',preset:'预设接话',waiting:'思考中…',live:'DeepSeek',offline:'离线提示',blocked:'未发送',stopped:'已中断'}[state] }}</small>
      <button v-if="state==='live'" class="invite" @click="invite">请{{cast[colleague][0]}}接话</button>
      <button aria-label="结束对话" title="结束对话 (Esc)" @click="$emit('close')"><X /></button>
    </div>
    <p aria-live="polite">{{ state==='waiting' ? '让我想想…' : line || hint }}</p>
    <div v-if="peer && state!=='waiting'" class="peer-actions">
      <small>预设交流</small>
      <button v-for="(text,key) in peerPrompts" :key="key" :data-peer="key" @click="askPeer(key)">{{ text }}</button>
    </div>
    <form @submit.prevent="ask">
      <input :key="role" v-model="question" maxlength="180" type="text" autocomplete="off"
        :disabled="state==='waiting'" aria-label="向角色提问" placeholder="在线提问，仅问合成案例，请勿输入隐私或密钥" />
      <button v-if="state==='waiting'" type="button" class="halt" @click="stop"><Square />中断</button>
      <button v-else type="submit" :disabled="!question.trim()"><Send />{{ history.length ? '追问' : '提问' }}</button>
    </form>
  </section>
</template>

<style scoped>
.subtitle { --still:clamp(8em,16dvh,10.5em); position:absolute; bottom:2.6%; left:50%; z-index:12; transform:translateX(-50%); width:min(94%,72em); min-height:10em; padding:.87em 1.3em 1em calc(var(--still) + 1.45em); border-radius:.75em; box-shadow:0 .5em 3em #14243847; background:#fffefafc; font-size:clamp(15px,min(1.26vw,2.2dvh),25px); color:var(--ink) }
.actor-art { position:absolute; inset:0 auto 0 0; width:var(--still); overflow:hidden; border-radius:.75em 0 0 .75em; background:#e3ded6 }
.actor-art img { width:100%; height:100%; object-fit:cover; display:block }
.actor-art:not(.is-still) img { animation:reply-cut .22s ease-out }
@keyframes reply-cut { from {opacity:.45} }
.speaker,form,form button { display:flex; align-items:center; gap:.65em }
.speaker b { font-size:1.22em; color:var(--pine) }
.speaker small { color:#516372 }
.speaker .mode { margin-left:auto }
.speaker button { padding:.25em }
.speaker .invite { font-size:.9em; color:var(--pine); background:#e6f3ef; padding:.25em .6em }
.subtitle p { font-size:1.37em; font-weight:600; margin:.28em 0 .55em; line-height:1.4; overflow:auto; max-height:4.3em; overflow-wrap:anywhere }
.peer-actions { display:flex; align-items:center; flex-wrap:wrap; gap:.45em; margin-bottom:.55em; color:#53667b }
.peer-actions button { font-size:.95em; padding:.28em .64em; background:#e5f2ef; color:var(--pine) }
input { min-width:0; flex:1; padding:.56em .7em; border-radius:.48em; border:1px solid #c1ced4; background:#f3f6f7; outline-color:#00775b }
form button { background:var(--pine); color:white; padding:.56em 1.1em }
form .halt { background:#9b371d }
@media (max-width:760px),(max-height:510px) { .speaker small:not(.mode){display:none} .speaker b {font-size:1em} .subtitle { padding:.6em; min-height:0 } .actor-art {height:2.65em;width:2.65em;top:.55em;left:.65em;border-radius:50%} .speaker {padding-left:3.15em;min-height:2.65em;gap:.3em;flex-wrap:wrap} .subtitle p{font-size:1.12em} }
</style>
