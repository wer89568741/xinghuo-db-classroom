/**
 * AG14 学校内网服务器、多教师多班级与审计接口预留契约（零学科硬编码）
 *
 * 现状声明：
 * - 当前 AG14 仅运行于教师机本地回环（127.0.0.1），不开公网、不部署学校服务器、不采集真实学生身份与成绩。
 * - 本模块为未来学校内网单独立项提供统一接口形状与状态声明，确保数据结构可无缝升级。
 */

export const SCHOOL_RESERVATION_VERSION = '1.0.0-reserved';

export function getSchoolReservationCapabilities() {
  return Object.freeze({
    version: SCHOOL_RESERVATION_VERSION,
    deploymentMode: 'local-loopback-only',
    publicInternetEnabled: false,
    schoolServerDeployed: false,
    honestNotice: '当前为教师机本机回环版（离线可用），学校服务器/统一身份/多班同步/审计托管接口已按契约预留，暂未接入校内服务端。',
    interfaces: {
      identity: {
        status: 'reserved',
        contract: 'resolvePrincipal(req) -> { role: "teacher" | "student", tenantId, term, classId }',
        currentBehavior: '本机仅以 view=teacher|student 隔离资料视图，不采集学生学号/姓名/真实成绩。',
      },
      classSync: {
        status: 'reserved',
        contract: 'syncClassStoryScope({ term, classId, courseId, episodeId, actIndex })',
        currentBehavior: '本机浏览器 localStorage 按 courseId+episodeId 与 official/rehearsal 双轨隔离存储。',
      },
      workspaceIsolation: {
        status: 'reserved',
        contract: 'allocateWorkspace({ userId, courseId, episodeId, roundId }) -> { workspaceId, isolatedPrefix }',
        currentBehavior: '本机沙盒内存隔离；受控实库适配器强制课级前缀校验并保护受限既有库。',
      },
      secretVault: {
        status: 'reserved',
        contract: 'proxyProviderCall({ provider, scope, sanitizedPayload })',
        currentBehavior: '本机仅由服务端读取受控环境变量，严禁向前端或导出物透传任何明文密钥。',
      },
      auditLog: {
        status: 'reserved',
        contract: 'appendAuditEvent({ actorRole, courseId, episodeId, action, executionCategory, timestamp })',
        currentBehavior: '仅在本机内存中记录非敏感教学操作事件用于课堂交接导出，不上传远端。',
      },
    },
  });
}

/**
 * 创建本机空操作预留客户端（供平台核心调用，未来可由学校内网适配层替换）
 */
export function createLocalReservationAdapter() {
  const localAuditTrail = [];

  return {
    getCapabilities: getSchoolReservationCapabilities,
    getScope() {
      return {
        term: null,
        classId: null,
        sectionId: null,
        workspaceId: null,
        deploymentMode: 'local-loopback-only',
      };
    },
    recordAudit(event = {}) {
      const entry = {
        timestamp: new Date().toISOString(),
        courseId: String(event.courseId || ''),
        episodeId: String(event.episodeId || ''),
        action: String(event.action || 'unknown'),
        executionCategory: String(event.executionCategory || 'teaching-simulation'),
      };
      localAuditTrail.push(entry);
      if (localAuditTrail.length > 200) localAuditTrail.shift();
      return entry;
    },
    getAuditTrail() {
      return localAuditTrail.map((item) => ({ ...item }));
    },
    clearAuditTrail() {
      localAuditTrail.length = 0;
    },
  };
}

export default createLocalReservationAdapter;
