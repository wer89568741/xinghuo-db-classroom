// AG14-B 真实实验空间命名、归属核验、永久保护规则与清理计划引擎（纯离线可测、零外部依赖）。
// 安全红线：
//   1. REAL_DELETE_ENABLED 强制锁定为 false，不可由任意 API / 查询参数 / 开关开启。
//   2. 永久保护 XiangNong_Lab / _Full / _Diff / _Time / XN24_01、所有已有库、所有 XN24_S* 历史空间、
//      当前活跃资源、被依赖资源、共享资源（refCount > 1）、归属不明确或状态异常资源。
//   3. 归属绝不单凭文件名、数据库名、时间戳或前缀推断，必须满足多因子服务端核验：
//      (1) 服务端归属记录 (2) 实验/会话标记 (3) 数据库身份标识 (4) 物理文件清单。
import {win32 as winPath} from 'node:path'

export const REAL_DELETE_ENABLED=false
export const REAL_DELETE_LOCKED_CODE='REAL_DELETE_LOCKED'
export const REAL_DELETE_LOCKED_REASON='真实数据库与真实备份文件的删除能力已默认锁定关闭，当前仅支持只读核验、清理计划预览（Dry-Run）、清除模拟数据和隐藏历史记录。'

export const STANDARD_ROOT_DB='XiangNong_Lab'
export const DB_SUFFIXES=Object.freeze(['','_Full','_Diff','_Time'])

export const SYSTEM_DBS=Object.freeze([
  'master',
  'model',
  'msdb',
  'tempdb',
  'resource',
  'distribution'
])
const SYSTEM_DB_SET=new Set(SYSTEM_DBS.map(s=>s.toLowerCase()))

export const PERMANENTLY_PROTECTED_DBS=Object.freeze([
  'XiangNong_Lab',
  'XiangNong_Lab_Full',
  'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time',
  'XN24_01'
])
const PROTECTED_DB_SET=new Set(PERMANENTLY_PROTECTED_DBS.map(s=>s.toLowerCase()))

// 新版可读独立实验空间：XiangNong_Lab_02 .. XiangNong_Lab_9999（禁止 _00 / _01 / _1 等非规范写法）
export const READABLE_SPACE_RE=/^XiangNong_Lab_(?:0[2-9]|[1-9]\d{1,3})$/
export const READABLE_SPACE_CI_RE=/^XiangNong_Lab_(?:0[2-9]|[1-9]\d{1,3})$/i
// 兼容旧版独立实验空间：XN24_S1 .. XN24_S9999
export const LEGACY_SPACE_RE=/^XN24_S[1-9]\d{0,3}$/
export const LEGACY_SPACE_CI_RE=/^XN24_S[1-9]\d{0,3}$/i
// 合并独立空间前缀正则（白名单不放宽）
export const SPACE_PREFIX_RE=/^(?:XiangNong_Lab_(?:0[2-9]|[1-9]\d{1,3})|XN24_S[1-9]\d{0,3})$/
export const SPACE_PREFIX_CI_RE=/^(?:XiangNong_Lab_(?:0[2-9]|[1-9]\d{1,3})|XN24_S[1-9]\d{0,3})$/i

export const READABLE_SPACE_DB_RE=/^XiangNong_Lab_(?:0[2-9]|[1-9]\d{1,3})(?:_Full|_Diff|_Time)?$/
export const LEGACY_SPACE_DB_RE=/^XN24_S[1-9]\d{0,3}(?:_Full|_Diff|_Time)?$/i

// 严格数据库白名单（用于 bridge / engine / 归属校验）
export const DB_NAME_ALLOWLIST=/^(?:master|(?:XiangNong_Lab(?:_(?:0[2-9]|[1-9]\d{1,3}))?|XN24_01|XN24_S[1-9]\d{0,3}|XH24_T[A-F0-9]{12})(?:_Full|_Diff|_Time)?)$/

export const BLOCK_CODES=Object.freeze({
  REAL_DELETE_LOCKED:'REAL_DELETE_LOCKED',
  SYSTEM_DB_PROTECTED:'SYSTEM_DB_PROTECTED',
  PERMANENTLY_PROTECTED_DB:'PERMANENTLY_PROTECTED_DB',
  LEGACY_SPACE_PROTECTED:'LEGACY_SPACE_PROTECTED',
  PRE_EXISTING_DB_PROTECTED:'PRE_EXISTING_DB_PROTECTED',
  ACTIVE_RESOURCE_PROTECTED:'ACTIVE_RESOURCE_PROTECTED',
  DEPENDENT_RESOURCE_PROTECTED:'DEPENDENT_RESOURCE_PROTECTED',
  SHARED_RESOURCE_PROTECTED:'SHARED_RESOURCE_PROTECTED',
  ABNORMAL_STATE_PROTECTED:'ABNORMAL_STATE_PROTECTED',
  AMBIGUOUS_OWNERSHIP_PROTECTED:'AMBIGUOUS_OWNERSHIP_PROTECTED',
  INVALID_ACTION:'INVALID_ACTION'
})

const normPath=p=>String(p||'').replace(/\//g,'\\').trim().toLowerCase()
const normDb=n=>String(n||'').trim().toLowerCase()

export function isRealDeleteEnabled(){
  return false
}

export function isSystemDbName(name){
  return typeof name==='string'&&SYSTEM_DB_SET.has(name.trim().toLowerCase())
}

export function isPermanentlyProtectedDbName(name){
  return typeof name==='string'&&PROTECTED_DB_SET.has(name.trim().toLowerCase())
}

export function isLegacySpaceDbName(name){
  return typeof name==='string'&&LEGACY_SPACE_DB_RE.test(name.trim())
}

export function isReadableSpaceDbName(name){
  return typeof name==='string'&&READABLE_SPACE_DB_RE.test(name.trim())
}

export function isAllowedLabDbName(name){
  return typeof name==='string'&&DB_NAME_ALLOWLIST.test(name.trim())
}

export function formatReadableSpaceId(n){
  const num=Number(n)
  if(!Number.isInteger(num)||num<2||num>9999){
    throw Error('独立实验空间序号须在 2 到 9999 之间。')
  }
  return num<10?`XiangNong_Lab_0${num}`:`XiangNong_Lab_${num}`
}

export function canonicalizeSpaceId(spaceId){
  const raw=String(spaceId||'').trim()
  if(!raw||raw.toLowerCase()==='default')return 'default'
  if(raw.toLowerCase()==='simulation')return 'simulation'
  if(raw.toLowerCase()==='qa')return 'qa'
  const readable=/^xiangnong_lab_(0[2-9]|[1-9]\d{1,3})$/i.exec(raw)
  if(readable)return `XiangNong_Lab_${readable[1]}`
  const legacy=/^(xn24_s[1-9]\d{0,3})$/i.exec(raw)
  if(legacy)return legacy[1].toUpperCase()
  return ''
}

export function extractSpaceRootFromDbName(dbName){
  const raw=String(dbName||'').trim()
  const m=/^(XiangNong_Lab_(?:0[2-9]|[1-9]\d{1,3})|XN24_S[1-9]\d{0,3})(?:_Full|_Diff|_Time)?$/i.exec(raw)
  if(!m)return ''
  return canonicalizeSpaceId(m[1])
}

export function extractSpaceRootFromFileName(fileName){
  const base=winPath.basename(String(fileName||''))
  const readable=/^(XiangNong_Lab_(?:0[2-9]|[1-9]\d{1,3}))(?:[._-]|\.)/i.exec(base)
  if(readable)return canonicalizeSpaceId(readable[1])
  const legacy=/^(XN24_S[1-9]\d{0,3})(?:[._-]|\.)/i.exec(base)
  if(legacy)return canonicalizeSpaceId(legacy[1])
  return ''
}

export function allocateNextSpaceId(usedRoots=[],{prefix=''}={}){
  const usedSet=new Set(
    [...usedRoots]
      .map(s=>String(s||'').trim().toLowerCase())
      .filter(Boolean)
  )
  if(prefix){
    const canonical=canonicalizeSpaceId(prefix)
    if(!canonical||canonical==='default'||canonical==='simulation'||canonical==='qa'||!SPACE_PREFIX_RE.test(canonical)){
      throw Error('独立实验空间前缀须符合 XiangNong_Lab_02（或兼容旧版 XN24_S2）格式。')
    }
    if(usedSet.has(canonical.toLowerCase())){
      throw Error(`实验空间 ${canonical} 已存在，绝不覆盖，请使用新的独立编号。`)
    }
    return canonical
  }
  for(let n=2;n<=9999;n++){
    const candidate=formatReadableSpaceId(n)
    if(!usedSet.has(candidate.toLowerCase()))return candidate
  }
  throw Error('无法分配新的独立实验空间编号。')
}

export function createOwnershipRegistry(){
  const spaces=new Map()     // lowerSpaceId -> record
  const databases=new Map()  // lowerDbName -> record
  const files=new Map()      // normFilePath -> record

  function addUnique(list,val){
    if(!val)return list
    if(!list.includes(val))list.push(val)
    return list
  }

  function registerSpace({spaceId,rootDb,sid,experimentId=null,engineKey='',createdAt=new Date().toISOString()}={}){
    if(!spaceId||!rootDb)return null
    const key=normDb(spaceId)
    const prev=spaces.get(key)
    const rec=prev||{
      spaceId,
      rootDb,
      sid:sid||'',
      engineKey:engineKey||'',
      experimentIds:[],
      createdAt,
      createdByPlatform:true,
      databases:[],
      files:[]
    }
    if(sid&&!rec.sid)rec.sid=sid
    if(engineKey&&!rec.engineKey)rec.engineKey=engineKey
    if(experimentId)addUnique(rec.experimentIds,String(experimentId))
    spaces.set(key,rec)
    return rec
  }

  function registerDatabase({dbName,spaceId='default',sid='',experimentId=null,engineKey='',dbGuid='',family='',physicalFiles=[],createdAt=new Date().toISOString(),preExisting=false}={}){
    if(!dbName)return null
    const key=normDb(dbName)
    const prev=databases.get(key)
    const rec=prev||{
      kind:'database',
      dbName,
      spaceId,
      sid,
      engineKey,
      dbGuid:dbGuid||'',
      family:family||'',
      physicalFiles:[...physicalFiles],
      experimentIds:[],
      createdAt,
      createdByPlatform:!preExisting,
      preExisting:Boolean(preExisting)
    }
    if(dbGuid)rec.dbGuid=String(dbGuid)
    if(family)rec.family=String(family)
    if(Array.isArray(physicalFiles)&&physicalFiles.length)rec.physicalFiles=[...physicalFiles]
    if(engineKey&&!rec.engineKey)rec.engineKey=engineKey
    if(experimentId)addUnique(rec.experimentIds,String(experimentId))
    databases.set(key,rec)
    const sp=spaces.get(normDb(spaceId))
    if(sp)addUnique(sp.databases,dbName)
    return rec
  }

  function registerBackupFile({file,name='',spaceId='default',dbName='',sid='',experimentId=null,engineKey='',backupSetId='',backupSetGuid='',dbGuid='',bytes=null,mtimeMs=null,ownerTag='',createdAt=new Date().toISOString(),preExisting=false}={}){
    if(!file)return null
    const key=normPath(file)
    const prev=files.get(key)
    const rec=prev||{
      kind:'backup_file',
      file,
      name:name||winPath.basename(file),
      spaceId,
      dbName,
      sid,
      engineKey,
      backupSetId:backupSetId?String(backupSetId):'',
      backupSetGuid:backupSetGuid?String(backupSetGuid):'',
      dbGuid:dbGuid?String(dbGuid):'',
      bytes:Number.isFinite(bytes)?bytes:null,
      mtimeMs:Number.isFinite(mtimeMs)?mtimeMs:null,
      ownerTag:ownerTag||'',
      experimentIds:[],
      createdAt,
      createdByPlatform:!preExisting,
      preExisting:Boolean(preExisting)
    }
    if(backupSetId)rec.backupSetId=String(backupSetId)
    if(backupSetGuid)rec.backupSetGuid=String(backupSetGuid)
    if(dbGuid)rec.dbGuid=String(dbGuid)
    if(Number.isFinite(bytes))rec.bytes=bytes
    if(Number.isFinite(mtimeMs))rec.mtimeMs=mtimeMs
    if(ownerTag)rec.ownerTag=ownerTag
    if(experimentId)addUnique(rec.experimentIds,String(experimentId))
    files.set(key,rec)
    const sp=spaces.get(normDb(spaceId))
    if(sp)addUnique(sp.files,file)
    return rec
  }

  function addReference(kind,identifier,experimentId){
    if(!experimentId||!identifier)return null
    const map=kind==='database'?databases:kind==='space'?spaces:files
    const key=kind==='backup_file'?normPath(identifier):normDb(identifier)
    const rec=map.get(key)
    if(!rec)return null
    addUnique(rec.experimentIds,String(experimentId))
    return rec
  }

  function getDatabaseRecord(dbName){
    return databases.get(normDb(dbName))||null
  }

  function getFileRecord(filePath){
    return files.get(normPath(filePath))||null
  }

  function getSpaceRecord(spaceId){
    return spaces.get(normDb(spaceId))||null
  }

  function exportManifest(){
    return {
      spaces:[...spaces.values()],
      databases:[...databases.values()],
      files:[...files.values()]
    }
  }

  return {
    registerSpace,
    registerDatabase,
    registerBackupFile,
    addReference,
    getDatabaseRecord,
    getFileRecord,
    getSpaceRecord,
    exportManifest
  }
}

/**
 * 多因子服务端数据库归属核验：
 * 绝不凭库名、前缀或时间戳判断归属，必须全部满足 4 项因子：
 *   1. serverOwnershipRecord: 存在平台服务端建库归属记录且非已有库
 *   2. experimentTag: 扩展属性/会话标记与服务端记录一致（owned===true 且 sid/experimentId 匹配）
 *   3. dbIdentity: database_guid / family_guid 与服务端记录一致（非空且完全相等）
 *   4. fileManifest: 物理文件清单（.mdf / .ldf）与服务端登记清单一致
 */
export function verifyDatabaseOwnership(db,context={}){
  const dbName=String(db?.name||db?.dbName||'')
  const record=context.record||context.registry?.getDatabaseRecord?.(dbName)||null
  const expectedExperimentId=context.experimentId?String(context.experimentId):null

  const serverOwnershipRecord=Boolean(
    record&&
    record.createdByPlatform===true&&
    record.preExisting!==true&&
    normDb(record.dbName)===normDb(dbName)&&
    (!expectedExperimentId||record.experimentIds.includes(expectedExperimentId))
  )

  const experimentTag=Boolean(
    serverOwnershipRecord&&
    db?.owned===true&&
    (!record.sid||!context.sid||record.sid===context.sid)&&
    (!db?.extendedProperties?.['E24.Web']||!record.sid||db.extendedProperties['E24.Web']===record.sid)
  )

  const actualGuid=String(db?.dbGuid||'').trim().toLowerCase()
  const recordGuid=String(record?.dbGuid||'').trim().toLowerCase()
  const dbIdentity=Boolean(
    serverOwnershipRecord&&
    actualGuid&&
    recordGuid&&
    actualGuid===recordGuid&&
    (!record.engineKey||!context.engineKey||record.engineKey===context.engineKey)
  )

  const actualFiles=(db?.physicalFiles||db?.files||[]).map(normPath).filter(Boolean).sort()
  const recordFiles=(record?.physicalFiles||[]).map(normPath).filter(Boolean).sort()
  const fileManifest=Boolean(
    serverOwnershipRecord&&
    recordFiles.length>0&&
    actualFiles.length===recordFiles.length&&
    recordFiles.every((f,i)=>actualFiles[i]===f)
  )

  const factors={serverOwnershipRecord,experimentTag,dbIdentity,fileManifest}
  const missingFactors=Object.entries(factors).filter(([,ok])=>!ok).map(([k])=>k)
  const verified=missingFactors.length===0

  return {
    verified,
    factors,
    missingFactors,
    reason:verified
      ?'已通过服务端多因子归属核验（服务端记录 + 实验标记 + 数据库身份 + 物理文件清单）。'
      :`归属未通过多因子核验（缺少：${missingFactors.join('、')}），不得单凭名称或前缀判定归属。`
  }
}

/**
 * 多因子服务端备份文件归属核验：
 * 绝不凭文件名、前缀或修改时间判断归属，必须全部满足 4 项因子：
 *   1. serverOwnershipRecord: 服务端存在本平台创建的备份文件记录
 *   2. experimentTag: msdb ownerTag / 平台实验标签与服务端记录完全匹配
 *   3. dbIdentity: 关联数据库 dbGuid / backupSetGuid 与服务端记录一致
 *   4. fileManifest: 物理路径与登记大小/清单一致且文件状态正常
 */
export function verifyBackupFileOwnership(fileEntry,context={}){
  const filePath=String(fileEntry?.file||fileEntry?.path||'')
  const record=context.record||context.registry?.getFileRecord?.(filePath)||null
  const expectedExperimentId=context.experimentId?String(context.experimentId):null

  const serverOwnershipRecord=Boolean(
    record&&
    record.createdByPlatform===true&&
    record.preExisting!==true&&
    normPath(record.file)===normPath(filePath)&&
    (!expectedExperimentId||record.experimentIds.includes(expectedExperimentId))
  )

  const actualOwnerTag=String(fileEntry?.ownerTag||context.ownerTag||'').trim()
  const recordOwnerTag=String(record?.ownerTag||'').trim()
  const experimentTag=Boolean(
    serverOwnershipRecord&&
    recordOwnerTag&&
    actualOwnerTag&&
    actualOwnerTag===recordOwnerTag&&
    fileEntry?.historyState!=='native_ssms'&&
    fileEntry?.historyState!=='file_without_complete_history'
  )

  const actualSetGuid=String(fileEntry?.backupSetGuid||fileEntry?.guid||context.backupSetGuid||'').trim().toLowerCase()
  const recordSetGuid=String(record?.backupSetGuid||'').trim().toLowerCase()
  const actualDbGuid=String(fileEntry?.dbGuid||context.dbGuid||'').trim().toLowerCase()
  const recordDbGuid=String(record?.dbGuid||'').trim().toLowerCase()
  const dbIdentity=Boolean(
    serverOwnershipRecord&&
    ((actualSetGuid&&recordSetGuid&&actualSetGuid===recordSetGuid)||
     (actualDbGuid&&recordDbGuid&&actualDbGuid===recordDbGuid))
  )

  const fileStatus=String(fileEntry?.status||fileEntry?.fileStatus||'ok')
  const bytesMatch=record?.bytes==null||(Number.isFinite(fileEntry?.bytes)&&Number(fileEntry.bytes)===Number(record.bytes))
  const fileManifest=Boolean(
    serverOwnershipRecord&&
    fileStatus==='ok'&&
    bytesMatch
  )

  const factors={serverOwnershipRecord,experimentTag,dbIdentity,fileManifest}
  const missingFactors=Object.entries(factors).filter(([,ok])=>!ok).map(([k])=>k)
  const verified=missingFactors.length===0

  return {
    verified,
    factors,
    missingFactors,
    reason:verified
      ?'已通过服务端多因子归属核验（服务端记录 + 实验标签 + 备份/库标识 + 文件清单）。'
      :`备份文件归属不明确（缺少：${missingFactors.join('、')}），严禁仅凭文件名、前缀或时间戳判定可清理。`
  }
}

/**
 * 评估单个真实资源（数据库或备份文件）的保护状态与阻断原因。
 */
export function evaluateResourceProtection(resource,context={}){
  const kind=resource?.kind==='backup_file'?'backup_file':'database'
  const dbName=String(resource?.dbName||resource?.databaseName||resource?.name||'')
  const filePath=String(resource?.file||resource?.path||'')
  const spaceId=String(resource?.spaceId||extractSpaceRootFromDbName(dbName)||extractSpaceRootFromFileName(filePath)||'default')
  const refIds=Array.isArray(resource?.experimentIds)?[...new Set(resource.experimentIds.filter(Boolean))]:[]
  const refCount=Math.max(Number(resource?.refCount||0),refIds.length)

  const ownershipVerification=kind==='database'
    ?verifyDatabaseOwnership(resource,context)
    :verifyBackupFileOwnership(resource,context)

  const blocked=(blockCode,blockReason)=>({
    protected:true,
    eligible:false,
    executable:false,
    blockCode,
    blockReason,
    refCount,
    experimentIds:refIds,
    verifiedOwnership:ownershipVerification.verified,
    ownershipVerification
  })

  // 1. 系统库永久保护
  if(kind==='database'&&isSystemDbName(dbName)){
    return blocked(BLOCK_CODES.SYSTEM_DB_PROTECTED,`系统数据库 ${dbName} 受永久保护，禁止清理。`)
  }
  // 2. 五大受保护标准/历史库及其备份永久保护
  if(isPermanentlyProtectedDbName(dbName)||(kind==='backup_file'&&isPermanentlyProtectedDbName(resource?.databaseName||''))){
    return blocked(BLOCK_CODES.PERMANENTLY_PROTECTED_DB,`${dbName||filePath} 属于永久受保护实验资源（XiangNong_Lab 系列 / XN24_01），禁止删除。`)
  }
  if(kind==='backup_file'){
    const base=winPath.basename(filePath)
    if(/^(?:XiangNong_Lab(?:_(?:Full|Diff|Time))?|XN24_01)(?:[._-]|\.)/i.test(base)&&!extractSpaceRootFromFileName(base)){
      return blocked(BLOCK_CODES.PERMANENTLY_PROTECTED_DB,`备份文件 ${base} 关联永久受保护实验库，禁止删除。`)
    }
  }
  // 3. 旧版 XN24_S* 历史实验空间永久保护
  if(isLegacySpaceDbName(dbName)||LEGACY_SPACE_CI_RE.test(spaceId)||(kind==='backup_file'&&/^XN24_S[1-9]\d{0,3}/i.test(winPath.basename(filePath)))){
    return blocked(BLOCK_CODES.LEGACY_SPACE_PROTECTED,`历史兼容实验空间（${spaceId||dbName}）受永久保护，禁止删除。`)
  }
  // 4. 已有非本平台创建资源 / 保护只读库
  if(
    resource?.preExisting===true||
    resource?.isProtectedLegacy===true||
    ['protected_five','legacy_verified_lab','foreign','schema_mismatch'].includes(resource?.ownership)
  ){
    return blocked(BLOCK_CODES.PRE_EXISTING_DB_PROTECTED,'该资源为既有数据库或非本轮创建资源，受保护禁止删除。')
  }
  // 5. 当前活跃实验/空间保护
  if(
    resource?.isActive===true||
    (context.activeSpaceId&&normDb(context.activeSpaceId)===normDb(spaceId)&&spaceId!=='')||
    (context.activeExperimentId&&refIds.includes(String(context.activeExperimentId)))
  ){
    return blocked(BLOCK_CODES.ACTIVE_RESOURCE_PROTECTED,'该资源属于当前正在使用的活跃实验，禁止删除。')
  }
  // 6. 被依赖资源保护（例如被还原链引用或仍存在衍生子库）
  if(resource?.hasDependents===true||(Array.isArray(resource?.dependents)&&resource.dependents.length>0)){
    return blocked(BLOCK_CODES.DEPENDENT_RESOURCE_PROTECTED,'该资源被其他数据库或还原链依赖，禁止删除。')
  }
  // 7. 共享资源保护（refCount > 1）
  if(refCount>1){
    return blocked(BLOCK_CODES.SHARED_RESOURCE_PROTECTED,`该资源被 ${refCount} 个实验共享引用，禁止删除。`)
  }
  // 8. 异常状态保护
  if(kind==='database'&&resource?.state&&String(resource.state).toUpperCase()!=='ONLINE'){
    return blocked(BLOCK_CODES.ABNORMAL_STATE_PROTECTED,`数据库当前处于异常或非联机状态（${resource.state}），已阻止清理。`)
  }
  if(kind==='backup_file'&&resource?.status&&resource.status!=='ok'){
    return blocked(BLOCK_CODES.ABNORMAL_STATE_PROTECTED,`备份文件当前状态异常（${resource.statusLabel||resource.status}），已阻止清理。`)
  }
  // 9. 多因子归属核验必须通过
  if(!ownershipVerification.verified){
    return blocked(BLOCK_CODES.AMBIGUOUS_OWNERSHIP_PROTECTED,ownershipVerification.reason)
  }

  // 即使全部通过，真实删除总开关依然硬锁定关闭
  return {
    protected:false,
    eligible:true,
    executable:false,
    blockCode:BLOCK_CODES.REAL_DELETE_LOCKED,
    blockReason:REAL_DELETE_LOCKED_REASON,
    refCount:Math.max(1,refCount),
    experimentIds:refIds,
    verifiedOwnership:true,
    ownershipVerification
  }
}

/**
 * 构建三类严格隔离的清理计划（永远只做计划与 Dry-Run，不执行任何真实删除）。
 *   A (sim): 清除模拟实验数据（可执行，不影响任何真实库或文件）
 *   B (history): 隐藏历史实验显示记录（可执行，不删除任何真实资源）
 *   C (real): 真实数据库与真实备份文件清理计划（真实删除硬锁定关闭）
 */
export function buildCleanupPlan({
  experiments=[],
  selectedExperimentIds=null,
  activeExperimentId=null,
  activeSpaceId=null,
  databases=[],
  backupFiles=[],
  ownershipRegistry=null,
  engineKey='',
  sid=''
}={}){
  const selectedSet=Array.isArray(selectedExperimentIds)&&selectedExperimentIds.length
    ?new Set(selectedExperimentIds.map(String))
    :null

  const targetExps=selectedSet
    ?experiments.filter(e=>selectedSet.has(String(e.id)))
    :experiments

  // Category A: 模拟实验数据
  const simItems=targetExps
    .filter(e=>e.mode==='simulation')
    .map(e=>({
      id:`sim:${e.id}`,
      experimentId:e.id,
      name:e.name||e.id,
      kind:'simulation_data',
      label:`模拟实验「${e.name||e.id}」虚拟库与虚拟备份`,
      isActive:String(e.id)===String(activeExperimentId),
      eligible:true,
      executable:true,
      protected:false,
      blockReason:'',
      estimatedBytes:Number(e.estimatedBytes||0)
    }))

  // Category B: 隐藏历史实验记录
  const historyItems=targetExps
    .filter(e=>!e.hidden)
    .map(e=>({
      id:`hist:${e.id}`,
      experimentId:e.id,
      name:e.name||e.id,
      kind:'history_record',
      label:`实验记录「${e.name||e.id}」（仅从列表隐藏，不删除真实库和文件）`,
      isActive:String(e.id)===String(activeExperimentId),
      eligible:String(e.id)!==String(activeExperimentId),
      executable:String(e.id)!==String(activeExperimentId),
      protected:String(e.id)===String(activeExperimentId),
      blockReason:String(e.id)===String(activeExperimentId)?'当前正在使用的实验记录不能直接隐藏，请先切换其他实验。':'',
      estimatedBytes:0
    }))

  // Category C: 真实数据库与真实备份文件
  const dbPlanItems=databases.map(db=>{
    const name=db.name||db.dbName||''
    const regRec=ownershipRegistry?.getDatabaseRecord?.(name)||null
    const expIds=[...new Set([...(db.experimentIds||[]),...(regRec?.experimentIds||[])])]
    const evalRes=evaluateResourceProtection(
      {...db,kind:'database',dbName:name,experimentIds:expIds,refCount:Math.max(db.refCount||0,expIds.length)},
      {registry:ownershipRegistry,record:regRec,activeExperimentId,activeSpaceId,engineKey,sid}
    )
    const sizeBytes=Number.isFinite(db.estimatedBytes)?Number(db.estimatedBytes):Number(db.bytes||0)
    return {
      id:`db:${name}`,
      kind:'database',
      dbName:name,
      label:name,
      spaceId:db.spaceId||extractSpaceRootFromDbName(name)||'default',
      path:(db.physicalFiles||db.files||[]).join(' ; '),
      state:db.state||'UNKNOWN',
      sizeBytes,
      estimatedBytes:sizeBytes,
      experimentIds:evalRes.experimentIds,
      refCount:evalRes.refCount,
      checkedByDefault:false,
      protected:evalRes.protected,
      eligible:evalRes.eligible,
      executable:false,
      blockCode:evalRes.blockCode,
      blockReason:evalRes.blockReason,
      verifiedOwnership:evalRes.verifiedOwnership,
      ownershipVerification:evalRes.ownershipVerification
    }
  })

  const filePlanItems=backupFiles.map(f=>{
    const filePath=f.file||f.path||''
    const regRec=ownershipRegistry?.getFileRecord?.(filePath)||null
    const expIds=[...new Set([...(f.experimentIds||[]),...(regRec?.experimentIds||[])])]
    const evalRes=evaluateResourceProtection(
      {...f,kind:'backup_file',file:filePath,experimentIds:expIds,refCount:Math.max(f.refCount||0,expIds.length)},
      {registry:ownershipRegistry,record:regRec,activeExperimentId,activeSpaceId,engineKey,sid}
    )
    const sizeBytes=Number.isFinite(f.bytes)?Number(f.bytes):0
    return {
      id:`file:${filePath}`,
      kind:'backup_file',
      file:filePath,
      name:f.name||winPath.basename(filePath),
      label:f.name||winPath.basename(filePath),
      spaceId:f.spaceId||extractSpaceRootFromFileName(filePath)||'default',
      path:filePath,
      status:f.status||'ok',
      sizeBytes,
      estimatedBytes:sizeBytes,
      experimentIds:evalRes.experimentIds,
      refCount:evalRes.refCount,
      checkedByDefault:false,
      protected:evalRes.protected,
      eligible:evalRes.eligible,
      executable:false,
      blockCode:evalRes.blockCode,
      blockReason:evalRes.blockReason,
      verifiedOwnership:evalRes.verifiedOwnership,
      ownershipVerification:evalRes.ownershipVerification
    }
  })

  const allRealItems=[...dbPlanItems,...filePlanItems]
  const dryRunEstimatedBytes=allRealItems
    .filter(item=>item.eligible&&!item.protected)
    .reduce((sum,item)=>sum+(item.sizeBytes||0),0)
  const affectedExperiments=[...new Set(allRealItems.flatMap(item=>item.experimentIds))]

  return {
    generatedAt:new Date().toISOString(),
    dryRunOnly:true,
    realDeleteEnabled:false,
    lockedReason:REAL_DELETE_LOCKED_REASON,
    affectedExperiments,
    estimatedReclaimBytes:0,
    dryRunEstimatedBytes,
    categories:{
      sim:{
        id:'sim',
        title:'清除模拟实验数据',
        executable:true,
        locked:false,
        description:'仅清除教学模拟沙盒中的虚拟数据库与虚拟备份，不会触碰任何真实 SQL Server 数据库或磁盘文件。',
        items:simItems
      },
      history:{
        id:'history',
        title:'移除历史实验显示记录',
        executable:true,
        locked:false,
        description:'仅从历史列表隐藏实验卡片，保留全部真实数据库和备份文件。',
        items:historyItems
      },
      real:{
        id:'real',
        title:'真实实验资源清理计划（默认锁定）',
        executable:false,
        locked:true,
        realDeleteEnabled:false,
        lockedReason:REAL_DELETE_LOCKED_REASON,
        databases:dbPlanItems,
        backupFiles:filePlanItems,
        items:allRealItems,
        affectedExperiments,
        estimatedBytes:dryRunEstimatedBytes,
        estimatedReclaimBytes:0
      }
    }
  }
}

export function assertRealDeleteBlocked(request={}){
  const action=String(request?.action||'').trim().toLowerCase()
  const category=String(request?.category||'').trim().toLowerCase()
  const isRealDeleteAttempt=(
    category==='real'||
    action.includes('delete_real')||
    action.includes('real_delete')||
    action.includes('drop_db')||
    action.includes('delete_db')||
    action.includes('delete_backup')||
    action.includes('delete_file')||
    action==='real_cleanup'||
    request?.deleteReal===true||
    request?.enableRealDelete===true||
    request?.allowRealDelete===true
  )
  if(isRealDeleteAttempt){
    return {
      ok:false,
      allowed:false,
      code:REAL_DELETE_LOCKED_CODE,
      realDeleteEnabled:false,
      error:REAL_DELETE_LOCKED_REASON
    }
  }
  return {ok:true,allowed:true,realDeleteEnabled:false}
}

export function executeCleanupAction(request={}){
  const guard=assertRealDeleteBlocked(request)
  if(!guard.allowed)return guard
  const action=String(request?.action||'').trim().toLowerCase()
  if(action==='dry_run'||action==='plan'){
    return {
      ok:true,
      executed:false,
      dryRun:true,
      realDeleteEnabled:false,
      message:'已生成清理计划预览（Dry-Run），未修改或删除任何数据库与文件。'
    }
  }
  if(action==='clear_sim_data'||action==='hide_history'){
    if(request?.confirmed!==true){
      return {
        ok:false,
        allowed:false,
        code:'CONFIRMATION_REQUIRED',
        realDeleteEnabled:false,
        error:'执行前需要明确确认操作。'
      }
    }
    return {
      ok:true,
      executed:true,
      action,
      realDeleteEnabled:false,
      experimentIds:Array.isArray(request.experimentIds)?request.experimentIds:[],
      message:action==='clear_sim_data'
        ?'已批准清除所选模拟实验数据（真实数据库与备份文件未受影响）。'
        :'已批准隐藏所选历史实验记录（真实数据库与备份文件完整保留）。'
    }
  }
  return {
    ok:false,
    allowed:false,
    code:BLOCK_CODES.INVALID_ACTION,
    realDeleteEnabled:false,
    error:'不支持的清理操作。仅支持清理计划预览（dry_run）、清除模拟数据（clear_sim_data）或隐藏历史记录（hide_history）。'
  }
}
