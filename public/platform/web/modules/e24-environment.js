// Explicit opt-in only. The launch page checks local material readiness without probing SQL.
export async function environmentReport(base, probe) {
  let status;
  if(probe){
    const response = await fetch('/runtime/e24/api/env/status',{cache:'no-store',signal:AbortSignal.timeout(18000)});
    if(!response.ok)throw Error('暂时无法检查本机实例');
    status=await response.json();
  }
  const connected = !!status?.sqlConnected && !status?.mockFixture && !['blocked','offline'].includes(status.overallStatus);
  const notice = status?.honestNotice || '默认使用模拟数据库。需要实操时先检测教师机，已有练习库保持只读。';
  const badge = !probe?'未检测':status?.mockFixture?'离线测试':connected?(status.protectedLegacyDetected?'已有库只读':'可连接'):'暂不可用';
  return {...base, activeMode:'simulation',realConnected:connected,
    headline:status?.statusBannerText || '模拟数据库已就绪', statusBannerText:status?.statusBannerText || '模拟数据库已就绪',
    honestNotice:notice, checks:status?.checks || base.checks?.filter(c=>!/真实数据库|SQL Server/.test(c.title)),
    runModes:[
      {id:'simulation',label:'模拟数据库',available:true,isSimulation:true,description:'适合课堂演示和预演。不会访问真实数据库。'},
      {id:'real',label:'真实数据库',available:connected,isSimulation:false,badgeText:badge,description:notice}
    ]};
}
export function classroomEnvironment(snap, rehearsal) {
  const real=snap.runMode==='real';
  const locked=rehearsal || snap.busy || snap.paused;
  const status=real ? (snap.isFixture?'离线测试':!snap.connected?'未连接':snap.readOnly?'已有实验只读':'已连接') : '教学模拟';
  return {
    currentModeId:real?'real':'simulation', modeLabel:status, statusLabel:status,
    status:real && (!snap.connected || snap.isFixture || snap.readOnly)?'warning':'ready',
    supportsSimReset:!real && !snap.busy,
    description: rehearsal?'预演只使用模拟数据库，正式授课记录单独保存。':
      locked?'请先解除暂停或等待当前操作结束。':'切换环境将保存本轮并开启新实验。真实数据库使用教师机的 SQL Server，已有库保持只读。',
    modes:[
      {id:'simulation',label:'模拟数据库',active:!real,available:!locked,description:'使用独立模拟数据，便于重复演示。',statusText:real?'可切换':'当前使用'},
      {id:'real',label:'真实数据库',active:real,available:!locked,description:real?'当前实验库 '+snap.root:'连接教师机，选择独立实验空间或只读查看已有实验。',statusText:rehearsal?'预演不可用':status}
    ],canManage:real&&!locked
  };
}
