// 四表操作手册本机 SQL Server 引擎（AG12 多级只读识别、6 态备份历史、恢复链核验、AG14-B 可读实验空间、本轮文件过滤与归属保护）。
import {createHash} from 'node:crypto'
import {readdirSync,readFileSync} from 'node:fs'
import {win32 as winPath} from 'node:path'
import './course.js'
import {localFiles,classroomMessage,filterFilesByScope,buildFileDiagnostics} from './file-service.mjs'
import {bridge,instance as defaultInstance} from './bridge.mjs'
import {
  REAL_DELETE_ENABLED,
  REAL_DELETE_LOCKED_CODE,
  REAL_DELETE_LOCKED_REASON,
  READABLE_SPACE_RE,
  LEGACY_SPACE_RE,
  SPACE_PREFIX_RE,
  canonicalizeSpaceId,
  extractSpaceRootFromDbName,
  allocateNextSpaceId,
  createOwnershipRegistry,
  buildCleanupPlan,
  executeCleanupAction
} from './env-ownership.mjs'

export {REAL_DELETE_ENABLED,REAL_DELETE_LOCKED_CODE,REAL_DELETE_LOCKED_REASON,READABLE_SPACE_RE,LEGACY_SPACE_RE,SPACE_PREFIX_RE}

const C=globalThis.X24
const {assert,objects,dbAt,backupAt}=C
const lab=new URL('./lab/',import.meta.url)

export const PROTECTED_LEGACY_DBS=Object.freeze([
  'XiangNong_Lab',
  'XiangNong_Lab_Full',
  'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time',
  'XN24_01'
])
const PROTECTED_SET=new Set(PROTECTED_LEGACY_DBS.map(s=>s.toLowerCase()))
export const isProtectedLegacyDbName=name=>typeof name==='string'&&PROTECTED_SET.has(name.toLowerCase())

export const DISABLED_REASONS=Object.freeze({
  protectedReadOnly:'当前是已有实验数据库，已进入只读保护。',
  noActiveDb:'本次实验尚未创建独立数据库。',
  notRootDb:'仅允许对本轮原练习库执行备份。',
  notInitialized:'请先在原练习库完成建表与初始化，再执行备份。',
  simpleRecovery:'当前为简单恢复模式，不支持事务日志备份。',
  recoveryLocked:'首次备份后已建立日志链，为保护日志链已锁定恢复模式。',
  targetExists:'目标数据库已经存在，请使用新的实验环境。',
  chainUnverified:'该备份文件存在，但尚未验证恢复链。',
  fileMissing:'备份文件已缺失或被移走，无法用于还原。',
  permissionDenied:'当前账号缺少备份目录读取权限，请检查目录权限。',
  fileReadOnly:'真实备份文件已进入只读保护，不能在此删除、重命名或移动。',
  schemaMismatch:'该数据库结构与四表实验库不符，已禁止执行本课脚本。',
  dbNotOnline:'数据库当前未联机，无法查询。'
})

export const HISTORY_STATE_LABELS=Object.freeze({
  current_round:'本轮新建备份',
  prior_round:'先前轮次备份',
  native_ssms:'原生 SSMS 已有备份',
  history_without_file:'仅有历史（文件已缺失）',
  file_without_complete_history:'仅有磁盘文件（历史不完整）',
  chain_verified:'已通过恢复链校验'
})

const STATUS_LABELS=Object.freeze({
  ok:'正常',
  missing:'文件缺失',
  moved:'文件已移走',
  permission_denied:'权限不足',
  history_incomplete:'历史不完整'
})

const EXPECTED_SCHEMA=Object.freeze({
  Product:{
    columns:{
      ProductID:['varchar','nvarchar','char','nchar'],
      ProductName:['nvarchar','varchar'],
      Price:['decimal','numeric','money','smallmoney'],
      Stock:['int','bigint','smallint']
    },
    pk:['ProductID'],
    fks:[]
  },
  Customer:{
    columns:{
      CustomerID:['varchar','nvarchar','char','nchar'],
      Name:['nvarchar','varchar'],
      Phone:['varchar','nvarchar'],
      City:['nvarchar','varchar']
    },
    pk:['CustomerID'],
    fks:[]
  },
  Orders:{
    columns:{
      OrderID:['varchar','nvarchar','char','nchar'],
      CustomerID:['varchar','nvarchar','char','nchar'],
      OrderTime:['datetime','datetime2','smalldatetime'],
      Status:['nvarchar','varchar']
    },
    pk:['OrderID'],
    fks:[{col:'CustomerID',refTable:'Customer',refCol:'CustomerID'}]
  },
  OrderItem:{
    columns:{
      OrderID:['varchar','nvarchar','char','nchar'],
      ProductID:['varchar','nvarchar','char','nchar'],
      Quantity:['int','bigint','smallint'],
      UnitPrice:['decimal','numeric','money','smallmoney']
    },
    pk:['OrderID','ProductID'],
    fks:[
      {col:'OrderID',refTable:'Orders',refCol:'OrderID'},
      {col:'ProductID',refTable:'Product',refCol:'ProductID'}
    ]
  }
})

export const scripts=Object.fromEntries(readdirSync(lab).filter(f=>/^0[0-8]-.+\.sql$/.test(f)).map(name=>[name.slice(0,2),{
  name,body:readFileSync(new URL(name,lab),'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n')
}]))

const lit=v=>"N'"+String(v).replaceAll("'","''")+"'"
const dateTime=c=>`CONVERT(varchar(23),${c},121)`
const asBool=v=>v===true||v==='True'||v==='true'||v==='1'||v===1
const decimal=s=>/^\d+$/.test(String(s??''))?BigInt(s):-1n
const normPath=p=>String(p||'').replace(/\//g,'\\').toLowerCase()
const numOrNull=v=>(v===null||v===undefined||v==='')?null:(Number.isFinite(Number(v))?Number(v):null)

function check(response){
  if(response?.error)throw Error(response.messages?.map(m=>m.text).join('\n')||'读取实例失败。')
  return response
}

function noFile(p){
  assert(p.length<250,'物理路径过长，请改用较短的获准目录。')
  return `IF EXISTS (SELECT 1 FROM sys.master_files WHERE physical_name=${lit(p)})
    OR NOT EXISTS (SELECT 1 FROM sys.dm_os_file_exists(${lit(p)}) WHERE file_exists=0 AND file_is_a_directory=0 AND parent_directory_exists=1)
    THROW 51101,N'文件已存在、目录不可用或权限不足，不覆盖。请换用新的独立文件。',1;`
}

const infoQuery=`SET NOCOUNT ON;
 SELECT CONVERT(nvarchar(128),SERVERPROPERTY('ProductVersion')) AS version,
    CONVERT(nvarchar(128),SERVERPROPERTY('Edition')) AS edition,
    CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')) AS serverId,
    CONVERT(nvarchar(256),SUSER_SID(),1) AS userId,
    CONVERT(nvarchar(260),SERVERPROPERTY('InstanceDefaultBackupPath')) AS backupDir,
    CONVERT(nvarchar(260),SERVERPROPERTY('InstanceDefaultDataPath')) AS dataDir,
    CONVERT(nvarchar(260),SERVERPROPERTY('InstanceDefaultLogPath')) AS logDir,
    HAS_PERMS_BY_NAME(NULL,NULL,'CREATE ANY DATABASE') AS canCreate,
    CONVERT(varchar(23),GETDATE(),121) AS now;`

export function identity(sid,qa=false,spaceId=''){
  assert(typeof sid==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(sid),'课堂实验编号无效。')
  if(qa)return 'XH24_T'+sid.replaceAll('-','').slice(0,12).toUpperCase()
  if(spaceId&&spaceId!=='default'){
    const canonical=canonicalizeSpaceId(spaceId)
    assert(canonical&&SPACE_PREFIX_RE.test(canonical),'独立实验空间编号无效：'+spaceId)
    return canonical
  }
  return globalThis.Course24?.database||'XiangNong_Lab'
}

function historyQuery(root,names){
  const protectedList=PROTECTED_LEGACY_DBS.map(lit).join(',')
  return `
  SELECT d.name, d.state_desc AS state,d.recovery_model_desc AS model,
    drs.database_guid AS dbGuid,drs.family_guid AS family,
    f.name AS logicalName,f.physical_name AS physical,f.type AS fileType
  FROM sys.databases d LEFT JOIN sys.master_files f ON d.database_id=f.database_id
  LEFT JOIN sys.database_recovery_status drs ON drs.database_id=d.database_id
  WHERE d.name IN (${names}) OR d.name IN (${protectedList}) OR d.name LIKE N'XN24[_]S%' OR d.name LIKE N'XiangNong[_]Lab[_][0-9]%'
  ORDER BY d.name, f.file_id;
  SELECT b.backup_set_id AS id,b.database_name AS databaseName,b.[type], b.is_copy_only AS [copy], b.name AS label,b.description AS ownerTag,
    m.physical_device_name AS [file], b.position, b.compressed_backup_size AS size,b.backup_size AS logicalSize,
    ${dateTime('b.backup_start_date')} AS [start],${dateTime('b.backup_finish_date')} AS finish,
    b.first_lsn AS [first],b.last_lsn AS [last],b.checkpoint_lsn AS [checkpoint],
    b.database_backup_lsn AS base,b.differential_base_lsn AS diffBase,
    b.differential_base_guid AS baseGuid,b.backup_set_uuid AS guid,b.last_recovery_fork_guid AS fork,
    b.family_guid AS family,b.has_bulk_logged_data AS [bulk],b.is_damaged AS damaged,b.has_backup_checksums AS checks,
    b.database_guid AS dbGuid
  FROM msdb.dbo.backupset b JOIN msdb.dbo.backupmediafamily m ON b.media_set_id=m.media_set_id
  WHERE b.database_name=${lit(root)} AND b.type IN ('D','I','L')
  ORDER BY b.backup_set_id;
  SELECT r.destination_database_name AS dest,r.backup_set_id AS backupId,r.recovery AS recovered,
    ${dateTime('r.stop_at')} AS point, r.restore_type AS restoreType
  FROM msdb.dbo.restorehistory r
  WHERE r.destination_database_name IN (${names}) AND r.restore_type IN ('D','I','L')
  ORDER BY r.restore_history_id;`
}

function detailsQuery(){
  return `SET NOCOUNT ON;
  SELECT name AS marker,CONVERT(nvarchar(64),value) AS val FROM sys.extended_properties
    WHERE class=0 AND name IN (N'E24FourTables',N'E24.Safe',N'E24.Before',N'E24.Web',N'E24.WorkspaceVersion',N'E24.SpaceId',N'E24.ExperimentId');
  SELECT t.name AS obj,c.name AS col, TYPE_NAME(c.user_type_id) AS dataType, c.is_nullable AS nullable,t.type AS objType
  FROM sys.objects t JOIN sys.columns c ON c.object_id=t.object_id
  WHERE t.schema_id=SCHEMA_ID('dbo') AND t.type IN ('U','V') AND t.is_ms_shipped=0
  ORDER BY t.name,c.column_id;
  SELECT name AS principal,type_desc AS kind FROM sys.database_principals WHERE name IN
     ('dbo','db_owner','db_datareader','xn_kefu','xn_audit','kefu_role') ORDER BY type_desc,name;
  SELECT r.name AS roleName,m.name AS [memberName] FROM sys.database_role_members rm JOIN sys.database_principals r
     ON r.principal_id=rm.role_principal_id JOIN sys.database_principals m ON m.principal_id=rm.member_principal_id
     WHERE m.name IN (N'xn_kefu',N'xn_audit');
  SELECT pr.name AS grantee,pe.permission_name AS [permission],pe.state_desc AS [state],OBJECT_NAME(pe.major_id) AS obj
    FROM sys.database_permissions pe JOIN sys.database_principals pr ON pe.grantee_principal_id=pr.principal_id
    WHERE pr.name IN (N'kefu_role',N'xn_kefu',N'xn_audit') AND pe.class=1;
  SELECT OBJECT_NAME(kc.parent_object_id) AS obj, c.name AS col
    FROM sys.key_constraints kc
    JOIN sys.index_columns ic ON ic.object_id=kc.parent_object_id AND ic.index_id=kc.unique_index_id
    JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
    WHERE kc.type='PK' AND OBJECT_SCHEMA_NAME(kc.parent_object_id)='dbo';
  SELECT OBJECT_NAME(fkc.parent_object_id) AS obj, pc.name AS col,
    OBJECT_NAME(fkc.referenced_object_id) AS refObj, rc.name AS refCol
    FROM sys.foreign_key_columns fkc
    JOIN sys.columns pc ON pc.object_id=fkc.parent_object_id AND pc.column_id=fkc.parent_column_id
    JOIN sys.columns rc ON rc.object_id=fkc.referenced_object_id AND rc.column_id=fkc.referenced_column_id
    WHERE OBJECT_SCHEMA_NAME(fkc.parent_object_id)='dbo';
  IF OBJECT_ID(N'dbo.Product',N'U') IS NOT NULL
    AND OBJECT_ID(N'dbo.Customer',N'U') IS NOT NULL
    AND OBJECT_ID(N'dbo.Orders',N'U') IS NOT NULL
    AND OBJECT_ID(N'dbo.OrderItem',N'U') IS NOT NULL
    AND COL_LENGTH(N'dbo.Product',N'ProductID') IS NOT NULL
    AND COL_LENGTH(N'dbo.Product',N'ProductName') IS NOT NULL
    AND COL_LENGTH(N'dbo.Product',N'Stock') IS NOT NULL
    AND COL_LENGTH(N'dbo.Product',N'Price') IS NOT NULL
    AND COL_LENGTH(N'dbo.Orders',N'OrderID') IS NOT NULL
    AND COL_LENGTH(N'dbo.Orders',N'CustomerID') IS NOT NULL
    AND COL_LENGTH(N'dbo.Orders',N'OrderTime') IS NOT NULL
    AND COL_LENGTH(N'dbo.Orders',N'Status') IS NOT NULL
    AND COL_LENGTH(N'dbo.Customer',N'CustomerID') IS NOT NULL
    AND COL_LENGTH(N'dbo.Customer',N'Name') IS NOT NULL
    EXEC(N'SELECT ProductID AS id,ProductName AS name,Stock AS stock,Price AS price FROM dbo.Product ORDER BY ProductID;
           SELECT o.OrderID AS id,c.Name AS customer,CONVERT(varchar(19),o.OrderTime,120) AS [time],o.Status AS status
           FROM dbo.Orders o JOIN dbo.Customer c ON o.CustomerID=c.CustomerID ORDER BY o.OrderID;');`
}

export function evaluateSchemaMatch(colRows=[],pkRows=[],fkRows=[],hasExtProp=false){
  const tableMap=new Map()
  const allUserTables=new Set()
  for(const row of colRows){
    const objType=String(row.objType||'U').trim().toUpperCase()
    if(objType!=='U')continue
    const tName=String(row.obj||'')
    if(!tName)continue
    allUserTables.add(tName)
    const key=tName.toLowerCase()
    if(!tableMap.has(key))tableMap.set(key,new Map())
    tableMap.get(key).set(String(row.col||'').toLowerCase(),String(row.dataType||'').toLowerCase())
  }
  const tablesFound=[]
  const missingTables=[]
  const columnMismatches=[]
  for(const [tableName,spec] of Object.entries(EXPECTED_SCHEMA)){
    const cols=tableMap.get(tableName.toLowerCase())
    if(!cols){
      missingTables.push(tableName)
      continue
    }
    tablesFound.push(tableName)
    for(const [colName,allowedTypes] of Object.entries(spec.columns)){
      const actualType=cols.get(colName.toLowerCase())
      if(!actualType){
        columnMismatches.push(`${tableName}.${colName} 缺失`)
      }else if(!allowedTypes.includes(actualType)){
        columnMismatches.push(`${tableName}.${colName} 类型不兼容（${actualType}）`)
      }
    }
  }
  const pkMap=new Map()
  for(const row of pkRows){
    const t=String(row.obj||'').toLowerCase()
    const c=String(row.col||'').toLowerCase()
    if(!t||!c)continue
    if(!pkMap.has(t))pkMap.set(t,new Set())
    pkMap.get(t).add(c)
  }
  const hasPrimaryKeys=pkRows.length>0&&Object.entries(EXPECTED_SCHEMA).every(([t,spec])=>{
    const set=pkMap.get(t.toLowerCase())
    return set&&spec.pk.every(c=>set.has(c.toLowerCase()))
  })
  const fkSet=new Set(fkRows.map(r=>`${String(r.obj||'').toLowerCase()}.${String(r.col||'').toLowerCase()}->${String(r.refObj||'').toLowerCase()}.${String(r.refCol||'').toLowerCase()}`))
  const hasForeignKeys=fkRows.length>0&&Object.entries(EXPECTED_SCHEMA).every(([t,spec])=>
    spec.fks.every(f=>fkSet.has(`${t.toLowerCase()}.${f.col.toLowerCase()}->${f.refTable.toLowerCase()}.${f.refCol.toLowerCase()}`))
  )
  const matched=missingTables.length===0&&columnMismatches.length===0
  let summary=''
  if(matched){
    summary=hasExtProp?'四表结构已核验（含课堂扩展标记）':'四表结构已核验（无课堂扩展标记）'
  }else if(tablesFound.length===0&&allUserTables.size===0){
    summary='空数据库（尚未建表）'
  }else{
    const parts=[]
    if(missingTables.length)parts.push('缺少表 '+missingTables.join('、'))
    if(columnMismatches.length)parts.push(columnMismatches.slice(0,2).join('；'))
    summary='结构不匹配：'+parts.join('；')
  }
  return {matched,tablesFound,missingTables,columnMismatches,hasPrimaryKeys,hasForeignKeys,summary,_userTableCount:allUserTables.size}
}

function emptySchemaMatch(summary='未联机，无法核验表结构'){
  return {
    matched:false,
    tablesFound:[],
    missingTables:Object.keys(EXPECTED_SCHEMA),
    columnMismatches:[],
    hasPrimaryKeys:false,
    hasForeignKeys:false,
    summary
  }
}

function fillDetails(db,sets,sid){
  const m=Object.fromEntries(objects(sets[0]).map(r=>[r.marker,r.val]))
  db.extendedProperties=m
  db.hasExtendedProperty=m['E24FourTables']==='StudentLab_v1'
  db.round=db.hasExtendedProperty?'StudentLab_v1':''
  db.owned=m['E24.Web']===sid&&m['E24.WorkspaceVersion']==='4'
  db.experimentId=m['E24.ExperimentId']||null
  db.safe=m['E24.Safe']||''
  db.before=m['E24.Before']||''
  const colRows=objects(sets[1])
  db.columns={}
  for(const c of colRows){
    const targetObj=Object.keys(C.fields).find(k=>k.toLowerCase()===String(c.obj||'').toLowerCase())
    if(!targetObj)continue
    if(!db.columns[targetObj]){
      db.columns[targetObj]=[]
      ;(String(c.objType||'U').trim()==='U'?db.tables:db.views).push(targetObj)
    }
    db.columns[targetObj].push(c.col+' ('+c.dataType+(asBool(c.nullable)?', null':', not null')+')')
  }
  db.principals=objects(sets[2])
  db.members=objects(sets[3])
  db.grants=objects(sets[4])

  // 兼容 5-9 个结果集（同时兼容含 PK/FK 结果集的新查询与简化 mock）。
  let pkRows=[],fkRows=[],storefront=[],orders=[]
  for(let i=5;i<sets.length;i++){
    const rs=sets[i]
    const cols=rs?.columns||[]
    if(cols.includes('refObj')&&cols.includes('refCol'))fkRows=objects(rs)
    else if(cols.length===2&&cols.includes('obj')&&cols.includes('col'))pkRows=objects(rs)
    else if(cols.includes('stock')&&cols.includes('price'))storefront=objects(rs)
    else if(cols.includes('customer')&&cols.includes('status'))orders=objects(rs)
  }
  const evaluated=evaluateSchemaMatch(colRows,pkRows,fkRows,db.hasExtendedProperty)
  db._userTableCount=evaluated._userTableCount
  delete evaluated._userTableCount
  db.schemaMatch=evaluated
  db.storefront=evaluated.matched?storefront:[]
  db.orders=evaluated.matched?orders:[]
}

function classifyDatabase(db,{root,isSpaceMember,hasCurrentRoundHistory}){
  const isRoot=db.name===root
  const isOnline=db.state==='ONLINE'
  const isRestoring=db.state==='RESTORING'
  const schemaOk=Boolean(db.schemaMatch?.matched)

  let ownership='foreign'
  let writeAllowed=false
  let readAllowed=false
  let isProtectedLegacy=false

  if(db.owned){
    ownership='active_round'
    writeAllowed=isRoot||isRestoring
    readAllowed=isOnline
    isProtectedLegacy=false
  }else if(isProtectedLegacyDbName(db.name)){
    ownership='protected_five'
    writeAllowed=false
    readAllowed=isOnline&&schemaOk
    isProtectedLegacy=true
  }else if(schemaOk){
    ownership='legacy_verified_lab'
    writeAllowed=false
    readAllowed=isOnline
    isProtectedLegacy=true
  }else if(isSpaceMember){
    ownership='schema_mismatch'
    writeAllowed=false
    readAllowed=false
    isProtectedLegacy=false
  }else{
    ownership='foreign'
    writeAllowed=false
    readAllowed=false
    isProtectedLegacy=false
  }

  const cap=(allowed,reason='')=>({allowed:Boolean(allowed),reason:allowed?'':reason})
  const capabilities={
    expand:cap(isOnline&&(readAllowed||ownership==='active_round'),
      !isOnline?DISABLED_REASONS.dbNotOnline:DISABLED_REASONS.schemaMismatch),
    selectReadOnly:cap(isOnline&&readAllowed&&schemaOk,
      !isOnline?DISABLED_REASONS.dbNotOnline:(ownership==='active_round'&&!schemaOk?DISABLED_REASONS.notInitialized:DISABLED_REASONS.schemaMismatch)),
    compareScripts:cap(isOnline&&readAllowed&&schemaOk,
      !isOnline?DISABLED_REASONS.dbNotOnline:(ownership==='active_round'&&!schemaOk?DISABLED_REASONS.notInitialized:DISABLED_REASONS.schemaMismatch)),
    properties:cap(true,''),
    backupHistory:cap(true,''),
    backup:cap(ownership==='active_round'&&isRoot&&isOnline&&(db.round==='StudentLab_v1'||schemaOk),
      isProtectedLegacy?DISABLED_REASONS.protectedReadOnly
      :!isRoot?DISABLED_REASONS.notRootDb
      :ownership!=='active_round'?DISABLED_REASONS.schemaMismatch
      :!isOnline?DISABLED_REASONS.dbNotOnline
      :DISABLED_REASONS.notInitialized),
    restoreTo:cap(!isRoot&&ownership==='active_round'&&isRestoring,
      DISABLED_REASONS.targetExists),
    writeScripts:cap(ownership==='active_round'&&isRoot&&isOnline,
      isProtectedLegacy?DISABLED_REASONS.protectedReadOnly
      :!isRoot?DISABLED_REASONS.notRootDb
      :!isOnline?DISABLED_REASONS.dbNotOnline
      :DISABLED_REASONS.schemaMismatch),
    changeRecoveryModel:cap(ownership==='active_round'&&isRoot&&isOnline&&!hasCurrentRoundHistory,
      isProtectedLegacy?DISABLED_REASONS.protectedReadOnly
      :!isRoot?DISABLED_REASONS.notRootDb
      :hasCurrentRoundHistory?DISABLED_REASONS.recoveryLocked
      :DISABLED_REASONS.dbNotOnline),
    createDatabase:cap(false,DISABLED_REASONS.targetExists)
  }

  const disabledReasons={}
  for(const [k,v] of Object.entries(capabilities)){
    if(!v.allowed&&v.reason)disabledReasons[k]=v.reason
  }

  db.exists=true
  db.ownership=ownership
  db.writeAllowed=writeAllowed
  db.readAllowed=readAllowed
  db.isProtectedLegacy=isProtectedLegacy
  db.capabilities=capabilities
  db.disabledReasons=disabledReasons
  delete db._userTableCount
  return db
}

function sameBaseHeader(d,i){
  if(!d||!i||d.type!=='D'||d.copy||i.type!=='I')return false
  const cp=decimal(d.checkpoint)
  if(cp<=0n)return false
  if(decimal(i.base)!==cp||decimal(i.diffBase)!==cp)return false
  if(d.guid&&i.baseGuid&&String(d.guid).toLowerCase()!==String(i.baseGuid).toLowerCase())return false
  return true
}

function normalizeDiskEntry(raw,mounts,spaceId){
  const file=raw.file||raw.id||''
  const name=raw.name||winPath.basename(file)
  const dir=raw.dir||(file?winPath.dirname(file)+'\\':'')
  const ext=raw.ext||(name.toLowerCase().endsWith('.trn')?'.trn':'.bak')
  const mount=mounts.find(m=>normPath(file).startsWith(normPath(m.path)))
  const status=raw.status||(raw.error?(raw.code==='EACCES'||raw.code==='EPERM'?'permission_denied':'missing'):'ok')
  const isCurrentRun=typeof raw.isCurrentRun==='boolean'?raw.isCurrentRun:(raw.runScope==='current_run'||raw.historyState==='current_round')
  const entry={
    id:file,
    file,
    name,
    dir,
    mountId:raw.mountId||mount?.id||'backup-0',
    ext,
    fileType:raw.fileType||(ext==='.trn'?'事务日志备份 (.trn)':'数据库备份 (.bak)'),
    bytes:status==='ok'||status==='history_incomplete'?numOrNull(raw.bytes):null,
    modified:raw.modified||'',
    mtimeMs:raw.mtimeMs??null,
    attributes:raw.attributes||'只读 · 真实备份文件',
    readOnly:true,
    source:raw.source||'real_disk',
    sourceMode:raw.sourceMode||raw.source||'real_disk',
    status,
    fileStatus:raw.fileStatus||status,
    statusLabel:raw.statusLabel||STATUS_LABELS[status]||'正常',
    error:raw.error||'',
    historyState:raw.historyState||'file_without_complete_history',
    historyIds:Array.isArray(raw.historyIds)?[...raw.historyIds]:[],
    backupSetId:raw.backupSetId||(Array.isArray(raw.historyIds)&&raw.historyIds[0]?String(raw.historyIds[0]):''),
    backupSetGuid:raw.backupSetGuid||'',
    dbGuid:raw.dbGuid||'',
    ownerTag:raw.ownerTag||'',
    databaseName:raw.databaseName||'',
    backupType:raw.backupType||(ext==='.trn'?'L':''),
    chainVerified:Boolean(raw.chainVerified),
    chainStatus:raw.chainStatus||(raw.chainVerified?'chain_verified':(status==='missing'||status==='moved'||status==='permission_denied'?'missing_file':'unverified')),
    isCurrentRun,
    runScope:isCurrentRun?'current_run':'historical',
    experimentId:raw.experimentId||null,
    spaceId:raw.spaceId||spaceId||'default'
  }
  entry.diagnostics=raw.diagnostics||buildFileDiagnostics(entry)
  return entry
}

function parseHeaderRow(row,filePath,diskEntry){
  const typeMap={1:'D',5:'I',2:'L'}
  const type=typeMap[Number(row.BackupType)]||''
  const position=Number(row.Position||1)
  const guid=String(row.BackupSetGUID||row.BackupSetUUID||'')
  const hashId=createHash('sha256').update(`${filePath.toLowerCase()}#${position}#${guid}`).digest('hex').slice(0,10)
  return {
    id:`hdr:${hashId}`,
    type,
    copy:asBool(row.IsCopyOnly),
    label:String(row.BackupName||winPath.basename(filePath)),
    file:filePath,
    position,
    size:numOrNull(row.CompressedBackupSize??row.BackupSize),
    logicalSize:numOrNull(row.BackupSize),
    start:String(row.BackupStartDate||''),
    finish:String(row.BackupFinishDate||''),
    first:String(row.FirstLSN||''),
    last:String(row.LastLSN||''),
    checkpoint:String(row.CheckpointLSN||''),
    base:String(row.DatabaseBackupLSN||''),
    diffBase:row.DifferentialBaseLSN?String(row.DifferentialBaseLSN):null,
    baseGuid:row.DifferentialBaseGUID?String(row.DifferentialBaseGUID):null,
    guid,
    fork:String(row.RecoveryForkID||row.LastRecoveryForkGUID||''),
    family:String(row.FamilyGUID||''),
    bulk:asBool(row.HasBulkLoggedData),
    damaged:asBool(row.IsDamaged),
    checks:asBool(row.HasBackupChecksums),
    dbGuid:String(row.DatabaseGUID||''),
    databaseName:String(row.DatabaseName||''),
    diskBytes:diskEntry?.bytes??null,
    fileStatus:diskEntry?.status||'ok',
    historyState:'file_without_complete_history',
    historyStateLabel:HISTORY_STATE_LABELS.file_without_complete_history,
    chainStatus:'unverified',
    chainReason:DISABLED_REASONS.chainUnverified,
    source:'disk_header'
  }
}

function buildSpaceObject({spaceId,rootDb,mode='real',ownership='clean_ready',readOnly=false,isDefault=false,isProtectedLegacy=false,createdAt='',sid=null,backupSubdir=''}){
  const label=mode==='simulation'
    ?'模拟数据库'
    :(isDefault?`标准实验库 (${rootDb})`:`独立实验空间 ${rootDb}`)
  return {
    spaceId,
    label,
    rootDb,
    databases:C.suffixes.map(s=>rootDb+s),
    backupPrefix:rootDb,
    backupSubdir,
    mode,
    ownership,
    readOnly,
    isDefault,
    isProtectedLegacy,
    createdAt:createdAt||C.clock(),
    sid
  }
}

function createFixtureDriver(fixture){
  const data=typeof fixture==='string'?JSON.parse(readFileSync(fixture,'utf8')):fixture
  if(typeof data?.query==='function'){
    return {query:data.query,io:data.io,stop:data.stop||(()=>{}),isMockFixture:true}
  }
  const query=async(db,sql)=>{
    if(typeof data?.handleQuery==='function')return data.handleQuery(db,sql)
    const text=Array.isArray(sql)?sql.map(b=>b.sql).join('\nGO\n'):String(sql)
    if(/SERVERPROPERTY\('ProductVersion'\)/i.test(text)){
      const info=data.info||{
        version:'15.0.2000.5',edition:'Developer Edition (Mock Fixture)',
        serverId:'LOCAL-FIXTURE',userId:'0x01',
        backupDir:'D:\\SQLServer2019\\Backup\\',dataDir:'D:\\SQLServer2019\\Data\\',logDir:'D:\\SQLServer2019\\Log\\',
        canCreate:'1',now:C.clock(new Date(),true)
      }
      const dbs=data.databases||[]
      const hist=data.history||[]
      const rest=data.restores||[]
      return {
        connected:true,error:false,database:db,completed:1,elapsedMs:1,messages:[],
        results:[
          {columns:Object.keys(info),rows:[Object.values(info)]},
          {columns:['name','state','model','dbGuid','family','logicalName','physical','fileType'],rows:dbs.flatMap(d=>
            (d.physicalFiles||[{logicalName:d.name,physical:(info.dataDir||'D:\\SQLServer2019\\Data\\')+d.name+'.mdf',fileType:0},{logicalName:d.name+'_log',physical:(info.logDir||'D:\\SQLServer2019\\Log\\')+d.name+'_log.ldf',fileType:1}]).map(f=>[
              d.name,d.state||'ONLINE',d.model||'FULL',d.dbGuid||null,d.family||null,f.logicalName,f.physical,f.fileType
            ])
          )},
          {columns:['id','databaseName','type','copy','label','ownerTag','file','position','size','logicalSize','start','finish','first','last','checkpoint','base','diffBase','baseGuid','guid','fork','family','bulk','damaged','checks','dbGuid'],
            rows:hist.map(h=>[h.id,h.databaseName||'XiangNong_Lab',h.type,h.copy?'1':'0',h.label||'',h.ownerTag||'',h.file,h.position??1,h.size??0,h.logicalSize??0,h.start||'',h.finish||'',h.first||'',h.last||'',h.checkpoint||'',h.base||'',h.diffBase??null,h.baseGuid??null,h.guid||'',h.fork||'',h.family||'',h.bulk?'1':'0',h.damaged?'1':'0',h.checks?'1':'0',h.dbGuid||''])},
          {columns:['dest','backupId','recovered','point','restoreType'],rows:rest.map(r=>[r.dest,r.backupId,r.recovered?'1':'0',r.point||null,r.restoreType||'D'])}
        ]
      }
    }
    if(/sys\.extended_properties/i.test(text)){
      const d=(data.databases||[]).find(x=>x.name===db)||{}
      const ext=Object.entries(d.extendedProperties||{}).map(([k,v])=>[k,v])
      const cols=(d.schemaColumns||[]).map(c=>[c.obj,c.col,c.dataType,c.nullable?'1':'0',c.objType||'U'])
      const pks=(d.pks||[]).map(p=>[p.obj,p.col])
      const fks=(d.fks||[]).map(f=>[f.obj,f.col,f.refObj,f.refCol])
      const results=[
        {columns:['marker','val'],rows:ext},
        {columns:['obj','col','dataType','nullable','objType'],rows:cols},
        {columns:['principal','kind'],rows:(d.principals||[]).map(p=>[p.principal,p.kind])},
        {columns:['roleName','memberName'],rows:(d.members||[]).map(m=>[m.roleName,m.memberName])},
        {columns:['grantee','permission','state','obj'],rows:(d.grants||[]).map(g=>[g.grantee,g.permission,g.state,g.obj])},
        {columns:['obj','col'],rows:pks},
        {columns:['obj','col','refObj','refCol'],rows:fks}
      ]
      if(d.storefront)results.push({columns:['id','name','stock','price'],rows:d.storefront.map(r=>[r.id,r.name,r.stock,r.price])})
      if(d.orders)results.push({columns:['id','customer','time','status'],rows:d.orders.map(r=>[r.id,r.customer,r.time,r.status])})
      return {connected:true,error:false,database:db,completed:1,elapsedMs:1,messages:[],results}
    }
    if(/sys\.dm_os_file_exists/i.test(text)){
      const matches=[...text.matchAll(/sys\.dm_os_file_exists\(N'([^']+)'\)/gi)]
      const filesMap=data.diskFiles||{}
      const results=matches.map(([,p])=>{
        const exists=Object.keys(filesMap).some(k=>normPath(k)===normPath(p))
        return {columns:['file_exists'],rows:[[exists?'1':'0']]}
      })
      return {connected:true,error:false,database:db,completed:1,elapsedMs:1,messages:[],results}
    }
    if(/RESTORE\s+HEADERONLY/i.test(text)){
      const m=/FROM\s+DISK=N'([^']+)'/i.exec(text)
      const p=m?.[1]||''
      const entry=Object.entries(data.headers||{}).find(([k])=>normPath(k)===normPath(p))?.[1]
      if(!entry)return {connected:true,error:true,database:db,completed:0,elapsedMs:1,results:[],messages:[{kind:'error',number:3201,text:'找不到指定的备份介质。'}]}
      const rows=Array.isArray(entry)?entry:[entry]
      const columns=Object.keys(rows[0]||{})
      return {connected:true,error:false,database:db,completed:1,elapsedMs:1,messages:[],results:[{columns,rows:rows.map(r=>columns.map(c=>r[c]))}]}
    }
    if(/RESTORE\s+FILELISTONLY/i.test(text)){
      const m=/FROM\s+DISK=N'([^']+)'/i.exec(text)
      const p=m?.[1]||''
      const entry=Object.entries(data.fileLists||{}).find(([k])=>normPath(k)===normPath(p))?.[1]
        ||[{LogicalName:'XiangNong_Lab',PhysicalName:'D:\\SQLServer2019\\Data\\XiangNong_Lab.mdf',Type:'D',Size:8388608},
           {LogicalName:'XiangNong_Lab_log',PhysicalName:'D:\\SQLServer2019\\Log\\XiangNong_Lab_log.ldf',Type:'L',Size:8388608}]
      const columns=Object.keys(entry[0])
      return {connected:true,error:false,database:db,completed:1,elapsedMs:1,messages:[],results:[{columns,rows:entry.map(r=>columns.map(c=>r[c]))}]}
    }
    return {connected:true,error:false,database:db,completed:1,elapsedMs:1,messages:[],results:[]}
  }
  const filesMap=data.diskFiles||{}
  const dirs=new Set((data.diskDirs||['D:\\SQLServer2019\\Backup\\','D:\\SQLServer2019\\Data\\','D:\\SQLServer2019\\Log\\']).map(d=>normPath(d).replace(/\\+$/,'')))
  const io=data.io||{
    lstatSync(p){
      const key=normPath(p).replace(/\\+$/,'')
      if(dirs.has(key))return {isDirectory:()=>true,isFile:()=>false,isSymbolicLink:()=>false,nlink:1,size:0,mtime:new Date(),mtimeMs:Date.now()}
      const hit=Object.entries(filesMap).find(([k])=>normPath(k)===normPath(p))?.[1]
      if(!hit){const err=Error('ENOENT');err.code='ENOENT';throw err}
      if(hit.errorCode){const err=Error(hit.errorCode);err.code=hit.errorCode;throw err}
      const mtime=new Date(hit.mtimeMs||Date.now())
      return {isDirectory:()=>false,isFile:()=>true,isSymbolicLink:()=>false,nlink:1,size:hit.bytes??4096,mtime,mtimeMs:mtime.getTime()}
    },
    realpathSync(p){return p},
    readdirSync(p){
      const prefix=normPath(p).replace(/\\+$/,'')+'\\'
      const out=[]
      for(const k of Object.keys(filesMap)){
        const nk=normPath(k)
        if(!nk.startsWith(prefix))continue
        const rest=k.slice(prefix.length)
        if(!rest.includes('\\'))out.push(rest)
      }
      return out
    }
  }
  return {query,io,stop:()=>{},isMockFixture:true}
}

export function engine({qa=false,query:customQuery,io:customIo,fixture=null,instanceName}={}){
  const fixtureDriver=!customQuery&&fixture?createFixtureDriver(fixture):null
  const worker=customQuery?{query:customQuery,stop:()=>{}}:(fixtureDriver||bridge({instanceName}))
  const query=worker.query
  const effectiveIo=customIo||fixtureDriver?.io||undefined
  const mockFixture=Boolean(fixtureDriver||customQuery?.isMockFixture)
  const serverLabel=instanceName||defaultInstance

  const marks=new Map()          // sid -> { checked, safe, before }
  const sessions=new Map()       // sid -> { activeSpaceId, mode, experimentId, createdSpaces: Map<spaceId, LabSpace> }
  const verifiedChains=new Map() // sid -> Set<backupIdOrFileKey>
  const ownershipRegistry=createOwnershipRegistry()
  const stores=new WeakMap()

  function getSession(sid){
    let s=sessions.get(sid)
    if(!s){
      s={activeSpaceId:'default',mode:'real',experimentId:null,createdSpaces:new Map()}
      sessions.set(sid,s)
    }
    return s
  }

  function resolveSpaceId(sid,opts){
    if(qa)return 'qa'
    const explicit=typeof opts==='string'?opts:(opts?.spaceId||'')
    if(explicit){
      if(explicit==='default'||explicit===globalThis.Course24.database)return 'default'
      const canonical=canonicalizeSpaceId(explicit)
      assert(canonical&&SPACE_PREFIX_RE.test(canonical),'独立实验空间编号无效：'+explicit)
      return canonical
    }
    return getSession(sid).activeSpaceId||'default'
  }

  async function meta(sid,opts={}){
    const spaceId=resolveSpaceId(sid,opts)
    const root=identity(sid,qa,spaceId==='default'||spaceId==='qa'?'':spaceId)
    const session=getSession(sid)
    const experimentId=opts?.experimentId||session.experimentId||null
    if(opts?.experimentId)session.experimentId=opts.experimentId
    const list=C.suffixes.map(s=>root+s)
    const names=list.map(lit).join(',')
    const raw=check(await query('master',infoQuery+historyQuery(root,names))).results
    const info=objects(raw[0])[0]
    const engineKey=createHash('sha256').update(info.serverId+'|'+info.userId).digest('hex').slice(0,16)

    // 发现所有已有保护库、新版可读空间（XiangNong_Lab_02+）及兼容旧版空间（XN24_S*）根目录
    const allDbRows=objects(raw[1])
    const discoveredSpaceRoots=new Set()
    const allDbMap=new Map()
    for(const row of allDbRows){
      if(!allDbMap.has(row.name)){
        allDbMap.set(row.name,{name:row.name,state:row.state,model:row.model,dbGuid:row.dbGuid,family:row.family,physicalFiles:[],logical:[]})
      }
      const entry=allDbMap.get(row.name)
      if(row.physical)entry.physicalFiles.push(row.physical)
      if(row.logicalName)entry.logical.push(row.logicalName)
      const baseRoot=extractSpaceRootFromDbName(row.name)
      if(baseRoot)discoveredSpaceRoots.add(baseRoot)
    }
    for(const spId of session.createdSpaces.keys())discoveredSpaceRoots.add(spId)

    const subdirs=[...discoveredSpaceRoots]
    const store=localFiles(info,{io:effectiveIo,qa,spaceId:qa?'qa':spaceId,root,subdirs,sourceMode:mockFixture?'mock_fixture':'real_disk'})
    const {paths,mounts}=store
    const mem=marks.get(sid)||{}

    const protectedDbsPresent=PROTECTED_LEGACY_DBS.filter(name=>allDbMap.has(name))
    const out={
      root,
      spaceId:qa?'qa':spaceId,
      experimentId,
      mode:session.mode,
      mockFixture,
      engineKey,
      mounts:mounts.map(m=>({
        id:m.id,
        path:m.path,
        parentPath:m.parentPath,
        label:m.label||winPath.basename(m.path.replace(/\\+$/,''))||m.path,
        readOnly:true,
        error:m.error||'',
        status:m.status||(m.error?(m.error.includes('权限')?'permission_denied':'missing'):'ok')
      })),
      checked:mem.checked===engineKey,
      context:globalThis.Course24.scope('local',sid,createHash('sha256').update(engineKey+'|'+root+'|'+sid).digest('hex').slice(0,20)),
      version:info.version,
      edition:info.edition,
      now:info.now,
      server:serverLabel,
      paths,
      canCreate:asBool(info.canCreate),
      safe:mem.safe||'',
      before:mem.before||'',
      databases:[],
      allDiscoveredDatabases:[...allDbMap.values()].map(d=>({
        name:d.name,
        state:d.state,
        model:d.model,
        dbGuid:d.dbGuid,
        family:d.family,
        physicalFiles:[...d.physicalFiles],
        spaceId:extractSpaceRootFromDbName(d.name)||'default'
      })),
      history:[],
      restores:[],
      existingFiles:[],
      protectedDbsPresent,
      discoveredSpaceRoots:[...discoveredSpaceRoots].sort(),
      capabilities:{},
      disabledReasons:{}
    }
    stores.set(out,store)

    // 填充当前活跃空间的数据库列表
    for(const dbName of list){
      const rawDb=allDbMap.get(dbName)
      if(!rawDb)continue
      const db={
        name:rawDb.name,
        state:rawDb.state,
        model:rawDb.model,
        dbGuid:rawDb.dbGuid,
        family:rawDb.family,
        files:rawDb.physicalFiles.map(p=>store.showFile(p)),
        logical:[...rawDb.logical],
        tables:[],
        views:[],
        columns:{},
        principals:[],
        members:[],
        grants:[],
        storefront:[],
        orders:[],
        applied:[],
        round:'',
        hasExtendedProperty:false,
        schemaMatch:emptySchemaMatch(),
        owned:false,
        safe:'',
        before:''
      }
      out.databases.push(db)
    }

    const src=dbAt(out,root)
    if(src&&src.state!=='ONLINE'){
      src.schemaMatch=emptySchemaMatch('原库 '+root+' 当前未联机（'+src.state+'）')
    }

    for(const db of out.databases){
      if(db.state==='ONLINE'){
        const res=check(await query(db.name,detailsQuery()))
        fillDetails(db,res.results,sid)
        if(db===src){
          if(db.safe)out.safe=db.safe
          if(db.before)out.before=db.before
        }
      }
    }

    // 处理 msdb 备份历史（保留所有 6 类状态，绝不静默丢弃原生 SSMS 或先前轮次记录）
    const rawHistory=objects(raw[2])
    const verifiedSet=verifiedChains.get(sid)||new Set()
    const rawOwnerTags=new Map()

    for(const h of rawHistory){
      const projected=store.project(out,h.file,h.type,{knownClassroomDb:true})
      const displayFile=projected||h.file||''
      const ownerTag=h.ownerTag||''
      const idStr=String(h.id)
      rawOwnerTags.set(idStr,ownerTag)
      const entry={
        id:idStr,
        type:String(h.type||'').trim(),
        copy:asBool(h.copy),
        label:h.label||'',
        file:displayFile,
        position:Number(h.position||1),
        size:numOrNull(h.size),
        logicalSize:numOrNull(h.logicalSize),
        start:h.start||'',
        finish:h.finish||'',
        first:String(h.first||''),
        last:String(h.last||''),
        checkpoint:String(h.checkpoint||''),
        base:String(h.base||''),
        diffBase:h.diffBase?String(h.diffBase):null,
        baseGuid:h.baseGuid?String(h.baseGuid):null,
        guid:String(h.guid||''),
        fork:String(h.fork||''),
        family:String(h.family||''),
        bulk:asBool(h.bulk),
        damaged:asBool(h.damaged),
        checks:asBool(h.checks),
        dbGuid:String(h.dbGuid||''),
        databaseName:h.databaseName||root,
        diskBytes:null,
        fileStatus:'missing',
        historyState:'history_without_file',
        historyStateLabel:HISTORY_STATE_LABELS.history_without_file,
        chainStatus:'unverified',
        chainReason:DISABLED_REASONS.chainUnverified,
        source:'msdb',
        _projected:Boolean(projected)
      }
      out.history.push(entry)
    }

    out.restores=objects(raw[3]).filter(row=>backupAt(out,row.backupId))
    for(const db of out.databases){
      db.applied=out.restores.filter(r=>r.dest===db.name).map(r=>String(r.backupId))
      if(db.state==='RESTORING'&&src){
        const expected=store.targetFiles(out,db.name)
        const physical=allDbMap.get(db.name)?.physicalFiles||[]
        db.owned=src.owned&&db.applied.length>0&&physical.length===2&&expected.every((p,i)=>normPath(p)===normPath(physical[i]))&&
          out.restores.filter(r=>r.dest===db.name).every(r=>!asBool(r.recovered))
      }
    }

    // 真实磁盘扫描 + 与 msdb 全外连接
    const rawDisk=store.inventory(out)||[]
    out.disk=rawDisk.map(item=>normalizeDiskEntry(item,out.mounts,out.spaceId))
    const diskByPath=new Map(out.disk.map(d=>[normPath(d.file),d]))

    // 为每条 msdb 历史关联磁盘状态与 6 态分类
    for(const h of out.history){
      const key=normPath(h.file)
      let d=diskByPath.get(key)
      if(!d&&!h._projected){
        // msdb 记录指向非授权目录或文件已移走
        d=normalizeDiskEntry({
          file:h.file,
          status:'moved',
          source:'msdb_only',
          error:DISABLED_REASONS.fileMissing,
          databaseName:h.databaseName,
          backupType:h.type
        },out.mounts,out.spaceId)
      }else if(!d){
        d=normalizeDiskEntry({
          file:h.file,
          status:'missing',
          source:'msdb_only',
          error:DISABLED_REASONS.fileMissing,
          databaseName:h.databaseName,
          backupType:h.type
        },out.mounts,out.spaceId)
        out.disk.push(d)
        diskByPath.set(key,d)
      }
      const ownerTag=rawOwnerTags.get(h.id)||''
      h.ownerTag=ownerTag
      h.backupSetId=h.id
      h.diskBytes=d.bytes
      h.fileStatus=d.status
      const isFileBad=d.status==='missing'||d.status==='moved'||d.status==='permission_denied'
      const isChainVerified=verifiedSet.has(h.id)||verifiedSet.has(key)
      const matchesCurrentTag=ownerTag==='E24-'+sid&&(!src?.dbGuid||!h.dbGuid||h.dbGuid===src.dbGuid)

      if(isFileBad){
        h.historyState='history_without_file'
        h.chainStatus='missing_file'
        h.chainReason=d.status==='permission_denied'?DISABLED_REASONS.permissionDenied:DISABLED_REASONS.fileMissing
      }else if(isChainVerified){
        h.historyState='chain_verified'
        h.chainStatus='chain_verified'
        h.chainReason='已通过文件头与恢复链核验'
      }else if(matchesCurrentTag){
        h.historyState='current_round'
        h.chainStatus='unverified'
        h.chainReason='本轮已创建备份，还原前将核验文件头与恢复链'
      }else if(ownerTag.startsWith('E24-')){
        h.historyState='prior_round'
        h.chainStatus='unverified'
        h.chainReason=DISABLED_REASONS.chainUnverified
      }else{
        h.historyState='native_ssms'
        h.chainStatus='unverified'
        h.chainReason=DISABLED_REASONS.chainUnverified
      }
      h.historyStateLabel=HISTORY_STATE_LABELS[h.historyState]
      h.isCurrentRun=Boolean(matchesCurrentTag&&!isFileBad&&(h.historyState==='current_round'||h.historyState==='chain_verified'))
      h.runScope=h.isCurrentRun?'current_run':'historical'
      h.experimentId=h.isCurrentRun?out.experimentId:null
      h.diagnostics=buildFileDiagnostics({
        ...h,
        status:h.fileStatus,
        chainVerified:h.historyState==='chain_verified',
        sourceMode:d.sourceMode||d.source
      })
      delete h._projected

      if(!d.historyIds.includes(h.id))d.historyIds.push(h.id)
      if(!d.backupSetId)d.backupSetId=h.id
      if(!d.backupSetGuid&&h.guid)d.backupSetGuid=h.guid
      if(!d.dbGuid&&h.dbGuid)d.dbGuid=h.dbGuid
      if(!d.ownerTag&&ownerTag)d.ownerTag=ownerTag
      if(!d.databaseName&&h.databaseName)d.databaseName=h.databaseName
      if(!d.backupType&&h.type)d.backupType=h.type
      d.historyState=h.historyState
      d.chainVerified=h.historyState==='chain_verified'
      d.chainStatus=h.chainStatus
      d.isCurrentRun=Boolean(d.isCurrentRun||h.isCurrentRun)
      d.runScope=d.isCurrentRun?'current_run':'historical'
      if(h.isCurrentRun&&out.experimentId)d.experimentId=out.experimentId
      if(d.status==='history_incomplete'&&h.source==='msdb'){
        d.status='ok'
        d.fileStatus='ok'
        d.statusLabel=STATUS_LABELS.ok
      }
      d.diagnostics=buildFileDiagnostics(d)
    }

    // 对磁盘存在但 msdb 无完整记录的合法课堂备份文件，补充 file_without_complete_history 条目
    for(const d of out.disk){
      if(d.historyIds.length===0&&d.source!=='msdb_only'){
        const isChainVerified=verifiedSet.has(normPath(d.file))
        const hState=isChainVerified?'chain_verified':'file_without_complete_history'
        const diskId='disk:'+createHash('sha256').update(normPath(d.file)).digest('hex').slice(0,8)
        d.historyState=hState
        d.chainVerified=isChainVerified
        d.chainStatus=isChainVerified?'chain_verified':'unverified'
        d.isCurrentRun=false
        d.runScope='historical'
        if(d.status==='ok'&&!isChainVerified){
          d.status='history_incomplete'
          d.fileStatus='history_incomplete'
          d.statusLabel=STATUS_LABELS.history_incomplete
        }
        d.historyIds=[diskId]
        d.backupSetId=diskId
        d.diagnostics=buildFileDiagnostics(d)
        out.history.push({
          id:diskId,
          backupSetId:diskId,
          type:d.backupType||(d.ext==='.trn'?'L':''),
          copy:false,
          label:d.name,
          file:d.file,
          position:1,
          size:null,
          logicalSize:null,
          start:'',
          finish:d.modified||'',
          first:'',
          last:'',
          checkpoint:'',
          base:'',
          diffBase:null,
          baseGuid:null,
          guid:'',
          fork:'',
          family:'',
          bulk:false,
          damaged:false,
          checks:false,
          dbGuid:'',
          ownerTag:'',
          databaseName:d.databaseName||'',
          diskBytes:d.bytes,
          fileStatus:d.status,
          historyState:hState,
          historyStateLabel:HISTORY_STATE_LABELS[hState],
          chainStatus:isChainVerified?'chain_verified':'unverified',
          chainReason:isChainVerified?'已通过文件头与恢复链核验':DISABLED_REASONS.chainUnverified,
          isCurrentRun:false,
          runScope:'historical',
          experimentId:null,
          diagnostics:d.diagnostics,
          source:'disk_header'
        })
      }
    }

    // 统一诚实文件过滤元数据（绝不伪装过滤后的空列表为物理目录为空）
    const filterSummary=filterFilesByScope(out.disk,{scope:'current_run',experimentId:out.experimentId,spaceId:out.spaceId})
    out.fileFilterMeta={
      scope:filterSummary.scope,
      filteredToCurrentRun:filterSummary.filteredToCurrentRun,
      currentRunCount:filterSummary.currentRunCount,
      historicalCount:filterSummary.historicalCount,
      totalCount:filterSummary.totalCount,
      experimentId:filterSummary.experimentId,
      spaceId:filterSummary.spaceId,
      honestFilterNotice:filterSummary.honestFilterNotice
    }

    // 分类每个数据库并生成 capabilities / disabledReasons
    const hasCurrentRoundHistory=out.history.some(h=>h.historyState==='current_round'||(h.historyState==='chain_verified'&&rawOwnerTags.get(h.id)==='E24-'+sid))
    for(const db of out.databases){
      classifyDatabase(db,{root,isSpaceMember:list.includes(db.name),hasCurrentRoundHistory})
    }

    // 空间级能力与禁用原因
    const hasAnyDbInSpace=out.databases.length>0
    const rootDb=dbAt(out,root)
    const spaceCaps={
      createDatabase:{
        allowed:!hasAnyDbInSpace&&out.checked&&out.canCreate,
        reason:hasAnyDbInSpace?DISABLED_REASONS.targetExists
          :!out.canCreate?'当前账号缺少创建数据库权限，请检查 SQL Server 权限或切换模拟环境。'
          :!out.checked?'请先成功执行 00-检查环境.sql，再新建课堂库。'
          :''
      },
      backup:rootDb?rootDb.capabilities.backup:{allowed:false,reason:DISABLED_REASONS.noActiveDb},
      writeScripts:rootDb?rootDb.capabilities.writeScripts:{allowed:false,reason:DISABLED_REASONS.noActiveDb}
    }
    out.capabilities=spaceCaps
    out.disabledReasons=Object.fromEntries(Object.entries(spaceCaps).filter(([,v])=>!v.allowed&&v.reason).map(([k,v])=>[k,v.reason]))

    // 探测 4 个默认名在 SQL 服务侧是否存在（供备份防覆盖提示）
    if(paths.backup?.[0]){
      const probes=[root+'.bak',root+'_diff.bak',root+'_Log1.trn',root+'_Log2.trn'].map(name=>paths.backup[0]+name)
      const pSql=probes.map(p=>`SELECT file_exists FROM sys.dm_os_file_exists(${lit(store.locate(out,p,p.endsWith('.trn')?'L':'D'))});`).join('\n')
      const pr=await query('master',pSql).catch(()=>({error:true}))
      if(!pr.error&&Array.isArray(pr.results)){
        pr.results.forEach((rs,i)=>{if(asBool(objects(rs)[0]?.file_exists))out.existingFiles.push(probes[i].toLowerCase())})
      }
    }

    // 同步当前空间信息
    out.activeSpace=buildSpaceObject({
      spaceId:out.spaceId,
      rootDb:root,
      mode:session.mode,
      ownership:rootDb?rootDb.ownership:(out.spaceId==='default'&&protectedDbsPresent.length?'protected_five':'clean_ready'),
      readOnly:rootDb?!rootDb.writeAllowed:(out.spaceId==='default'&&protectedDbsPresent.length>0),
      isDefault:out.spaceId==='default',
      isProtectedLegacy:rootDb?rootDb.isProtectedLegacy:(out.spaceId==='default'&&protectedDbsPresent.length>0),
      createdAt:session.createdSpaces.get(out.spaceId)?.createdAt||'',
      sid:rootDb?.owned?sid:null
    })

    return out
  }

  function validatePerform(before,request){
    const base=before.root
    assert(request&&typeof request.op==='string','缺少操作。')

    if(request.op==='create'){
      assert(!isProtectedLegacyDbName(base)||!before.databases.length,DISABLED_REASONS.targetExists)
      assert(!before.databases.length,DISABLED_REASONS.targetExists)
      assert(before.checked===true,'请先在本次服务中成功执行 00-检查环境.sql。')
      assert(request.target===base&&!dbAt(before,base),'仅能新建 '+base+' 空库；同名库已存在时绝不覆盖。')
      assert(Object.hasOwn(C.models,request.model),'恢复模式未选。')
      return {}
    }

    if(request.op==='exec'){
      assert(typeof request.text==='string'&&request.text.length<=48000,'编辑区内容过长或为空。')
      const out=C.sqlId(request.text,scripts,base)
      if(request.db!=='master'){
        const d=dbAt(before,request.db)
        assert(d,'找不到数据库 '+request.db+'。请先新建或完成还原并刷新对象资源管理器。')
        assert(d.state==='ONLINE',request.db+' 当前为 '+d.state+'，不能查询。')
      }
      if(['01','02','05','06','08'].includes(out.id)){
        const src=dbAt(before,base)
        assert(src,'找不到原库 '+base+'。'+DISABLED_REASONS.noActiveDb)
        assert(src.state==='ONLINE',base+' 当前未联机。')
        assert(src.ownership==='active_round'&&src.writeAllowed===true,
          src.isProtectedLegacy?DISABLED_REASONS.protectedReadOnly:DISABLED_REASONS.schemaMismatch)
      }
      if(['03','04','07'].includes(out.id)){
        const n=({'03':2,'04':3,'07':4})[out.id]
        for(const s of C.suffixes.slice(0,n)){
          const targetDb=dbAt(before,base+s)
          assert(targetDb,'找不到数据库 '+base+s+'。请先完成还原并刷新。')
          assert(targetDb.state==='ONLINE',base+s+' 当前未联机（'+targetDb.state+'）。')
          assert(targetDb.readAllowed===true&&targetDb.schemaMatch?.matched===true,DISABLED_REASONS.schemaMismatch)
        }
        return out
      }
      if(out.id!=='00'&&!out.read?.info&&!out.read?.time){
        const db=dbAt(before,request.db)
        assert(db&&db.state==='ONLINE',DISABLED_REASONS.dbNotOnline)
        if(out.id==='read'){
          assert(db.readAllowed===true&&db.schemaMatch?.matched===true,
            db.ownership==='active_round'&&!db.schemaMatch?.matched?DISABLED_REASONS.notInitialized:DISABLED_REASONS.schemaMismatch)
        }else{
          assert(db.name===base,'请在左上角数据库下拉框选中原库 '+base+'。')
          if(out.id!=='01'){
            assert(db.round==='StudentLab_v1'||db.schemaMatch?.matched,DISABLED_REASONS.notInitialized)
          }
        }
      }
      if(out.id==='01'){
        const db=dbAt(before,base)
        assert(!db.tables?.length,'只在新建的空库运行一次，已有表时请停止。')
        assert(db.model==='FULL','请先在数据库属性的“选项”页将恢复模式设为完整（FULL）。')
      }
      if(out.id==='06'){
        assert(before.safe&&request.confirmIncident===true,'必须先执行 05 并确认本轮误改价演练。')
      }
      return out
    }

    const src=dbAt(before,base)
    assert(src,DISABLED_REASONS.noActiveDb)
    assert(src.state==='ONLINE',base+' 当前未联机。')
    assert(src.ownership==='active_round'&&src.writeAllowed===true,DISABLED_REASONS.protectedReadOnly)

    if(request.op==='model'){
      assert(request.db===base&&Object.hasOwn(C.models,request.model),'仅能调整原库恢复模式。')
      assert(src.capabilities?.changeRecoveryModel?.allowed===true,src.disabledReasons?.changeRecoveryModel||DISABLED_REASONS.recoveryLocked)
      return {}
    }

    assert(src.round==='StudentLab_v1'||src.schemaMatch?.matched,DISABLED_REASONS.notInitialized)

    if(request.op==='backup'){
      assert(request.db===base&&Object.hasOwn(C.kinds,request.kind),DISABLED_REASONS.notRootDb)
      assert(!request.tail&&!request.replace,'本课保持原库在线，请勿覆盖介质或备份尾日志使原库离线。')
      assert(request.kind!=='I'||!request.copy,'差异备份不可选“仅复制”。')
      assert(request.kind!=='L'||src.model!=='SIMPLE',DISABLED_REASONS.simpleRecovery)
      assert(request.kind==='D'||before.history.some(b=>b.type==='D'&&!b.copy&&b.historyState!=='history_without_file'),
        '请先完成第一次常规完整备份，再做差异或日志备份。')
      assert(typeof request.label==='string'&&/^[A-Za-z0-9 ._\-\u4e00-\u9fff]{1,64}$/.test(request.label),'备份集名称限 1–64 个字符。')
      assert(['default','compress','plain'].includes(request.compression),'请选择压缩方式。')
      C.fileCheck(before,request)
      return {}
    }

    assert(request.op==='restore','网页不支持该操作。')
    assert(!request.tail&&!request.replace,'本课还原到新库并保留原库在线，禁止使用 REPLACE 覆盖现有数据库或备份结尾日志。')
    const slot=C.suffixes.findIndex(s=>base+s===request.target)
    assert(slot>0,'目标须为 '+base+'_Full、'+base+'_Diff 或 '+base+'_Time，绝不覆盖原库。')
    const current=dbAt(before,request.target)
    if(current){
      assert(!current.isProtectedLegacy,DISABLED_REASONS.targetExists)
      assert(current.state==='RESTORING'&&current.applied?.length,'目标库已联机，不能继续前滚（3117）。')
      assert(current.ownership==='active_round','该还原目标无法核实本轮归属，已停止。')
    }else{
      assert(!isProtectedLegacyDbName(request.target)||src.ownership==='active_round',DISABLED_REASONS.targetExists)
    }
    return C.validate(before,request,scripts)
  }

  async function perform(sid,request,opts={}){
    const spaceId=opts?.spaceId||request?.spaceId
    const before=await meta(sid,{spaceId})
    assert(request.engineKey===before.engineKey,'实例或当前 Windows 身份已改变，需重新连接。')
    const store=stores.get(before)
    const resolvedReq=store.resolve(before,request)
    const prepared=validatePerform(before,resolvedReq)
    const {root}=before
    let res

    if(resolvedReq.op==='exec'){
      const db=resolvedReq.db
      if(prepared.id==='06'&&before.safe&&before.now.slice(0,19)<=before.safe){
        await new Promise(r=>setTimeout(r,1500))
      }
      const rawParts=prepared.batches||[{sql:prepared.read.sql,start:1}]
      const needsAdapt=root!=='XiangNong_Lab'
      const parts=needsAdapt?rawParts.map(b=>({...b,sql:b.sql.replaceAll('XiangNong_Lab',root)})):rawParts
      res=await query(db,parts)
      res.id=prepared.id
      if(prepared.id==='00'){
        if(!res.error){
          const cur=marks.get(sid)||{}
          cur.checked=before.engineKey;marks.set(sid,cur)
        }
        const row=res.results[0]?.rows?.[0]
        if(row){row[0]=before.server;row[2]=before.paths.backup[0]}
      }
      if(!res.error&&prepared.id==='05'){
        const t=C.listing(res.results,'请记住这个恢复时间')[0]?.请记住这个恢复时间
        if(t){
          const cur=marks.get(sid)||{};cur.safe=t;marks.set(sid,cur)
          try{await query(root,`IF NOT EXISTS(SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N'E24.Safe') EXEC sys.sp_addextendedproperty @name=N'E24.Safe',@value=${lit(t)};`)}catch{}
        }
      }
      if(!res.error&&prepared.id==='06'){
        const cur=marks.get(sid)||{}
        const tRes=await query('master',`SELECT CONVERT(varchar(19),GETDATE(),120) AS t;`).catch(()=>null)
        cur.before=tRes?.results?.[0]?.rows?.[0]?.[0]||C.clock()
        marks.set(sid,cur)
        try{await query(root,`IF NOT EXISTS(SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N'E24.Before') EXEC sys.sp_addextendedproperty @name=N'E24.Before',@value=${lit(cur.before)};`)}catch{}
      }
    }else if(resolvedReq.op==='create'){
      const [data,log]=store.targetFiles(before,root,true)
      const expProp=before.experimentId
        ?`\nEXEC [${root}].sys.sp_addextendedproperty @name=N'E24.ExperimentId', @value=${lit(before.experimentId)};`
        :''
      const body=`IF DB_ID(${lit(root)}) IS NOT NULL THROW 51103,N'库名已存在，绝不覆盖。',1;
${noFile(data)}
${noFile(log)}
GO
CREATE DATABASE [${root}] ON PRIMARY (NAME=${lit(root)}, FILENAME=${lit(data)})
    LOG ON (NAME=${lit(root+'_log')}, FILENAME=${lit(log)});
GO
EXEC [${root}].sys.sp_addextendedproperty @name=N'E24.Web', @value=${lit(sid)};
EXEC [${root}].sys.sp_addextendedproperty @name=N'E24.WorkspaceVersion', @value=N'4';
EXEC [${root}].sys.sp_addextendedproperty @name=N'E24.SpaceId', @value=${lit(before.spaceId)};${expProp}
ALTER DATABASE [${root}] SET RECOVERY ${resolvedReq.model};`
      res=await query('master',body)
    }else if(resolvedReq.op==='model'){
      res=await query('master','ALTER DATABASE ['+root+'] SET RECOVERY '+resolvedReq.model+';')
    }else if(resolvedReq.op==='backup'){
      res=await backup(before,sid,resolvedReq)
    }else if(resolvedReq.op==='restore'){
      res=await restore(before,resolvedReq,prepared)
    }

    try{
      res.meta=await meta(sid,{spaceId,experimentId:opts?.experimentId||request?.experimentId})
      if(!res.error){
        postcheck(res,resolvedReq)
        // 多因子服务端归属登记（绝不凭名称或前缀推断）
        if(resolvedReq.op==='create'||resolvedReq.op==='restore'){
          const targetName=resolvedReq.target||resolvedReq.db||res.meta.root
          const createdDb=dbAt(res.meta,targetName)
          const rawDisc=res.meta.allDiscoveredDatabases?.find(d=>d.name===targetName)
          if(createdDb?.owned){
            ownershipRegistry.registerDatabase({
              dbName:createdDb.name,
              spaceId:res.meta.spaceId,
              sid,
              experimentId:res.meta.experimentId,
              engineKey:res.meta.engineKey,
              dbGuid:createdDb.dbGuid||'',
              family:createdDb.family||'',
              physicalFiles:rawDisc?.physicalFiles||createdDb.files||[]
            })
          }
        }else if(resolvedReq.op==='backup'){
          const h=res.meta.history.find(x=>normPath(x.file)===normPath(resolvedReq.file)&&x.source==='msdb')
          const d=res.meta.disk.find(x=>normPath(x.file)===normPath(resolvedReq.file))
          if(h){
            ownershipRegistry.registerBackupFile({
              file:h.file,
              name:d?.name,
              spaceId:res.meta.spaceId,
              dbName:h.databaseName||res.meta.root,
              sid,
              experimentId:res.meta.experimentId,
              engineKey:res.meta.engineKey,
              backupSetId:h.id,
              backupSetGuid:h.guid||'',
              dbGuid:h.dbGuid||'',
              bytes:d?.bytes??null,
              mtimeMs:d?.mtimeMs??null,
              ownerTag:h.ownerTag||('E24-'+sid)
            })
          }
        }
      }
    }catch(error){
      res.error=true
      res.messages=res.messages||[]
      res.messages.push({kind:'error',text:'已提交，后续核对失败。'+error.message+' 请刷新并查证后再操作。'})
    }
    return res
  }

  async function backup(m,sid,r){
    const root=m.root,store=stores.get(m)
    const physical=store.locate(m,r.file,r.kind)
    store.assertNew(physical)
    const opts=['NOINIT',r.checksum?'CHECKSUM':'NO_CHECKSUM','STATS=25','NAME='+lit(r.label),'DESCRIPTION='+lit('E24-'+sid)]
    if(r.kind==='I')opts.push('DIFFERENTIAL')
    if(r.copy)opts.push('COPY_ONLY')
    if(r.compression!=='default')opts.push(r.compression==='compress'?'COMPRESSION':'NO_COMPRESSION')
    const cmd=`${noFile(physical)}
BACKUP ${r.kind==='L'?'LOG':'DATABASE'} [${root}] TO DISK=${lit(physical)} WITH ${opts.join(', ')};`+
      (r.verify?`\nGO\nRESTORE VERIFYONLY FROM DISK=${lit(physical)} WITH FILE=1${r.checksum?',CHECKSUM':''};`:'')
    return query('master',cmd)
  }

  function resolvePhysicalForRead(store,m,file){
    if(typeof store.locateRead==='function'){
      const res=store.locateRead(m,file)
      return typeof res==='string'?res:res.physical
    }
    return store.locate(m,file,String(file).toLowerCase().endsWith('.trn')?'L':'D')
  }

  async function readHeaders(m,ids){
    assert(Array.isArray(ids)&&ids.length>0&&ids.length<=40&&new Set(ids).size===ids.length,'请选择课堂备份文件。')
    const store=stores.get(m)
    return Promise.all(ids.map(async id=>{
      const h=backupAt(m,id)
      C.available(m,h)
      const file=resolvePhysicalForRead(store,m,h.file)
      const headers=check(await query('master','RESTORE HEADERONLY FROM DISK='+lit(file)+';'))
      const hd=objects(headers.results[0]).find(row=>Number(row.Position)===Number(h.position))
      assert(hd&&hd.DatabaseName===m.root&&hd.BackupSetGUID===h.guid&&String(hd.FirstLSN)===String(h.first)&&String(hd.LastLSN)===String(h.last)&&
        Number(hd.BackupType)===({D:1,I:5,L:2})[h.type],'文件内数据库名、备份集标识、类型或完整 LSN 与历史不符。')
      return h.id
    }))
  }

  async function inspectBackup({sid,engineKey,spaceId,files=[],selectedPositions,target,point}={}){
    const m=await meta(sid,{spaceId})
    if(engineKey)assert(engineKey===m.engineKey,'实例已更换，请重新核对课堂目录。')
    assert(Array.isArray(files)&&files.length>0&&files.length<=40,'请选择要核验的备份文件。')
    const store=stores.get(m)
    const diskByPath=new Map(m.disk.map(d=>[normPath(d.file),d]))
    const inspectedFiles=[]
    const parsedSets=[]
    const chainErrors=[]
    const targetConflicts=[]
    let missingFile=false

    for(const displayFile of files){
      const existingDisk=diskByPath.get(normPath(displayFile))
      if(existingDisk&&(existingDisk.status==='missing'||existingDisk.status==='moved'||existingDisk.status==='permission_denied')){
        missingFile=true
        inspectedFiles.push(existingDisk)
        chainErrors.push({
          code:existingDisk.status==='permission_denied'?'PERMISSION_DENIED':'FILE_MISSING',
          message:existingDisk.error||(existingDisk.status==='permission_denied'?DISABLED_REASONS.permissionDenied:DISABLED_REASONS.fileMissing),
          file:displayFile
        })
        continue
      }
      let physical=''
      try{
        physical=resolvePhysicalForRead(store,m,displayFile)
      }catch(err){
        missingFile=true
        chainErrors.push({code:'UNAUTHORIZED_PATH',message:err.message,file:displayFile})
        continue
      }
      const diskEntry=existingDisk||normalizeDiskEntry({file:displayFile,status:'ok'},m.mounts,m.spaceId)
      inspectedFiles.push(diskEntry)
      const hdrRes=await query('master','RESTORE HEADERONLY FROM DISK='+lit(physical)+';')
      if(hdrRes.error){
        missingFile=true
        chainErrors.push({
          code:'HEADER_READ_FAILED',
          message:classroomMessage(hdrRes.messages?.map(x=>x.text).join('；')||'无法读取备份文件头。',hdrRes.messages?.[0]?.number),
          file:displayFile
        })
        continue
      }
      const rows=objects(hdrRes.results[0])
      if(!rows.length){
        chainErrors.push({code:'EMPTY_MEDIA',message:'备份文件中不包含有效的备份集头信息。',file:displayFile})
        continue
      }
      for(const row of rows){
        const entry=parseHeaderRow(row,displayFile,diskEntry)
        // 如果与 msdb 中已有条目匹配，继承其 backup_set_id 与属性
        const matchedMsdb=m.history.find(h=>h.source==='msdb'&&normPath(h.file)===normPath(displayFile)&&Number(h.position)===entry.position)
        if(matchedMsdb){
          entry.id=matchedMsdb.id
          entry.source='msdb'
        }
        parsedSets.push(entry)
      }
    }

    // 多备份集筛选
    let activeSets=parsedSets
    if(Array.isArray(selectedPositions)&&selectedPositions.length>0){
      activeSets=selectedPositions.map(sel=>
        parsedSets.find(s=>normPath(s.file)===normPath(sel.file)&&Number(s.position)===Number(sel.position))
      ).filter(Boolean)
      if(activeSets.length!==selectedPositions.length){
        chainErrors.push({code:'POSITION_NOT_FOUND',message:'所选备份集位置在媒体文件中不存在。'})
      }
    }

    // FILELISTONLY 检查（基于首个完整备份）
    let fileList=[]
    const firstFull=activeSets.find(s=>s.type==='D')
    if(firstFull){
      try{
        const physical=resolvePhysicalForRead(store,m,firstFull.file)
        const flRes=await query('master',`RESTORE FILELISTONLY FROM DISK=${lit(physical)} WITH FILE=${Number(firstFull.position)};`)
        if(!flRes.error){
          fileList=objects(flRes.results[0]).map(f=>({
            logicalName:String(f.LogicalName||''),
            physicalName:String(f.PhysicalName||''),
            type:String(f.Type||'').toUpperCase()==='L'?'L':'D',
            size:numOrNull(f.Size)||0
          }))
          if(!(fileList.length===2&&fileList[0].type==='D'&&fileList[1].type==='L')){
            chainErrors.push({code:'FILELIST_INVALID',message:'备份文件布局不属于双文件练习库。',file:firstFull.file})
          }
        }else{
          chainErrors.push({code:'FILELIST_FAILED',message:'无法读取备份文件逻辑文件清单（FILELISTONLY）。',file:firstFull.file})
        }
      }catch(err){
        chainErrors.push({code:'FILELIST_FAILED',message:err.message,file:firstFull.file})
      }
    }

    // 恢复链顺序与 LSN 连续性核验
    if(activeSets.length===0&&!missingFile){
      chainErrors.push({code:'NO_BACKUP_SETS',message:'未解析到可用的备份集。'})
    }else if(activeSets.length>0){
      const first=activeSets[0]
      if(first.type!=='D'||first.copy){
        // 选择设备时还未必已填写最终目标。单独的差异文件不能建新库，但可续接本轮未联机的完整基线。
        // 仍按单文件校验失败返回。只有客户端针对最终目标重新通过 plan 才能消除此提示；
        // 提交时 validatePerform 再查归属、已还原前缀和文件头，绝不凭候选库允许写入。
        const mayContinue=first.type==='I'&&activeSets.length===1&&first.source==='msdb'&&
          m.databases.some(db=>{
            if(db.state!=='RESTORING'||db.ownership!=='active_round'||!db.owned||!db.applied?.length)return false
            const saved=backupAt(m,first.id)
            if(!saved||!saved.guid||saved.guid!==first.guid||saved.databaseName!==m.root)return false
            try{C.plan(m,[first.id],'',db.applied);return true}catch{return false}
          })
        chainErrors.push({code:mayContinue?'CHAIN_INVALID':'INVALID_START',message:'不能单独还原差异、日志或仅复制备份到新库，必须先选常规完整备份作为起点（3118）。',file:first.file})
      }
      let next=decimal(first.last)
      let seenDiff=false,seenLog=false
      for(const [i,h] of activeSets.entries()){
        if(h.damaged){
          chainErrors.push({code:'DAMAGED_BACKUP',message:'备份集已损坏，无法用于还原。',file:h.file})
        }
        if(h.databaseName&&first.databaseName&&h.databaseName.toLowerCase()!==first.databaseName.toLowerCase()){
          chainErrors.push({code:'DB_MISMATCH',message:`备份集数据库名不一致（${h.databaseName} 与 ${first.databaseName}）。`,file:h.file})
        }
        if(h.family&&first.family&&h.family.toLowerCase()!==first.family.toLowerCase()){
          chainErrors.push({code:'FAMILY_MISMATCH',message:'备份集不属于同一数据库家族（FamilyGUID 不符）。',file:h.file})
        }
        if(h.fork&&first.fork&&h.fork.toLowerCase()!==first.fork.toLowerCase()){
          chainErrors.push({code:'FORK_MISMATCH',message:'备份集不在同一恢复分支（RecoveryForkGUID 不符）。',file:h.file})
        }
        if(i===0)continue
        if(h.type==='D'){
          chainErrors.push({code:'DUPLICATE_FULL',message:'完整备份只能作为还原序列起点，不能放在后续位置。',file:h.file})
        }else if(h.type==='I'){
          if(seenLog||seenDiff){
            chainErrors.push({code:'WRONG_ORDER',message:'请先还原匹配的差异备份，再接续事务日志，且差异备份不必逐份累加。',file:h.file})
          }
          if(!sameBaseHeader(first,h)){
            chainErrors.push({code:'DIFF_BASE_MISMATCH',message:'差异备份基线不符（CheckpointLSN 与 DatabaseBackupLSN / DifferentialBaseLSN / DifferentialBaseGUID 不匹配）。',file:h.file})
          }
          seenDiff=true
        }else if(h.type==='L'){
          const hFirst=decimal(h.first)
          const hLast=decimal(h.last)
          if(next>0n&&hFirst>0n&&hFirst>next){
            chainErrors.push({code:'LOG_GAP_4305',message:'日志链存在缺口，此日志起点过晚（4305），请补齐中间事务日志。',file:h.file})
          }else if(next>0n&&hLast>0n&&hLast<=next){
            chainErrors.push({code:'LOG_TOO_EARLY_4326',message:'此事务日志过早（4326），不能靠这份日志继续前滚。',file:h.file})
          }
          seenLog=true
        }
        if(decimal(h.last)>0n)next=decimal(h.last)
      }

      if(point){
        if(!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(point)){
          chainErrors.push({code:'INVALID_STOPAT',message:'请输入完整的日期与 24 小时制时间，如 2026-12-15 10:29:15。'})
        }else{
          const logs=activeSets.filter(h=>h.type==='L')
          const covering=logs.find(h=>h.finish>=point)
          if(!logs.length||!covering){
            chainErrors.push({code:'STOPAT_NOT_COVERED',message:'所选事务日志未覆盖目标恢复时间点。'})
          }else if(covering.bulk){
            chainErrors.push({code:'STOPAT_BULK_4327',message:'含最小日志记录变更的日志段不能在段内做时间点还原（4327）。',file:covering.file})
          }else if(covering!==activeSets.at(-1)){
            chainErrors.push({code:'STOPAT_EXTRA_LOGS',message:'目标时间点之后还有多余事务日志，请取消勾选。'})
          }
        }
      }
    }

    // 目标数据库与目标物理文件路径冲突检查（绝不自动启用 REPLACE）
    if(target){
      const existingTarget=dbAt(m,target)
      const isProtectedTarget=isProtectedLegacyDbName(target)&&existingTarget?.ownership!=='active_round'
      if(isProtectedTarget&&m.protectedDbsPresent.some(n=>n.toLowerCase()===target.toLowerCase())){
        targetConflicts.push({code:'PROTECTED_TARGET',message:DISABLED_REASONS.targetExists})
      }else if(existingTarget){
        if(!(existingTarget.ownership==='active_round'&&existingTarget.state==='RESTORING')){
          targetConflicts.push({code:'TARGET_DB_EXISTS',message:DISABLED_REASONS.targetExists})
        }
      }else if(C.suffixes.some(s=>m.root+s===target)){
        // 检查目标 .mdf / .ldf 是否已存在冲突
        try{
          const [dataFile,logFile]=store.targetFiles(m,target,false)
          const probeRes=await query('master',
            `SELECT file_exists FROM sys.dm_os_file_exists(${lit(dataFile)});\nSELECT file_exists FROM sys.dm_os_file_exists(${lit(logFile)});`
          ).catch(()=>({error:true}))
          if(!probeRes.error&&Array.isArray(probeRes.results)){
            if(asBool(objects(probeRes.results[0])[0]?.file_exists)){
              targetConflicts.push({code:'TARGET_DATA_FILE_CONFLICT',message:'目标数据文件（.mdf）已存在，为防覆盖已阻止还原。'})
            }
            if(asBool(objects(probeRes.results[1])[0]?.file_exists)){
              targetConflicts.push({code:'TARGET_LOG_FILE_CONFLICT',message:'目标日志文件（.ldf）已存在，为防覆盖已阻止还原。'})
            }
          }
        }catch(err){
          targetConflicts.push({code:'TARGET_PATH_ERROR',message:err.message})
        }
      }
    }

    const chainStatus=missingFile?'missing_file':(chainErrors.length===0&&activeSets.length>0?'chain_verified':'chain_broken')
    const chainValid=chainStatus==='chain_verified'&&targetConflicts.length===0
    const checked=[]

    if(chainStatus==='chain_verified'){
      let vSet=verifiedChains.get(sid)
      if(!vSet){vSet=new Set();verifiedChains.set(sid,vSet)}
      for(const s of activeSets){
        s.historyState='chain_verified'
        s.historyStateLabel=HISTORY_STATE_LABELS.chain_verified
        s.chainStatus='chain_verified'
        s.chainReason='已通过文件头与恢复链核验'
        vSet.add(s.id)
        vSet.add(normPath(s.file))
        checked.push(s.id)
      }
    }else{
      const reasonText=chainErrors[0]?.message||DISABLED_REASONS.chainUnverified
      for(const s of activeSets){
        s.chainStatus=chainStatus
        s.chainReason=reasonText
      }
    }

    return {
      root:m.root,
      engineKey:m.engineKey,
      files:inspectedFiles,
      backupSets:activeSets,
      fileList,
      chainValid,
      chainStatus,
      chainErrors,
      targetConflicts,
      checked
    }
  }

  async function media({sid,engineKey,spaceId,ids,files,dir,scope='current_run',experimentId}={}){
    const m=await meta(sid,{spaceId,experimentId})
    if(engineKey)assert(engineKey===m.engineKey,'实例已更换，请重新核对课堂目录。')
    let checked=[]
    let backupSets
    if(Array.isArray(files)&&files.length>0){
      const inspected=await inspectBackup({sid,engineKey:m.engineKey,spaceId,files})
      checked=inspected.checked
      backupSets=inspected.backupSets
    }else if(Array.isArray(ids)&&ids.length>0){
      checked=await readHeaders(m,ids)
    }
    const rawDisk=dir?m.disk.filter(d=>normPath(d.dir)===normPath(dir)):m.disk
    const expId=experimentId??m.experimentId??null
    const filteredDisk=filterFilesByScope(rawDisk,{scope,experimentId:expId,spaceId:m.spaceId})
    const filteredHist=filterFilesByScope(m.history,{scope,experimentId:expId,spaceId:m.spaceId})
    return {
      root:m.root,
      engineKey:m.engineKey,
      disk:filteredDisk.items,
      items:filteredDisk.items,
      mounts:m.mounts,
      history:filteredHist.items,
      checked,
      backupSets,
      scope:filteredDisk.scope,
      filteredToCurrentRun:filteredDisk.filteredToCurrentRun,
      currentRunCount:filteredDisk.currentRunCount,
      historicalCount:filteredDisk.historicalCount,
      totalCount:filteredDisk.totalCount,
      experimentId:filteredDisk.experimentId,
      spaceId:filteredDisk.spaceId,
      honestFilterNotice:filteredDisk.honestFilterNotice
    }
  }

  async function restore(m,r,confirm){
    const {root}=m,target=r.target,store=stores.get(m)
    const first=confirm.seq[0],db=dbAt(m,root)
    assert(!r.replace,'禁止使用 REPLACE 覆盖现有数据库。')
    const mediaClause=h=>` FROM DISK=${lit(resolvePhysicalForRead(store,m,h.file))} WITH FILE=${Number(h.position)}`
    const selected=r.ids.map(id=>backupAt(m,id))
    await readHeaders(m,r.ids)
    const steps=[]
    const [data,log]=store.targetFiles(m,target,!confirm.current)
    if(!confirm.current){
      const set=check(await query('master','RESTORE FILELISTONLY'+mediaClause(first)+';'))
      const files=objects(set.results[0])
      assert(files.length===2&&files[0].Type==='D'&&files[1].Type==='L','备份文件布局不属于双文件练习库。')
      steps.push(`IF DB_ID(${lit(target)}) IS NOT NULL THROW 51105,N'目标库已存在，禁止覆盖。',1;
${noFile(data)}
${noFile(log)}`)
    }
    const continuation=()=>`IF NOT EXISTS (SELECT 1 FROM sys.databases WHERE name=${lit(target)} AND state_desc='RESTORING')
    THROW 51106,N'目标未处于正在还原状态，请先刷新。',1;`
    for(const [i,h] of selected.entries()){
      const opts=[r.recover&&i===selected.length-1?'RECOVERY':'NORECOVERY']
      if(h.checks)opts.push('CHECKSUM')
      if(h.type==='D')opts.push('MOVE '+lit(db.logical[0])+' TO '+lit(data),'MOVE '+lit(db.logical[1])+' TO '+lit(log))
      else steps.push(continuation())
      if(h.type==='L'&&r.point)opts.push('STOPAT='+lit(r.point.replace(' ','T')))
      steps.push(`RESTORE ${h.type==='L'?'LOG':'DATABASE'} [${target}]${mediaClause(h)}, ${opts.join(', ')}, STATS=25;`)
    }
    return query('master',steps.map(sql=>({sql})))
  }

  function postcheck(res,r){
    const m=res.meta
    if(r.op==='backup'){
      const h=m.history.find(h=>normPath(h.file)===normPath(r.file)&&h.source==='msdb')
      assert(h&&h.type===r.kind,'未查到相应的 msdb 备份记录。')
      const file=C.available(m,h)
      res.results.push(C.group(['名称','类型','备份集编号','位置','备份集字节数','文件字节数','文件修改时间','完成时间','课堂文件','CheckpointLSN','DatabaseBackupLSN','FirstLSN','LastLSN','BackupSetGUID','DifferentialBaseGUID'],
        [[h.label,C.kinds[h.type],h.id,h.position,h.size,file.bytes,file.modified,h.finish,h.file,h.checkpoint,h.base,h.first,h.last,h.guid,h.baseGuid]]))
    }
    if(['restore','model','create'].includes(r.op)){
      const db=dbAt(m,r.target||r.db)
      assert(db?.owned===true,'未确认目标库的本轮归属。请停止操作并复核实例状态。')
      if(r.op==='restore')assert(db.state===(r.recover?'ONLINE':'RESTORING'),'实际状态为 '+db.state+'。')
      else assert(db.model===r.model,'实际恢复模式为 '+db.model+'。')
      res.results.push(C.group(['数据库','状态','恢复模式','数据文件','日志文件'],[[db.name,db.state,db.model,...db.files]]))
    }
  }

  async function listSpaces(sid){
    const session=getSession(sid)
    let m=null
    try{m=await meta(sid,{spaceId:session.activeSpaceId})}catch{}
    const protectedDbs=m?.protectedDbsPresent||[]
    const spaces=[]
    const defaultProtected=protectedDbs.length>0&&!(m?.spaceId==='default'&&dbAt(m,'XiangNong_Lab')?.owned)
    spaces.push(buildSpaceObject({
      spaceId:'default',
      rootDb:globalThis.Course24?.database||'XiangNong_Lab',
      mode:'real',
      ownership:defaultProtected?'protected_five':(m?.spaceId==='default'&&dbAt(m,'XiangNong_Lab')?.owned?'active_round':'clean_ready'),
      readOnly:defaultProtected,
      isDefault:true,
      isProtectedLegacy:defaultProtected,
      sid:m?.spaceId==='default'&&dbAt(m,'XiangNong_Lab')?.owned?sid:null
    }))

    const seen=new Set(['default'])
    for(const spId of (m?.discoveredSpaceRoots||[])){
      if(seen.has(spId))continue
      seen.add(spId)
      const saved=session.createdSpaces.get(spId)
      spaces.push(saved||buildSpaceObject({
        spaceId:spId,
        rootDb:spId,
        mode:'real',
        ownership:'legacy_verified_lab',
        readOnly:true,
        isDefault:false,
        isProtectedLegacy:true
      }))
    }
    for(const [spId,sp] of session.createdSpaces.entries()){
      if(seen.has(spId))continue
      seen.add(spId)
      spaces.push(sp)
    }

    return {
      activeSpaceId:session.activeSpaceId,
      defaultRoot:globalThis.Course24?.database||'XiangNong_Lab',
      spaces,
      protectedDbs
    }
  }

  async function createSpace(sid,{prefix,experimentId}={}){
    identity(sid,qa)
    const session=getSession(sid)
    if(experimentId)session.experimentId=experimentId
    const currentMeta=await meta(sid,{spaceId:'default',experimentId:session.experimentId})
    const usedRoots=new Set([
      ...currentMeta.discoveredSpaceRoots,
      ...(currentMeta.allDiscoveredDatabases||[]).map(d=>extractSpaceRootFromDbName(d.name)).filter(Boolean),
      ...session.createdSpaces.keys()
    ])
    const chosen=allocateNextSpaceId(usedRoots,{prefix})
    const space=buildSpaceObject({
      spaceId:chosen,
      rootDb:chosen,
      mode:'real',
      ownership:'clean_ready',
      readOnly:false,
      isDefault:false,
      isProtectedLegacy:false,
      createdAt:C.clock(),
      sid
    })
    session.createdSpaces.set(chosen,space)
    session.activeSpaceId=chosen
    session.mode='real'
    ownershipRegistry.registerSpace({
      spaceId:chosen,
      rootDb:chosen,
      sid,
      experimentId:session.experimentId,
      engineKey:currentMeta.engineKey,
      createdAt:space.createdAt
    })
    const nextMeta=await meta(sid,{spaceId:chosen,experimentId:session.experimentId})
    const status=await envStatus(sid,{spaceId:chosen,_meta:nextMeta})
    return {space,meta:nextMeta,envStatus:status}
  }

  async function selectSpace(sid,spaceId,opts={}){
    identity(sid,qa)
    const canonical=spaceId==='default'?'default':canonicalizeSpaceId(spaceId)
    assert(canonical==='default'||(canonical&&SPACE_PREFIX_RE.test(canonical)),'无效的实验空间编号：'+spaceId)
    const session=getSession(sid)
    session.activeSpaceId=canonical
    session.mode='real'
    if(opts?.experimentId)session.experimentId=opts.experimentId
    const nextMeta=await meta(sid,{spaceId:canonical,experimentId:session.experimentId})
    const status=await envStatus(sid,{spaceId:canonical,_meta:nextMeta})
    return {activeSpace:nextMeta.activeSpace,meta:nextMeta,envStatus:status}
  }

  async function setMode(sid,mode){
    identity(sid,qa)
    assert(mode==='real'||mode==='simulation','无效的环境模式：'+mode)
    const session=getSession(sid)
    session.mode=mode
    const status=await envStatus(sid,{spaceId:session.activeSpaceId})
    return {mode,envStatus:status}
  }

  async function envStatus(sid,opts={}){
    const session=getSession(sid)
    const checkedAt=C.clock()
    if(session.mode==='simulation'){
      const simSpace=buildSpaceObject({
        spaceId:'simulation',
        rootDb:globalThis.Course24?.database||'XiangNong_Lab',
        mode:'simulation',
        ownership:'simulation',
        readOnly:false,
        isDefault:false,
        isProtectedLegacy:false,
        createdAt:checkedAt,
        sid
      })
      return {
        adapterId:'db-env-adapter',
        courseId:'database',
        episodeId:'E24',
        checkedAt,
        nonDestructive:true,
        mockFixture,
        mode:'simulation',
        sqlConnected:false,
        overallStatus:'ready',
        issueCount:0,
        blockingCount:0,
        statusBannerText:'当前为模拟数据库模式',
        honestNotice:'当前运行在内置四表模拟沙盒中，不连接也不修改本机 SQL Server。',
        protectedLegacyDetected:false,
        protectedDbsPresent:[],
        canCreateSpace:false,
        activeSpace:simSpace,
        recommendedActions:['create_space','view_existing'],
        checks:[{
          id:'sim-mode',
          title:'模拟数据库沙盒',
          status:'ready',
          affectsTeaching:false,
          summary:'内置四表模拟数据库已就绪（非真实 SQL Server）',
          detail:'可完整演练建表、备份、差异、日志时间点还原与权限演示，不产生真实磁盘改动。',
          actionHint:'如需连接真实实例，请切换回真实数据库模式。',
          canContinueRehearsal:true,
          category:'service'
        }]
      }
    }

    let m=opts._meta||null
    let connError=null
    if(!m){
      try{m=await meta(sid,{spaceId:opts.spaceId})}
      catch(err){connError=err}
    }

    if(connError||!m){
      const msg=classroomMessage(connError?.message||'无法连接到本机 SQL Server 实例。')
      const fallbackSpace=buildSpaceObject({
        spaceId:session.activeSpaceId||'default',
        rootDb:session.activeSpaceId&&session.activeSpaceId!=='default'?session.activeSpaceId:'XiangNong_Lab',
        mode:'real',
        ownership:'clean_ready',
        readOnly:true,
        isDefault:(session.activeSpaceId||'default')==='default',
        isProtectedLegacy:false,
        createdAt:checkedAt,
        sid:null
      })
      return {
        adapterId:'db-env-adapter',
        courseId:'database',
        episodeId:'E24',
        checkedAt,
        nonDestructive:true,
        mockFixture,
        mode:'real',
        sqlConnected:false,
        overallStatus:'offline',
        issueCount:1,
        blockingCount:1,
        statusBannerText:'本机 SQL Server 未连接',
        honestNotice:msg+' 当前不能执行真实数据库操作，请先核查服务状态或切换模拟环境。',
        protectedLegacyDetected:false,
        protectedDbsPresent:[],
        canCreateSpace:false,
        activeSpace:fallbackSpace,
        recommendedActions:['use_simulation'],
        checks:[{
          id:'sql-service',
          title:'本机 SQL Server 连接',
          status:'offline',
          affectsTeaching:true,
          summary:msg,
          detail:'连接 master 或只读查询系统视图失败，未进行任何写入。',
          actionHint:'请确认 SQL Server 服务已启动且当前 Windows 身份有登录权限，或点击【使用模拟环境】。',
          canContinueRehearsal:true,
          category:'service'
        }]
      }
    }

    const checks=[]
    checks.push({
      id:'sql-service',
      title:'SQL Server 实例连接',
      status:'ready',
      affectsTeaching:false,
      summary:mockFixture
        ?'离线夹具验证环境（未连接真实 SQL Server）'
        :`已连接 ${m.server}（${m.version}）`,
      detail:mockFixture
        ?'当前为离线夹具验证数据，仅用于自动化测试与界面演示。'
        :`引擎版本 ${m.version}，${m.edition}。`,
      actionHint:'',
      canContinueRehearsal:true,
      category:'service'
    })

    const protectedLegacyDetected=m.protectedDbsPresent.length>0
    const rootDb=dbAt(m,m.root)
    const hasSchemaMismatch=m.databases.some(d=>d.ownership==='schema_mismatch')

    if(hasSchemaMismatch){
      checks.push({
        id:'lab-databases',
        title:'课堂数据库结构核验',
        status:'blocked',
        affectsTeaching:true,
        summary:`检测到同名库 ${m.root} 结构与四表实验库不符`,
        detail:rootDb?.schemaMatch?.summary||'表或关键列缺失。',
        actionHint:'请勿覆盖现有库，点击【开始新的独立实验】创建隔离空间。',
        canContinueRehearsal:true,
        category:'lab'
      })
    }else if(protectedLegacyDetected&&m.spaceId==='default'&&!rootDb?.owned){
      checks.push({
        id:'lab-databases',
        title:'已有实验数据库保护',
        status:'warning',
        affectsTeaching:true,
        summary:`已检测到 ${m.protectedDbsPresent.length} 个已有实验库（只读保护）`,
        detail:`受保护数据库：${m.protectedDbsPresent.join('、')}。绝不自动修改或覆盖。`,
        actionHint:'可点击【开始新的独立实验】新建独立空间，或点击【查看已有实验】只读核对。',
        canContinueRehearsal:true,
        category:'lab'
      })
    }else if(m.spaceId!=='default'){
      checks.push({
        id:'lab-databases',
        title:'独立实验空间状态',
        status:'ready',
        affectsTeaching:false,
        summary:`独立实验空间 ${m.root} 已就绪`,
        detail:rootDb?`已创建 ${m.root}（${rootDb.state}），原有保护库保持未触碰。`:'尚未建库，可按 00 → 新建数据库 → 01 顺序实操。',
        actionHint:'',
        canContinueRehearsal:true,
        category:'lab'
      })
    }else{
      checks.push({
        id:'lab-databases',
        title:'课堂数据库状态',
        status:'ready',
        affectsTeaching:false,
        summary:rootDb?`本轮标准实验库 ${m.root} 已就绪`:'干净实例，可按标准流程新建 XiangNong_Lab',
        detail:'未检测到冲突的已有实验库。',
        actionHint:'',
        canContinueRehearsal:true,
        category:'lab'
      })
    }

    const badMount=m.mounts.find(mt=>mt.error||mt.status!=='ok')
    checks.push({
      id:'backup-storage',
      title:'授权备份目录权限',
      status:badMount?'blocked':'ready',
      affectsTeaching:Boolean(badMount),
      summary:badMount?(badMount.error||DISABLED_REASONS.permissionDenied):`已核验授权备份目录（发现 ${m.disk.length} 项介质记录）`,
      detail:m.mounts.map(mt=>mt.path+(mt.error?'（异常：'+mt.error+'）':'')).join('；'),
      actionHint:badMount?'请由教师核对 SQL Server 服务账号与当前用户的备份目录读写权限。':'',
      canContinueRehearsal:true,
      category:'storage'
    })

    checks.push({
      id:'sql-permissions',
      title:'数据库建库与操作权限',
      status:m.canCreate?'ready':'warning',
      affectsTeaching:!m.canCreate,
      summary:m.canCreate?'具备 CREATE ANY DATABASE 权限（备份/还原权限仍以实际执行为准）':'当前账号缺少 CREATE ANY DATABASE 权限',
      detail:'只读连接 master 成功不代表具备全部目录写入或还原权限，实际写操作将由 SQL Server 实时核验。',
      actionHint:m.canCreate?'':'若需新建实验库，请使用具备建库权限的 Windows 身份，或切换【使用模拟环境】。',
      canContinueRehearsal:true,
      category:'permission'
    })

    const blockingCount=checks.filter(c=>c.status==='blocked'||c.status==='offline').length
    const warningCount=checks.filter(c=>c.status==='warning').length
    const overallStatus=blockingCount>0?'blocked':(warningCount>0?'warning':'ready')

    let statusBannerText='本机 SQL Server 已就绪'
    if(mockFixture)statusBannerText='离线夹具验证环境（未连接真实 SQL Server）'
    else if(hasSchemaMismatch)statusBannerText=`同名库 ${m.root} 结构不符（已保护）`
    else if(m.spaceId!=='default')statusBannerText=`独立实验空间 ${m.root} 已就绪`
    else if(protectedLegacyDetected&&!rootDb?.owned)statusBannerText='已检测到已有实验库（只读保护）'

    const honestNotice=mockFixture
      ?'当前运行在离线夹具验证模式（未连接真实 SQL Server），仅用于离线回归测试。'
      :'已完成只读实例与目录核查；未修改任何已有库。实际备份与还原仍受 SQL Server 服务账号及目录权限约束。'

    const recommendedActions=protectedLegacyDetected&&m.spaceId==='default'&&!rootDb?.owned
      ?['create_space','view_existing','use_simulation']
      :(m.canCreate?['create_space','use_simulation']:['view_existing','use_simulation'])

    return {
      adapterId:'db-env-adapter',
      courseId:'database',
      episodeId:'E24',
      checkedAt,
      nonDestructive:true,
      mockFixture,
      mode:'real',
      sqlConnected:true,
      overallStatus,
      issueCount:blockingCount+warningCount,
      blockingCount,
      statusBannerText,
      honestNotice,
      protectedLegacyDetected,
      protectedDbsPresent:m.protectedDbsPresent,
      canCreateSpace:m.canCreate,
      activeSpace:m.activeSpace,
      recommendedActions,
      checks
    }
  }

  async function backupHistory({sid,spaceId,db,scope='current_run',experimentId}={}){
    const m=await meta(sid,{spaceId,experimentId})
    const scopedByDb=db?m.history.filter(h=>!h.databaseName||h.databaseName.toLowerCase()===db.toLowerCase()):m.history
    const expId=experimentId??m.experimentId??null
    const filteredHist=filterFilesByScope(scopedByDb,{scope,experimentId:expId,spaceId:m.spaceId})
    const filteredDisk=filterFilesByScope(m.disk,{scope,experimentId:expId,spaceId:m.spaceId})
    const counts={
      current_round:0,
      prior_round:0,
      native_ssms:0,
      history_without_file:0,
      file_without_complete_history:0,
      chain_verified:0
    }
    for(const h of scopedByDb){
      if(Object.hasOwn(counts,h.historyState))counts[h.historyState]++
    }
    return {
      root:m.root,
      history:filteredHist.items,
      items:filteredHist.items,
      disk:filteredDisk.items,
      counts,
      scope:filteredHist.scope,
      filteredToCurrentRun:filteredHist.filteredToCurrentRun,
      currentRunCount:filteredHist.currentRunCount,
      historicalCount:filteredHist.historicalCount,
      totalCount:filteredHist.totalCount,
      experimentId:filteredHist.experimentId,
      spaceId:filteredHist.spaceId,
      honestFilterNotice:filteredHist.honestFilterNotice
    }
  }

  async function fsList({sid,spaceId,path:dirPath,scope='current_run',experimentId}={}){
    const m=await meta(sid,{spaceId,experimentId})
    const store=stores.get(m)
    const expId=experimentId??m.experimentId??null
    if(typeof store.listDirectory==='function'){
      return store.listDirectory(m,dirPath,{scope,experimentId:expId,spaceId:m.spaceId})
    }
    const currentPath=dirPath||m.mounts[0]?.path||''
    const normCur=normPath(currentPath)
    const folders=m.mounts.filter(mt=>mt.parentPath&&normPath(mt.parentPath)===normCur).map(mt=>({
      name:mt.label,path:mt.path,mountId:mt.id,readOnly:true,status:mt.status,error:mt.error
    }))
    const dirFiles=m.disk.filter(d=>!currentPath||normPath(d.dir)===normCur)
    const filtered=filterFilesByScope(dirFiles,{scope,experimentId:expId,spaceId:m.spaceId})
    return {
      mounts:m.mounts,
      currentPath,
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

  async function fsProperties({sid,spaceId,file}={}){
    const m=await meta(sid,{spaceId})
    const store=stores.get(m)
    const entry=m.disk.find(d=>normPath(d.file)===normPath(file))
    assert(entry,'在获准备份目录中未找到该文件。')
    const relatedHistory=m.history.filter(h=>normPath(h.file)===normPath(file))
    if(typeof store.fileProperties==='function'){
      const base=store.fileProperties(m,file)
      return {...base,entry,history:relatedHistory,diagnostics:entry.diagnostics||buildFileDiagnostics(entry),readOnlyNote:DISABLED_REASONS.fileReadOnly}
    }
    return {entry,history:relatedHistory,diagnostics:entry.diagnostics||buildFileDiagnostics(entry),readOnlyNote:DISABLED_REASONS.fileReadOnly}
  }

  async function cleanupPlan({sid,spaceId,experiments=[],selectedExperimentIds=null,activeExperimentId=null}={}){
    const session=sid?getSession(sid):{activeSpaceId:'default',experimentId:null}
    let m=null
    if(sid){
      try{m=await meta(sid,{spaceId:spaceId||session.activeSpaceId})}catch{}
    }
    const dbByName=new Map()
    for(const d of (m?.allDiscoveredDatabases||[])){
      dbByName.set(d.name.toLowerCase(),{...d,owned:false,isProtectedLegacy:isProtectedLegacyDbName(d.name)})
    }
    for(const d of (m?.databases||[])){
      const prev=dbByName.get(d.name.toLowerCase())||{}
      dbByName.set(d.name.toLowerCase(),{
        ...prev,
        ...d,
        physicalFiles:prev.physicalFiles?.length?prev.physicalFiles:(d.files||[])
      })
    }
    return buildCleanupPlan({
      experiments,
      selectedExperimentIds,
      activeExperimentId:activeExperimentId??session.experimentId,
      activeSpaceId:spaceId||session.activeSpaceId,
      databases:[...dbByName.values()],
      backupFiles:m?.disk||[],
      ownershipRegistry,
      engineKey:m?.engineKey||'',
      sid:sid||''
    })
  }

  async function cleanupExecute(request={}){
    return executeCleanupAction(request)
  }

  return {
    meta,
    media,
    perform,
    inspectBackup,
    inspectBackups:inspectBackup,
    backupHistory,
    listSpaces,
    createSpace,
    selectSpace,
    setMode,
    envStatus,
    fsList,
    listFs:fsList,
    fsProperties,
    cleanupPlan,
    cleanupExecute,
    ownershipRegistry,
    realDeleteEnabled:REAL_DELETE_ENABLED,
    stop:worker.stop
  }
}
