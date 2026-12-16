// Game menu for courses exposing the save adapter. Only adapter data enters the UI.
const style = document.createElement('link');
style.rel = 'stylesheet';
style.href = '/styles/save-console.css';
document.head.append(style);

const labels = { manual:'手动', auto:'自动检查点', undo:'恢复前留档', resume:'自动续讲' };
const filters = { all:'最近', manual:'手动', auto:'自动', undo:'恢复前', important:'重要', archived:'已归档' };
const act = step => '第' + (['','一','二','三','四','五','六','七','八','九','十'][step] || Number(step)) + '幕';
const stamp = time => new Date(time).toLocaleString('zh-CN',{hour12:false});
export function saveMenu(base, api) {
  if (!api) return base;
  const actions = api.real ? [] : [
    { id:'save', label:'保存进度' },
    { id:'load', label:'读取存档' },
    { id:'previous', label:'返回上一个检查点' },
    { id:'replay', label:'重新演示本幕' },
  ];
  return [base[0], ...actions, {id:'progress',label:'章节选择',hint:api.real?'模拟演示':'按幕 / 步骤'},...base.slice(2)]
    .map((item,i) => ({...item, num:String(i+1).padStart(2,'0')}));
}

export function createSaveConsole(root, esc, getApi, close, select, toast, paused) {
  let busy = false, tab = 'all', rows = [], revision = 0;
  const btn = (cmd,text,key='',primary=false) =>
    `<button type="button" class="ag-esc-btn ${primary?'ag-esc-btn--primary':''}" data-sv="${cmd}" data-key="${esc(key)}">${esc(text)}</button>`;
  const panel = (title,hint,content,actions='') => `
    <section class="ag-esc-panel sv-panel">
      <header class="ag-esc-panel-header"><div>
        <h2 class="ag-esc-panel-title">${esc(title)}</h2>
        <p class="ag-esc-panel-subtitle">${esc(hint)}</p>
      </div>${actions}</header>
      <div class="sv-body">${content}</div>
    </section>`;
  const field = (name,cmd,key='') => `
    <div class="sv-field">
      <input name="save-name" aria-label="存档名称" maxlength="100" value="${esc(name)}" autocomplete="off" placeholder="输入存档名称">
      ${btn(cmd,cmd==='save'?'保存进度':'确定',key,true)}
      ${cmd==='rename'?btn('cancel','取消'):''}
    </div>`;
  function view(section, api, course) {
    if (!api) return '';
    const {real,step,chapters,points} = api;
    const current = chapters.find(c=>c.step===step);
    const title = act(step)+' · '+(current?.title||course.episodeTitle);
    if (section==='progress') {
      const cards = chapters.map(c=>`
        <button class="sv-chapter" type="button" data-sv="chapter" data-key="${Number(c.step)}" aria-current="${c.step===step?'step':'false'}">
          <strong><span>${act(c.step)}</span> ${esc(c.title)}</strong>
          <span class="sv-ready">已准备 · ${esc(c.ready)}</span>
          <span class="sv-action">${esc(c.action)}</span>
          <b>${real?'使用模拟环境演示本幕':'进入本幕'} →</b>
        </button>`).join('');
      return panel('章节选择',real?'进入独立模拟副本，原实验与连接配置保留。':'从本幕操作前开始。恢复前的现场可在「读取存档」中找回。',
        `<div class="sv-grid">${cards}</div>`,real||!points.length?'':btn('points','按实验步骤进入'));
    }
    if (real) return '';
    if (section==='points') return panel('实验步骤','选中一步，直接从该步完成后继续演示。',
      `<div class="sv-steps">${points.map(p=>btn('point',act(p.step)+'　'+p.title,p.id)).join('')}</div>`,btn('chapters','章节选择'));
    if (section==='save') return panel('保存进度',course.episodeTitle+(course.isRehearsal?' · 独立预演':' · 正式授课'),
      `<div class="sv-compose"><h3>${esc(title)}</h3><label>存档名称</label>
        ${field(title.slice(0,100),'save')}
        <p>每次保存都会新建一份手动存档。同名存档会分别保留。</p></div>`);
    if (section==='load') return panel('读取存档',course.episodeTitle+(course.isRehearsal?' · 独立预演':' · 正式授课'),
      `<div class="sv-tabs">${Object.entries(filters).map(([k,v])=>btn('tab',v,k)).join('')}</div>
       <div class="sv-list">正在读取存档…</div>`,
      `${btn('import','导入副本')}<input type="file" class="sv-import" hidden>`);
    return '';
  }

  function display() {
    const list = root.querySelector('.sv-list');
    if (!list) return;
    root.querySelectorAll('.sv-tabs [data-key]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.key===tab)));
    list.innerHTML = rows.filter(r=>tab==='archived' ? r.archived : !r.archived && (
      tab==='all' || (tab==='important' ? r.important : tab==='auto' ? r.kind!=='manual' : r.kind===tab)
    )).map(r=>`<article data-entry="${esc(r.id)}">
      <div class="sv-info">
        <div class="sv-meta">${esc(labels[r.kind]||'手动')} · ${act(r.step)}　${esc(stamp(r.time))}</div>
        <strong>${r.important?'★ ':''}${esc(r.name)}</strong>
        <p>${esc(r.summary)}</p>
      </div>
      ${btn('load','继续使用',r.id,true)}
      <div class="sv-tools">
        ${btn('edit','重命名',r.id)}
        ${btn('important',r.important?'取消重要':'标记重要',r.id)}
        ${btn('archive',r.archived?'取消归档':'归档',r.id)}
        ${btn('export','导出',r.id)}
      </div>
    </article>`).join('') || '<p>这里暂时没有存档。可用「保存进度」新建，或从其他电脑导入副本。</p>';
  }
  async function refresh() {
    const token = ++revision;
    const list = root.querySelector('.sv-list');
    if (!list) return;
    try {
      const entries = await getApi().list();
      if (token!==revision || !list.isConnected) return;
      rows = entries;
      display();
      return true;
    } catch (error) {
      if (list.isConnected && token===revision) list.textContent = error.message || '读档失败，请重新打开列表。';
    }
  }
  function focusName() {
    const input = root.querySelector('[name="save-name"]');
    input?.focus();
    input?.select();
  }
  function afterRender(section) {
    if (section==='load') refresh();
    if (section==='save') focusName();
  }
  async function run(cmd,key,file) {
    if (busy) return;
    const api = getApi();
    if (!api || (api.real && cmd!=='chapter')) return toast('当前环境已变化，请重新打开控制台。');
    const row = rows.find(r=>r.id===key);
    const input = root.querySelector('[name="save-name"]');
    busy = true;
    root.classList.add('sv-busy');
    try {
      if (cmd==='points') return select('points');
      if (cmd==='chapters') return select('progress');
      if (cmd==='tab') {
        tab=key;
        root.querySelector('.sv-body').scrollTop=0;
        return display();
      }
      if (cmd==='cancel') return display();
      if (cmd==='edit') {
        display();
        const slot = [...root.querySelectorAll('[data-entry]')].find(el=>el.dataset.entry===key);
        slot.querySelector('.sv-tools').innerHTML = field(row.name,'rename',key);
        return focusName();
      }
      if (cmd==='import') return root.querySelector('.sv-import').click();
      if (cmd==='export') { await api.exportFile(key); return toast('已导出模拟存档。自编内容与个人设置只保留在本机。'); }
      if (cmd==='read-file') {
        if (file.size>4*1024*1024) throw new Error('文件过大，请选择 4 MB 以内的模拟存档。');
        await api.importFile(await file.text());
        tab='manual';
        const body = root.querySelector('.sv-body');
        if (body) body.scrollTop=0;
        if (await refresh()) toast('已导入独立副本。点击「继续使用」即可读取。');
        return;
      }
      if (cmd==='save'||cmd==='rename') {
        const name = input.value.trim();
        if (!name) { focusName(); throw new Error('请输入存档名称。'); }
        if (cmd==='save') {
          await api.save(name);
          tab='manual';
          if (root.classList.contains('is-open')) {
            select('load');
            toast('进度已保存。按 Esc 继续授课。');
          }
          return;
        }
        await api.update(key,{name});
        return await refresh();
      }
      if (cmd==='important'||cmd==='archive') {
        await api.update(key,cmd==='archive'?{archived:!row.archived}:{important:!row.important});
        return await refresh();
      }
      if (paused()) throw new Error('请先按 F8 解除定格，再恢复课堂。');
      switch(cmd) {
        case 'previous': await api.previous(); break;
        case 'replay': await api.replay(); break;
        case 'load': await api.load(key); break;
        case 'chapter': await api.chapter(Number(key)); break;
        case 'point': await api.point(key); break;
        default: return;
      }
      close();
    } catch (error) {
      toast(error.message || '未能完成操作，请重试。');
    } finally {
      root.classList.remove('sv-busy');
      busy = false;
    }
  }
  function change(e) {
    if (!e.target.matches('.sv-import')) return;
    const file = e.target.files?.[0];
    e.target.value='';
    if (file) run('read-file',null,file);
  }
  root.addEventListener('change',change);
  return {
    view, afterRender, run,
    reset(){ tab='all'; rows=[]; revision++; },
    get busy(){ return busy; },
  };
}
