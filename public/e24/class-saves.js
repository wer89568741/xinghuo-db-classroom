// 本地卷存完整模拟状态。便携卷只保存课程规则、固定标识和数值，禁止外来脚本、路径和自由文本。
import { SaveManager } from '/core/save-manager.js'

const clone = data => JSON.parse(JSON.stringify(data))
const { S, R, toast } = UI24
const chapters = Chapters24
const mode = window.__AG11_E24_SESSION__.rehearsal ? 'rehearsal' : 'official'
const preferences = ['volume','voice','font','ai','autoStory','quiet']
const apps = ['pc','bin','ssms','mail','im','files','shop']
const phases = ['cover','goals','office','desk','end']
function assert(ok, msg = '存档与本次教学模拟不匹配。') {
  if (!ok) throw Error(msg)
}
function snapshot(state) {
  const copy = clone(state)
  for (const key of [...preferences,'seat','pending','channel','nextScript']) delete copy[key]
  if (copy.eventLog) copy.eventLog.pendingTriggers = []
  if (copy.meta) copy.meta.historicalDisk = []
  return copy
}
function capture() {
  Studio24.remember()
  const copy = snapshot(S)
  copy.permission = PermStepper24.snapshot()
  const {oeWidthPct,resultsSplitPct,resultsExpanded} = SSMSLayout24.getPrefs()
  copy.panes = {oeWidthPct,resultsSplitPct,resultsExpanded}
  return copy
}
function check(s, sid) {
  assert(s?.sid === sid && s.experimentId === sid && s.path === 'C' && s.envMode === 'simulation')
  assert(s.meta?.context?.round === sid && s.meta.experimentId === sid && s.meta.context.mode === 'simulation')
  assert(chapters.chapters.some(c => c.step === s.step) && s.sql.tabs.some(t => t.key === s.sql.active))
  assert(s.desk.stack.every(id => apps.includes(id)) && !s.pending)
  if (s.meta.actions === undefined) {
    // Legacy local copies predate the replay log. Only the local reader can supply them.
    assert(s.meta.engineKey === 'offline' && Array.isArray(s.meta.databases) && Array.isArray(s.meta.disk))
  } else chapters.validateMeta(s.meta)
}
function pack(s) {
  return {
    step:s.step, hero:s.hero, phase:s.phase, lab:chapters.pack(s.meta),
    stack:s.desk.stack.filter(id => apps.includes(id)), opened:s.desk.opened.filter(id => apps.includes(id)),
    tabs:s.sql.tabs.map(t => /^0[0-8]$/.test(t.script) ? t.script : ''),
    active:s.sql.tabs.findIndex(t => t.key === s.sql.active),
    database:s.meta.databases.findIndex(d => d.name === s.sql.db)
  }
}
function unpack(data, fresh) {
  const {step,hero,phase,lab,stack,opened,tabs,active,database} = data
  assert(Object.keys(data).length === 9 && phases.includes(phase) && ['chen','tang'].includes(hero))
  for (const list of [stack,opened]) {
    assert(Array.isArray(list) && list.length === new Set(list).size && list.every(id => apps.includes(id)))
  }
  assert(stack.every(id => opened.includes(id)))
  assert(Array.isArray(tabs) && tabs.length > 0 && tabs.length <= 100 && tabs.every(x => typeof x==='string' && (!x || /^0[0-8]$/.test(x))))
  assert(Number.isInteger(active) && active >= 0 && active < tabs.length)
  const s = chapters.unpack(lab, fresh(hero),step)
  assert(Number.isInteger(database) && database >= -1 && database < s.meta.databases.length)
  s.step = step
  s.phase = phase
  Object.assign(s.desk,{stack,opened})
  s.sql.tabs = tabs.map(script => ({...Studio24.fresh().tabs[0], script, name:LAB24[script]?.name || 'SQLQuery.sql'}))
  s.sql.active = s.sql.tabs[active].key
  s.sql.db = s.meta.databases[database]?.name || 'master'
  return snapshot(s)
}

export function createSaves({newState,replace}) {
  let manager, owner, restoring = false, lastResume = ''
  const report = err => toast('存档未更新 · ' + err.message,6000)
  function fresh(hero=S.hero, sid=S.sid, name=S.experimentName) {
    return newState('C',hero,'',{experimentId:sid,experimentName:name,envChosen:true})
  }
  function open(sid) {
    return new SaveManager({
      course:Course24.id + '/' + Course24.episode,
      scope:JSON.stringify([mode,sid]),
      bookmark:mode==='official' ? {course:Course24.id+'/'+Course24.episode,mode,id:sid} : undefined,
      validate:s => check(s,sid), pack, unpack:data => unpack(data,fresh)
    })
  }
  function checkReady() {
    assert(!R.paused,'请按 F8 继续授课后再操作。')
    assert(!R.starting && !Studio24.busy() && !restoring,'正在处理上一个操作，请稍后再试。')
  }
  function store() {
    assert(S.path === 'C' && owner === S.sid && manager, '请先选择教学模拟。')
    return manager
  }
  function put(m,s,kind,name) {
    return m.put(s,{kind,name,step:s.step,summary:chapters.summary(s)})
  }
  async function resume() {
    if (S.path !== 'C' || restoring || owner !== S.sid || R.starting) return
    const state = capture()
    const key = JSON.stringify(state)
    if (lastResume === key) return
    lastResume = key
    try { await put(store(),state,'resume','上次离开的现场') }
    catch(e) { if (lastResume === key) lastResume = ''; throw e }
  }
  async function restore(make, {chapter=false,copy=false,point=false}={}) {
    checkReady()
    const original = S.sid
    const m = copy ? null : store()
    restoring = true
    try {
      const next = await make(m)
      const target = copy ? open(next.sid) : m
      check(next,copy ? next.sid : original)
      const before = capture()
      const services = {hasAI:R.hasAI,hasVoice:R.hasVoice}
      if (copy) await target.list()
      else await put(m,before,'undo','撤销上次恢复')
      assert(original === S.sid && !R.paused && !Studio24.busy(),'课堂状态已变化，请重试。')
      const settings = Object.fromEntries(preferences.map(k => [k,S[k]]))
      const attach = state => Object.assign(state,settings,{
        seconds:S.seconds,timing:S.timing || state.phase==='desk' || state.phase==='office',
        pending:null,seat:copy?'':S.seat,experimentName:copy?state.experimentName:S.experimentName
      })
      try {
        replace(attach(next),chapter,point)
        Object.assign(R,services)
      } catch(e) {
        if (!copy) replace(attach(before))
        throw e
      }
      owner = S.sid
      manager = target
      lastResume = ''
      window.dispatchEvent(new Event('lesson-restored'))
      UI24.save({immediateServerSync:true})
      if (chapter) await put(target,capture(),'auto',point ? point.title : '第 '+S.step+' 幕开始').catch(report)
    } finally { restoring = false }
    await resume().catch(report)
  }
  function load(id) { return restore(m => m.get(id)) }
  async function chapter(step) {
    return restore(() => chapters.build(fresh(),step),{chapter:true})
  }
  return {
    get real(){return S.path !== 'C'}, get step(){return S.step},
    chapters:chapters.chapters, points:chapters.points,
    checkReady,chapter,load,
    local:state => state===S ? capture() : snapshot(state),
    async connect(next) {
      if (next.path !== 'C') { manager=null; owner=null; return next }
      const m = open(next.sid)
      manager=m; owner=next.sid; lastResume=''
      try {
        const rows=await m.list()
        const last=rows.find(row => row.kind==='resume' && !row.important)
        if (last) {
          const saved = await m.get(last.id)
          return Object.assign(next,saved,{experimentName:next.experimentName || saved.experimentName})
        }
      } catch(e) { report(e) }
      return next
    },
    changed(){ resume().catch(report) },
    operation(before,result) {
      R.failedOperation = !!(result.error || result.cancelled || result.unknown || result.mismatch)
      if (R.failedOperation) return
      const name = chapters.label(before,S.meta)
      if (name) put(store(),capture(),'auto',name).catch(report)
    },
    async copyChapter(step,id,name) {
      assert(S.path !== 'C' && id && id !== S.sid)
      UI24.save({immediateServerSync:true})
      return restore(() => chapters.build(fresh(S.hero,id,name),step),{chapter:true,copy:true})
    },
    replay:()=>chapter(S.step),
    point(id) {
      const point=chapters.points.find(p=>p.id===id)
      assert(point)
      return restore(()=>chapters.build(fresh(),point.step,id),{chapter:true,point})
    },
    async previous(){
      const m=store()
      const autos=(await m.list()).filter(row => row.kind==='auto' && !row.archived)
      if (!autos.length) return chapter(S.step)
      const latest=await m.get(autos[0].id)
      const same=latest.step===S.step && JSON.stringify(latest.meta.actions)===JSON.stringify(S.meta.actions)
      const failed=R.failedOperation || Studio24.tab()?.result?.error || R.dialog?.error
      return load(autos[same && !failed && autos.length>1 ? 1 : 0].id)
    },
    list:()=>store().list(),
    async save(name) { checkReady(); return put(store(),capture(),'manual',name) },
    update:(id,patch)=>store().update(id,patch),
    async exportFile(id) {
      const text=await store().exportFile(id)
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}))
      a.download='陆工休假的一天-第'+JSON.parse(text).data.step+'幕-教学模拟存档.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),10000)
    },
    async importFile(text){
      checkReady()
      const m=store(),s=await m.importFile(text)
      return put(m,s,'manual','导入副本 · 第 '+s.step+' 幕 · '+new Date().toLocaleTimeString())
    }
  }
}
