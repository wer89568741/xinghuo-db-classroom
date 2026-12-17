// SQL Server 本机文件适配器（AG12 + AG14-B）。
// 仅在获准的 SQL Server 默认备份目录（及最多 1 层获准独立实验空间子目录）内执行真实磁盘扫描，
// 严格执行路径收口（realpath/resolve），绝不枚举任意宿主机目录，绝不删除/重命名/移动真实备份文件。
import {lstatSync,realpathSync,readdirSync,mkdirSync} from 'node:fs'
import {win32 as path} from 'node:path'
import './core.js'
import {canonicalizeSpaceId,extractSpaceRootFromFileName} from './env-ownership.mjs'
const C=globalThis.X24
const {assert}=C

export const READ_ONLY_ERROR='真实备份文件已进入只读保护，不能在此删除、重命名或移动。'
export const SYSTEM_DB_NAMES=new Set(['master','model','msdb','tempdb','resource','distribution'])
export const CLASSROOM_BACKUP_RE=/^(?:XiangNong_Lab(?:_(?:0[2-9]|[1-9]\d{1,3}))?|XN24_01|XN24_S[1-9]\d{0,3})(?:[._-][A-Za-z0-9._\-\u4e00-\u9fff]{1,64})?\.(?:bak|trn)$/i
export const QA_LEFTOVER_RE=/^XH24_T[A-F0-9]+/i
export const SPACE_SUBDIR_RE=/^(?:XiangNong_Lab_(?:0[2-9]|[1-9]\d{1,3})|XN24_S[1-9]\d{0,3})$/i

const clean=p=>path.normalize(String(p||'')).replace(/\\+$/,'').toLowerCase()
const ensureSlash=p=>path.normalize(String(p||'')+'\\')

function directory(p){
  assert(typeof p==='string'&&/^[a-z]:\\/i.test(p)&&!/[<>:"|?*\r\n]/.test(p.slice(2))&&
    !p.split('\\').some(part=>part==='..'||/[ .]$/.test(part)),
    '未获得有效的本机课堂目录。请检查实例默认设置或切换教学模拟。')
  return ensureSlash(p)
}

const problem=code=>({
  ENOENT:'找不到该备份文件（文件已缺失或被移走，无法用于还原）。',
  EACCES:'当前账号缺少备份目录读取权限，请检查目录权限。',
  EPERM:'当前账号缺少备份目录读取权限，请检查目录权限。',
  LINK:'不支持链接、重定向目录或非普通文件。',
  EMPTY:'文件为空，不能用作还原介质。'
}[code]||'无法读取该课堂文件，请核对路径与目录权限。')

const STATUS_LABELS={
  ok:'正常',
  missing:'文件缺失',
  moved:'文件已移走',
  permission_denied:'权限不足',
  history_incomplete:'历史不完整'
}

export function statusLabelOf(status){
  return STATUS_LABELS[status]||'状态未知'
}

// 数据库及系统报错可能带本机登录名或磁盘路径。保留外层编号、批次与行号，不回传这些细节。
export function classroomMessage(message,number){
  const value=String(message||'本机服务未返回详细信息。')
  if(Number(number)===18456||/login failed|登录失败|无法打开登录所请求|用户 .+ 没有执行此操作的权限/i.test(value)){
    return '当前身份未能通过 SQL Server 登录或授权检查。请核对本机实例和课堂权限。'
  }
  if(/\\|[a-z]:\/|file:\/\/|(?:server|data source|user id)\s*=/i.test(value)){
    if(/access is denied|拒绝访问|权限|permission|(?:error|错误)\s*5\b/i.test(value))return '当前账号缺少备份目录读取权限，请检查目录权限。'
    if(/找不到|不存在|not found|cannot find|(?:error|错误)\s*[23]\b/i.test(value))return '找不到指定的课堂目录或介质。请刷新文件清单并确认原文件仍在。'
    if(/已存在|already exists/i.test(value))return '检测到同名文件或数据库。请保留原件，停止本轮操作。'
    return '未能完成本机操作。请核对实例、课堂目录及文件权限，刷新后确认实际状态。'
  }
  return value
}

export function isClassroomBackupName(filename,{qa=false,root='',knownFiles=null}={}){
  if(typeof filename!=='string'||!filename||path.basename(filename)!==filename)return false
  if(/[<>:"|?*\\/\r\n]/.test(filename))return false
  const ext=path.extname(filename).toLowerCase()
  if(ext!=='.bak'&&ext!=='.trn')return false
  const stem=filename.slice(0,-ext.length)
  const lowerStem=stem.toLowerCase()
  for(const sysDb of SYSTEM_DB_NAMES){
    if(lowerStem===sysDb||lowerStem.startsWith(sysDb+'_')||lowerStem.startsWith(sysDb+'-')||lowerStem.startsWith(sysDb+'.'))return false
  }
  // QA runs share a host directory with teachers. Only this exact run can supply media.
  if(qa && /^XH24_T[A-F0-9]{12}$/i.test(root) && !QA_LEFTOVER_RE.test(filename))return false
  if(QA_LEFTOVER_RE.test(filename)){
    if(!qa||!root||!QA_LEFTOVER_RE.test(root))return false
    return new RegExp('^'+root+'(?:[._-][A-Za-z0-9._-]{1,64})?\\.(?:bak|trn)$','i').test(filename)
  }
  if(CLASSROOM_BACKUP_RE.test(filename))return true
  if(root&&new RegExp('^'+root.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:[._-][A-Za-z0-9._\\-\\u4e00-\\u9fff]{1,64})?\\.(?:bak|trn)$','i').test(filename))return true
  if(knownFiles&&knownFiles.has(filename.toLowerCase()))return true
  return false
}

function inferSpaceId(filename,mountSpaceId=''){
  if(mountSpaceId&&SPACE_SUBDIR_RE.test(mountSpaceId))return canonicalizeSpaceId(mountSpaceId)||mountSpaceId
  const extracted=extractSpaceRootFromFileName(filename)
  if(extracted)return extracted
  return 'default'
}

export function buildFileDiagnostics(entry={}){
  const historyState=entry.historyState||'file_without_complete_history'
  const fileStatus=entry.status||entry.fileStatus||'ok'
  const chainVerified=Boolean(entry.chainVerified||entry.chainStatus==='chain_verified'||historyState==='chain_verified')
  const isMissing=fileStatus==='missing'||fileStatus==='moved'||fileStatus==='permission_denied'||historyState==='history_without_file'
  const isOrphan=historyState==='file_without_complete_history'
  let preRestoreWarning=''
  if(fileStatus==='permission_denied'){
    preRestoreWarning='当前账号缺少读取该备份文件的目录权限，无法用于还原。'
  }else if(isMissing){
    preRestoreWarning='磁盘上找不到该备份文件（已缺失或被移走），无法用于还原。'
  }else if(isOrphan&&!chainVerified){
    preRestoreWarning='该备份文件在当前实例的 msdb 备份历史中缺少完整记录（不代表文件损坏，但还原前须先执行备份头与恢复链校验）。'
  }else if(!chainVerified&&(historyState==='prior_round'||historyState==='native_ssms')){
    preRestoreWarning='该备份来自先前实验或原生 SSMS，还原前需核验完整恢复链与目标库冲突。'
  }
  return {
    historyState,
    fileStatus,
    statusLabel:entry.statusLabel||statusLabelOf(fileStatus),
    chainStatus:entry.chainStatus||(isMissing?'missing_file':chainVerified?'chain_verified':'unverified'),
    chainVerified,
    needsPreRestoreCheck:Boolean(isMissing||!chainVerified),
    preRestoreWarning,
    sourceMode:entry.sourceMode||entry.source||'real_disk'
  }
}

export function filterFilesByScope(rawItems=[],{scope='current_run',experimentId=null,spaceId='default'}={}){
  const list=Array.isArray(rawItems)?rawItems:[]
  const normalizedScope=scope==='all'?'all':'current_run'
  const normalizedItems=list.map(item=>{
    const isCurrentRun=typeof item?.isCurrentRun==='boolean'
      ?item.isCurrentRun
      :(item?.runScope==='current_run'||item?.historyState==='current_round')
    return {
      ...item,
      isCurrentRun,
      runScope:isCurrentRun?'current_run':'historical'
    }
  })
  const currentRunItems=normalizedItems.filter(item=>item.isCurrentRun===true)
  const totalCount=normalizedItems.length
  const currentRunCount=currentRunItems.length
  const historicalCount=totalCount-currentRunCount
  const filteredToCurrentRun=normalizedScope==='current_run'
  const items=filteredToCurrentRun?currentRunItems:normalizedItems

  let honestFilterNotice=''
  if(filteredToCurrentRun&&currentRunCount===0&&historicalCount>0){
    honestFilterNotice=`当前处于本轮实验文件视图，已隐藏 ${historicalCount} 个历史实验文件（并非物理目录为空）。`
  }else if(filteredToCurrentRun&&totalCount===0){
    honestFilterNotice='当前仅显示本次实验产生的文件，本轮尚未生成备份文件。'
  }else if(filteredToCurrentRun&&historicalCount>0){
    honestFilterNotice=`当前仅显示本次实验产生的 ${currentRunCount} 个文件（已隐藏 ${historicalCount} 个历史实验文件）。`
  }else if(filteredToCurrentRun){
    honestFilterNotice=`当前仅显示本次实验产生的 ${currentRunCount} 个文件。`
  }else{
    honestFilterNotice=`当前显示全部 ${totalCount} 个文件（本轮 ${currentRunCount} 个，历史 ${historicalCount} 个）。`
  }

  return {
    scope:normalizedScope,
    filteredToCurrentRun,
    currentRunCount,
    historicalCount,
    totalCount,
    items,
    experimentId:experimentId||null,
    spaceId:spaceId||'default',
    honestFilterNotice
  }
}

function fileTypeLabel(ext){
  return ext==='.trn'?'事务日志备份 (.trn)':'数据库备份 (.bak)'
}

function fail(code){
  const status=(code==='EACCES'||code==='EPERM'||code==='LINK')?'permission_denied':code==='EMPTY'?'history_incomplete':'missing'
  return {code,status,error:problem(code)}
}

const host={lstatSync,realpathSync,readdirSync,mkdirSync}

export function attributes(file,io=host){
  try{
    const info=io.lstatSync(file)
    if(info.isSymbolicLink()||!info.isFile()||(info.nlink!=null&&info.nlink>1)||clean(io.realpathSync(file))!==clean(file))return fail('LINK')
    if(!info.size)return {...fail('EMPTY'),bytes:0,modified:C.clock(info.mtime,true),mtimeMs:info.mtimeMs}
    return {bytes:info.size,modified:C.clock(info.mtime,true),mtimeMs:info.mtimeMs}
  }catch(e){return fail(e.code)}
}

function directoryCheck(dir,io){
  try{
    const st=io.lstatSync(dir)
    if(st.isSymbolicLink?.()||!st.isDirectory()||clean(io.realpathSync(dir))!==clean(dir)){
      return {status:'permission_denied',error:problem('LINK')}
    }
  }catch(e){
    const code=e?.code
    const status=(code==='EACCES'||code==='EPERM')?'permission_denied':'missing'
    return {status,error:problem(code)}
  }
  return {status:'ok',error:''}
}

function directoryIssue(dir,io){
  return directoryCheck(dir,io).error
}

function isStrictlyInside(targetPhysical,rootPhysical,io){
  const resolvedRoot=clean(path.resolve(rootPhysical))
  const resolvedTarget=clean(path.resolve(targetPhysical))
  if(resolvedTarget!==resolvedRoot&&!resolvedTarget.startsWith(resolvedRoot+'\\'))return false
  try{
    const realRoot=clean(io.realpathSync(rootPhysical))
    const realTarget=clean(io.realpathSync(targetPhysical))
    if(realTarget!==realRoot&&!realTarget.startsWith(realRoot+'\\'))return false
  }catch{
    // 若目标文件尚不存在（例如新建或缺失探测），至少确保其父目录 realpath 在授权根内
    try{
      const realRoot=clean(io.realpathSync(rootPhysical))
      const realParent=clean(io.realpathSync(path.dirname(targetPhysical)))
      if(realParent!==realRoot&&!realParent.startsWith(realRoot+'\\'))return false
    }catch{return false}
  }
  return true
}

export function localFiles(info,{extra=process.env.E24_BACKUP_DIR,display,io=host,qa=false,spaceId='default',root='',subdirs=[],sourceMode='real_disk'}={}){
  const backups=[...new Set([info.backupDir,extra].filter(Boolean).map(directory))]
  assert(backups.length,'请配置本机实例的默认备份目录。')
  const map=(id,raw)=>{
    const physical=directory(raw)
    const alias=display?.[id]||(/\\(?:Users|Documents and Settings)\\/i.test(physical)?'V:\\星火实训\\'+id+'\\':physical)
    return {id,physical,visible:directory(alias)}
  }
  const data=map('data',info.dataDir),log=map('log',info.logDir)
  const baseMedia=backups.map((p,i)=>map('backup-'+i,p))

  // 收集授权根及最多 1 层合法独立实验空间子目录（XN24_S*）
  const internalMounts=[]
  for(const d of baseMedia){
    const chk=directoryCheck(d.physical,io)
    const leafLabel=path.basename(d.visible.slice(0,-1))||d.visible
    internalMounts.push({
      id:d.id,path:d.visible,physical:d.physical,rootPhysical:d.physical,
      label:leafLabel,readOnly:true,error:chk.error,status:chk.status,isSubdir:false,spaceId:'default'
    })
    const seenSub=new Set()
    const addSub=sub=>{
      if(!sub||!SPACE_SUBDIR_RE.test(sub))return
      const key=sub.toLowerCase()
      if(seenSub.has(key))return
      seenSub.add(key)
      const subPhys=ensureSlash(path.join(d.physical,sub))
      const subVis=ensureSlash(d.visible+sub)
      const subChk=directoryCheck(subPhys,io)
      if(subChk.status==='ok'&&!isStrictlyInside(subPhys,d.physical,io))return
      if(subChk.status!=='ok'&&!subdirs.some(s=>s.toLowerCase()===key))return
      const canonicalSub=canonicalizeSpaceId(sub)||sub
      internalMounts.push({
        id:`${d.id}/${canonicalSub}`,path:subVis,parentPath:d.visible,physical:subPhys,rootPhysical:d.physical,
        label:canonicalSub,readOnly:true,error:subChk.error,status:subChk.status,isSubdir:true,spaceId:canonicalSub
      })
    }
    for(const s of subdirs)addSub(s)
    if(chk.status==='ok'&&typeof io.readdirSync==='function'){
      try{
        const entries=io.readdirSync(d.physical)
        for(const entry of entries){
          const name=typeof entry==='string'?entry:entry?.name
          if(!name||!SPACE_SUBDIR_RE.test(name))continue
          try{
            const st=io.lstatSync(path.join(d.physical,name))
            if(st.isDirectory()&&!st.isSymbolicLink?.())addSub(name)
          }catch{}
        }
      }catch{}
    }
  }

  const paths={data:data.visible,log:log.visible,backup:baseMedia.map(d=>d.visible)}
  const mounts=internalMounts.map(({id,path:p,parentPath,label,readOnly,error,status})=>({
    id,path:p,...(parentPath?{parentPath}:{}),label,readOnly,error,status
  }))

  function findMountByVisibleDir(dirPath){
    const target=clean(dirPath)
    return internalMounts.find(d=>clean(d.path)===target)
  }

  function findMountByPhysicalDir(dirPath){
    const target=clean(dirPath)
    return internalMounts.find(d=>clean(d.physical)===target)
  }

  function locate(m,file,kind){
    const mount=findMountByVisibleDir(path.dirname(file))
    assert(mount,'没有该课堂目录。')
    const leaf=path.basename(file)
    assert(leaf&&leaf===file.slice(file.lastIndexOf('\\')+1)&&!/[<>:"|?*\\/\r\n]/.test(leaf),'文件名格式无效。')
    const activeRoot=m?.root||root
    const ext=kind==='L'?'.trn':'.bak'
    const matchesActive=activeRoot&&new RegExp('^'+activeRoot.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:_[A-Za-z0-9_-]{1,36})?\\'+ext+'$','i').test(leaf)
    assert(matchesActive||C.courseFile(m,file,kind),'只允许访问本轮课堂介质。')
    const physical=mount.physical+leaf
    assert(isStrictlyInside(physical,mount.rootPhysical,io),'目标路径超出获准目录范围。')
    return physical
  }

  function locateRead(m,displayFile){
    assert(typeof displayFile==='string'&&displayFile.trim(),'请提供有效的课堂备份路径。')
    const normalized=path.normalize(displayFile)
    const dir=path.dirname(normalized)
    const leaf=path.basename(normalized)
    const mount=findMountByVisibleDir(dir)
    assert(mount,'只允许访问获准的课堂备份目录。')
    const knownFiles=new Set((m?.history||[]).map(h=>path.basename(String(h.file||'')).toLowerCase()).filter(Boolean))
    assert(isClassroomBackupName(leaf,{qa,root:m?.root||root,knownFiles}),'该文件不属于受识别的课堂备份介质。')
    const physical=mount.physical+leaf
    assert(isStrictlyInside(physical,mount.rootPhysical,io),'目标路径超出获准目录范围，已拒绝访问。')
    return {physical,mount,leaf,displayFile:mount.path+leaf}
  }

  function project(m,physical,kind,{knownClassroomDb=false}={}){
    if(typeof physical!=='string'||!physical)return undefined
    const norm=path.normalize(physical)
    const dir=path.dirname(norm)
    const leaf=path.basename(norm)
    const mount=findMountByPhysicalDir(dir)
    if(!mount||!leaf)return undefined
    const ext=path.extname(leaf).toLowerCase()
    if(kind==='L'&&ext!=='.trn')return undefined
    if((kind==='D'||kind==='I')&&ext!=='.bak')return undefined
    if(ext!=='.bak'&&ext!=='.trn')return undefined
    if(!qa&&QA_LEFTOVER_RE.test(leaf))return undefined
    const knownFiles=knownClassroomDb?new Set([leaf.toLowerCase()]):null
    if(!isClassroomBackupName(leaf,{qa,root:m?.root||root,knownFiles}))return undefined
    return mount.path+leaf
  }

  function inventory(m){
    const history=Array.isArray(m?.history)?m.history:[]
    const activeRoot=m?.root||root
    const isFixture=Boolean(m?.mockFixture||sourceMode==='mock_fixture')
    const diskSource=isFixture?'mock_fixture':sourceMode
    const historyByFile=new Map()
    const knownBasenames=new Set()
    for(const h of history){
      if(!h?.file)continue
      const key=h.file.toLowerCase()
      if(!historyByFile.has(key))historyByFile.set(key,[])
      historyByFile.get(key).push(h)
      knownBasenames.add(path.basename(h.file).toLowerCase())
    }

    const diskMap=new Map()

    // 1. 真实磁盘扫描：逐个获准目录读取实际文件，绝不依赖 m.history 反向决定存在性
    for(const mount of internalMounts){
      if(mount.status!=='ok')continue
      if(typeof io.readdirSync!=='function')continue
      let rawEntries
      try{
        rawEntries=io.readdirSync(mount.physical)
      }catch(e){
        if(e?.code==='EACCES'||e?.code==='EPERM'){
          mount.status='permission_denied'
          mount.error=problem(e.code)
        }
        continue
      }
      for(const rawEntry of rawEntries){
        const name=typeof rawEntry==='string'?rawEntry:rawEntry?.name
        if(!name||!isClassroomBackupName(name,{qa,root:activeRoot,knownFiles:knownBasenames}))continue
        const physical=mount.physical+name
        const displayFile=mount.path+name
        const key=displayFile.toLowerCase()
        if(!isStrictlyInside(physical,mount.rootPhysical,io))continue
        const attr=attributes(physical,io)
        // 跳过目录或符号链接，防止目录伪装 .bak 或路径逃逸
        if(attr.code==='LINK')continue
        const histList=historyByFile.get(key)||[]
        const ext=path.extname(name).toLowerCase()
        const chainVerified=histList.some(h=>h.chainStatus==='chain_verified'||h.historyState==='chain_verified')
        let status='ok'
        let error=''
        let historyState='file_without_complete_history'
        if(attr.code==='EACCES'||attr.code==='EPERM'){
          status='permission_denied'
          error=attr.error
          historyState=histList.length?'history_without_file':'file_without_complete_history'
        }else if(attr.code==='ENOENT'){
          status='missing'
          error=attr.error
          historyState='history_without_file'
        }else if(attr.code==='EMPTY'){
          status='history_incomplete'
          error=attr.error
          historyState='file_without_complete_history'
        }else if(histList.length>0){
          status='ok'
          error=''
          historyState=chainVerified?'chain_verified':(histList[0].historyState||'native_ssms')
        }else{
          status='history_incomplete'
          error=''
          historyState='file_without_complete_history'
        }
        const firstHist=histList[0]
        const backupType=firstHist?.type||(ext==='.trn'?'L':'')
        const isCurrentRun=histList.some(h=>h.isCurrentRun===true||h.historyState==='current_round')
        const entrySpaceId=inferSpaceId(name,mount.spaceId)
        const baseEntry={
          id:displayFile,
          file:displayFile,
          name,
          dir:mount.path,
          mountId:mount.id,
          ext,
          fileType:fileTypeLabel(ext),
          bytes:Number.isFinite(attr.bytes)?attr.bytes:null,
          modified:attr.modified||'',
          mtimeMs:Number.isFinite(attr.mtimeMs)?attr.mtimeMs:null,
          attributes:isFixture?'只读 · 离线夹具备份文件':'只读 · 真实备份文件',
          readOnly:true,
          source:diskSource,
          sourceMode:diskSource,
          status,
          fileStatus:status,
          statusLabel:statusLabelOf(status),
          error,
          historyState,
          historyIds:histList.map(h=>String(h.id)),
          backupSetId:firstHist?String(firstHist.id):'',
          databaseName:firstHist?.databaseName||'',
          backupType,
          chainVerified,
          chainStatus:chainVerified?'chain_verified':(status==='missing'||status==='moved'||status==='permission_denied'?'missing_file':'unverified'),
          isCurrentRun,
          runScope:isCurrentRun?'current_run':'historical',
          experimentId:firstHist?.experimentId||m?.experimentId||null,
          spaceId:entrySpaceId
        }
        baseEntry.diagnostics=buildFileDiagnostics(baseEntry)
        diskMap.set(key,baseEntry)
      }
    }

    // 2. 全外连接（Full Outer Join）：补齐仅在 msdb 历史中存在但磁盘已缺失/无权的记录
    for(const [key,histList] of historyByFile){
      if(diskMap.has(key))continue
      const firstHist=histList[0]
      const displayFile=firstHist.file
      const name=path.basename(displayFile)
      const dir=ensureSlash(path.dirname(displayFile))
      const ext=path.extname(name).toLowerCase()==='.trn'?'.trn':'.bak'
      const mount=findMountByVisibleDir(dir)
      let status='missing'
      let error=problem('ENOENT')
      let bytes=null,modified='',mtimeMs=null
      if(!mount){
        status='moved'
        error='备份文件已缺失或被移走，无法用于还原。'
      }else if(mount.status==='permission_denied'){
        status='permission_denied'
        error=mount.error||problem('EACCES')
      }else{
        const attr=attributes(mount.physical+name,io)
        if(attr.code==='EACCES'||attr.code==='EPERM'){
          status='permission_denied'
          error=attr.error
        }else if(Number.isFinite(attr.bytes)&&!attr.error){
          // 极少数情况：readdirSync 不可用但 lstatSync 可读
          status='ok'
          error=''
          bytes=attr.bytes;modified=attr.modified;mtimeMs=attr.mtimeMs
        }else{
          status='missing'
          error=problem('ENOENT')
        }
      }
      const isCurrentRun=histList.some(h=>h.isCurrentRun===true||h.historyState==='current_round')
      const msdbEntry={
        id:displayFile,
        file:displayFile,
        name,
        dir,
        mountId:mount?.id||'backup-0',
        ext,
        fileType:fileTypeLabel(ext),
        bytes,
        modified,
        mtimeMs,
        attributes:isFixture?'只读 · 离线夹具备份文件':'只读 · 真实备份文件',
        readOnly:true,
        source:status==='ok'?diskSource:'msdb_only',
        sourceMode:status==='ok'?diskSource:'msdb_only',
        status,
        fileStatus:status,
        statusLabel:statusLabelOf(status),
        error,
        historyState:status==='ok'?(firstHist.historyState||'native_ssms'):'history_without_file',
        historyIds:histList.map(h=>String(h.id)),
        backupSetId:String(firstHist.id||''),
        databaseName:firstHist.databaseName||activeRoot||'',
        backupType:firstHist.type||(ext==='.trn'?'L':''),
        chainVerified:false,
        chainStatus:status==='ok'?'unverified':'missing_file',
        isCurrentRun,
        runScope:isCurrentRun?'current_run':'historical',
        experimentId:firstHist.experimentId||m?.experimentId||null,
        spaceId:inferSpaceId(name,mount?.spaceId)
      }
      msdbEntry.diagnostics=buildFileDiagnostics(msdbEntry)
      diskMap.set(key,msdbEntry)
    }

    return [...diskMap.values()].sort((a,b)=>a.dir.localeCompare(b.dir,'zh-CN')||a.name.localeCompare(b.name,'zh-CN',{numeric:true}))
  }

  function buildFolderTreeNodes(){
    const nodes=new Map()
    for(const m of mounts){
      let parent='home'
      for(const part of m.path.split('\\').filter(Boolean)){
        const drive=parent==='home'
        const id=(drive?'':parent)+part+'\\'
        if(!nodes.has(id)){
          nodes.set(id,{
            id,
            name:drive?`本地磁盘 (${part})`:part,
            parent,
            kind:drive?'drive':'folder',
            type:'文件夹',
            dir:true,
            readOnly:true,
            mount:id===m.path?m:null
          })
        }else if(id===m.path){
          nodes.get(id).mount=m
        }
        parent=id
      }
    }
    return [...nodes.values()]
  }

  function listDirectory(m,requestedPath='',opts={}){
    const nodes=buildFolderTreeNodes()
    const disk=Array.isArray(m?.disk)?m.disk:inventory(m)
    const scope=opts?.scope==='all'?'all':'current_run'
    const expId=opts?.experimentId??m?.experimentId??null
    const spId=opts?.spaceId||m?.spaceId||spaceId||'default'
    const raw=String(requestedPath||'').trim()
    if(!raw||raw==='home'){
      const summary=filterFilesByScope(disk,{scope,experimentId:expId,spaceId:spId})
      return {
        mounts,
        currentPath:'home',
        folders:nodes.filter(n=>n.parent==='home'),
        files:[],
        items:[],
        scope:summary.scope,
        filteredToCurrentRun:summary.filteredToCurrentRun,
        currentRunCount:summary.currentRunCount,
        historicalCount:summary.historicalCount,
        totalCount:summary.totalCount,
        experimentId:summary.experimentId,
        spaceId:summary.spaceId,
        honestFilterNotice:summary.honestFilterNotice,
        readOnly:true
      }
    }
    const normalized=ensureSlash(raw)
    const currentNode=nodes.find(n=>clean(n.id)===clean(normalized))
    assert(currentNode,'找不到此位置。此电脑只显示已获准的课堂目录。')
    const folders=nodes.filter(n=>n.parent===currentNode.id)
    const dirFiles=currentNode.mount?disk.filter(f=>clean(f.dir)===clean(currentNode.id)):[]
    const filtered=filterFilesByScope(dirFiles,{scope,experimentId:expId,spaceId:spId})
    return {
      mounts,
      currentPath:currentNode.id,
      folders,
      files:filtered.items,
      items:filtered.items,
      scope:filtered.scope,
      filteredToCurrentRun:filtered.filteredToCurrentRun,
      currentRunCount:filtered.currentRunCount,
      historicalCount:filtered.historicalCount,
      totalCount:filtered.totalCount,
      experimentId:filtered.experimentId,
      spaceId:filtered.spaceId,
      honestFilterNotice:filtered.honestFilterNotice,
      readOnly:true
    }
  }

  function fileProperties(m,requestedFile){
    assert(typeof requestedFile==='string'&&requestedFile.trim(),'请指定要查看属性的课堂文件。')
    const disk=Array.isArray(m?.disk)?m.disk:inventory(m)
    const targetKey=path.normalize(requestedFile).toLowerCase()
    const entry=disk.find(f=>f.file.toLowerCase()===targetKey||f.id.toLowerCase()===targetKey)
    assert(entry,'找不到该课堂文件，或该路径不在获准目录内。')
    const relatedHistory=(m?.history||[]).filter(h=>h.file&&h.file.toLowerCase()===entry.file.toLowerCase())
    return {
      entry,
      history:relatedHistory,
      readOnlyNote:READ_ONLY_ERROR
    }
  }

  function assertNew(file){
    assert(!directoryIssue(path.dirname(file),io),'目标目录不可用或无权限，未写入。')
    try{io.lstatSync(file)}catch(e){if(e.code==='ENOENT')return;throw Error(problem(e.code))}
    throw Error('同名物理文件已存在，已停止。请保留原文件。')
  }

  function ensureSpaceSubdir(sub){
    assert(SPACE_SUBDIR_RE.test(String(sub||'')),'独立实验空间目录名无效。')
    const primary=baseMedia[0]
    assert(primary&&!directoryIssue(primary.physical,io),'主备份目录不可用或无权限。')
    const subPhys=ensureSlash(path.join(primary.physical,sub))
    if(typeof io.mkdirSync==='function'){
      try{io.mkdirSync(subPhys,{recursive:false})}catch(e){if(e?.code!=='EEXIST')throw Error(problem(e?.code))}
    }
    assert(isStrictlyInside(subPhys,primary.physical,io),'子目录路径异常，已停止。')
    return {physical:subPhys,visible:ensureSlash(primary.visible+sub)}
  }

  function targetFiles(m,target,checkNew=false){
    assert(C.suffixes.some(s=>m.root+s===target),'目标库不在本轮范围内。')
    const pair=[data.physical+target+'.mdf',log.physical+target+'_log.ldf']
    if(checkNew)pair.forEach(assertNew)
    return pair
  }

  function showFile(p){
    if(!p)return ''
    const d=[data,log].find(d=>p.startsWith(d.physical))
    return d?d.visible+path.basename(p):'（非默认目录）'
  }

  // 入站命令只接收目录编号、单个文件名或已登记的备份集 ID。物理文件永远由后端生成。
  function resolve(m,r){
    if(['delete','rename','move'].includes(r?.op)){
      throw Error(READ_ONLY_ERROR)
    }
    if(r.op==='backup'){
      const d=internalMounts.find(x=>x.id===r.location?.id)
      assert(d&&typeof r.location.name==='string'&&path.basename(r.location.name)===r.location.name,'请选择获准的目录和文件名。')
      const file=d.path+r.location.name
      C.fileCheck(m,{file,kind:r.kind})
      return {...r,file}
    }
    if(r.op==='restore'){
      const target=r.target
      assert(C.suffixes.slice(1).some(s=>m.root+s===target),'只允许还原到指定新库。')
      const rawDevices=Array.isArray(r.deviceFiles)&&r.deviceFiles.length
        ?r.deviceFiles
        :(Array.isArray(r.devices)&&r.devices.length?r.devices:null)
      const locDevices=Array.isArray(r.deviceLocations)&&r.deviceLocations.length
        ?r.deviceLocations.map(loc=>{
          const d=internalMounts.find(x=>x.id===loc?.id)
          assert(d,'备份目录未获准访问。')
          return locateRead(m,d.path+loc.name).displayFile
        })
        :[]
      const devices=rawDevices
        ?rawDevices.map(f=>locateRead(m,f).displayFile)
        :[...(r.deviceIds||[]).map(id=>C.backupAt(m,id)?.file).filter(Boolean),...locDevices]
      const files=C.targets(m,target)
      assert(r.outputs?.length===2&&files.every((v,i)=>r.outputs[i].id===(i?'log':'data')&&r.outputs[i].name===path.basename(v)),
        '数据或日志文件名与新目标不符。')
      return {...r,files,devices}
    }
    return r
  }

  return {
    paths,mounts,locate,locateRead,project,inventory,listDirectory,fileProperties,
    resolve,assertNew,ensureSpaceSubdir,targetFiles,showFile
  }
}
