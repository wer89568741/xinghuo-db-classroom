// Explicit opt-in only. The launch page checks local material readiness without probing SQL.
export async function environmentReport(base, probe) {
  let status;
  if (probe) {
    const response = await fetch('/runtime/e24/api/env/status', {
      cache: 'no-store',
      signal: AbortSignal.timeout(18000),
    });
    if (!response.ok) throw Error('暂时无法检查本机数据库服务');
    status = await response.json();
  }
  const connected =
    !!status?.sqlConnected &&
    !status?.mockFixture &&
    !['blocked', 'offline'].includes(status.overallStatus);
  const notice =
    status?.honestNotice ||
    '默认使用教学模拟环境，随时可安全演示。如需连接教师机真实数据库，可点击检测并创建独立实验空间，已有练习库始终保持只读保护。';
  const badge = !probe
    ? '未检测'
    : status?.mockFixture
      ? '离线测试'
      : connected
        ? status.protectedLegacyDetected
          ? '已有库只读保护'
          : '可连接'
        : '暂不可用';
  return {
    ...base,
    activeMode: 'simulation',
    realConnected: connected,
    headline: status?.statusBannerText || '教学模拟环境已就绪',
    statusBannerText: status?.statusBannerText || '教学模拟环境已就绪',
    honestNotice: notice,
    checks: status?.checks || base.checks?.filter((c) => !/真实数据库|SQL Server/.test(c.title)),
    runModes: [
      {
        id: 'simulation',
        label: '教学模拟',
        available: true,
        isSimulation: true,
        badgeText: '已就绪',
        description: '使用内置独立模拟环境，适合课堂演示与课前预演，不会访问或修改真实数据库。',
      },
      {
        id: 'real',
        label: '真实数据库',
        available: connected,
        isSimulation: false,
        badgeText: badge,
        description: notice,
      },
    ],
  };
}

export function classroomEnvironment(snap = {}, rehearsal = false) {
  const real = snap.runMode === 'real';
  const locked = Boolean(rehearsal || snap.busy || snap.paused);
  const status = real
    ? snap.isFixture
      ? '离线测试'
      : !snap.connected
        ? '未连接'
        : snap.readOnly
          ? '已有实验只读'
          : '已连接'
    : '教学模拟';

  let description =
    '切换或新建实验前会自动保存当前进度，历史实验与备份文件都会安全保留。';
  if (rehearsal) {
    description = '当前处于课堂预演模式，固定使用教学模拟环境，正式课堂记录单独保存、互不影响。';
  } else if (snap.paused) {
    description = '当前课堂已按 F8 完全暂停，请先解除暂停后再切换或新建实验环境。';
  } else if (snap.busy) {
    description = '当前有实验操作正在执行，请等待本次操作完成后再切换实验环境。';
  } else if (real) {
    description =
      '当前正在使用真实数据库。如需重新实验，可以创建新的独立实验，原有数据库和备份文件将继续保留。';
  }

  return {
    currentModeId: real ? 'real' : 'simulation',
    isReal: real,
    isRehearsal: Boolean(rehearsal),
    modeLabel: real ? '真实数据库' : '教学模拟',
    statusLabel: status,
    status: real && (!snap.connected || snap.isFixture || snap.readOnly) ? 'warning' : 'ready',
    supportsSimReset: !real && !snap.busy && !snap.paused,
    experimentId: snap.experimentId || snap.sid || '',
    experimentName: snap.experimentName || '',
    spaceId: snap.spaceId || snap.root || '',
    connected: Boolean(snap.connected),
    readOnly: Boolean(snap.readOnly),
    busy: Boolean(snap.busy),
    paused: Boolean(snap.paused),
    realResetHint:
      '当前正在使用真实数据库。如需重新实验，可以创建新的独立实验，原有数据库和备份文件将继续保留。',
    description,
    modes: [
      {
        id: 'simulation',
        label: '教学模拟',
        active: !real,
        available: !locked,
        description: '使用独立模拟数据与隔离虚拟文件系统，便于随时重复演示。',
        statusText: real ? '可切换' : '当前使用',
      },
      {
        id: 'real',
        label: '真实数据库',
        active: real,
        available: !locked,
        description: real
          ? `当前实验空间：${snap.root || '独立实验库'}（原有数据库与备份文件受只读保护）`
          : '连接教师机数据库，为本次教学创建独立实验空间或只读查看已有实验。',
        statusText: rehearsal ? '预演固定模拟' : status,
      },
    ],
    canManage: !locked,
  };
}
