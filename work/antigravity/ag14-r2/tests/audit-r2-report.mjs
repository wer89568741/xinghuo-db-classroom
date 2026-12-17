#!/usr/bin/env node
/**
 * AG14-R2 独立 144 组合 E2E 报告严格审计器（含反向拒绝自测 --self-test）
 *
 * 独占维护者：r2-repro-auditor
 * 路径：work/antigravity/ag14-r2/tests/audit-r2-report.mjs
 *
 * 用法：
 *   1. 审计一份 144 组合报告：
 *      node work/antigravity/ag14-r2/tests/audit-r2-report.mjs --report <path/to/r2-e2e-results.json> [--base-dir <dir>] [--json]
 *   2. 运行内置反向拒绝与正向对照自测（必须全部通过才返回 0）：
 *      node work/antigravity/ag14-r2/tests/audit-r2-report.mjs --self-test
 *
 * 审计铁律（对齐 AG14-R2.md R2-04 & R2-06）：
 * - 必须精确覆盖 24 课（E01–E24）× 2 主角（chen/tang）× 3 视口（1920x1080/1366x768/1024x768）= 144 唯一组合，零重复、零缺项。
 * - 每组必须真实执行并记录：入口链路、windowManager、shortcuts（F7/F8/Esc）、coreFlow（预测/核心操作/反例被拒/修复通过/业务解释/提交）、
 *   handoffExport（真实下载文件存在且包含本轮动态证据）、reloadResume（刷新续讲保留状态）、isolation（退出与隔离无串课）、screenshots（有效 PNG 且不得复用首轮 ag14-swarm 截图）。
 * - 严禁 null、undefined、skipped、空对象、无条件 true、或用通用算式（如 SELECT 120 + 35）冒充单课业务验收。
 * - 任何必需项缺失、伪通过、证据文件不存在、内容不匹配或运行时报错，均明确报错并以非 0 退出码拒绝。
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

export const EXPECTED_LESSONS = Object.freeze(
  Array.from({ length: 24 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`),
);
export const EXPECTED_HEROES = Object.freeze(['chen', 'tang']);
export const EXPECTED_VIEWPORTS = Object.freeze(['1920x1080', '1366x768', '1024x768']);
export const EXPECTED_TOTAL_COMBINATIONS = 144;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// 首轮伪测试特征黑名单（严禁在 R2 报告中出现）
const FORBIDDEN_DUMMY_PATTERNS = [
  /SELECT\s+120\s*\+\s*35/i,
  /SELECT\s+200\s*\+\s*88/i,
  /AG14_LIVE_CALC/i,
  /RECOVERED_OK/i,
];

const TRIVIAL_PLACEHOLDER_STRINGS = new Set([
  '',
  'ok',
  'pass',
  'passed',
  'true',
  'success',
  'done',
  'skipped',
  'skip',
  'n/a',
  'none',
  'null',
  'undefined',
  '通过',
  '成功',
  '跳过',
  '已通过',
]);

function normalizeHero(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'chen' || s === 'chen_yihang' || s === '陈一航' || s.includes('chen') || s.includes('陈一航')) return 'chen';
  if (s === 'tang' || s === 'tang_yue' || s === '唐悦' || s.includes('tang') || s.includes('唐悦')) return 'tang';
  return s || null;
}

function normalizeViewport(raw) {
  if (!raw) return null;
  if (typeof raw === 'object' && raw.width && raw.height) {
    return `${raw.width}x${raw.height}`;
  }
  const s = String(raw).trim().toLowerCase().replace(/[×*\s]+/g, 'x');
  return s || null;
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isSkippedOrEmpty(v) {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') {
    const low = v.trim().toLowerCase();
    return !low || low === 'skipped' || low === 'skip' || low === 'pending' || low === 'untested' || low === 'n/a';
  }
  if (typeof v === 'boolean') return false;
  if (Array.isArray(v)) return v.length === 0;
  if (isPlainObject(v)) {
    if (v.skipped === true || String(v.status || '').toLowerCase() === 'skipped') return true;
    return Object.keys(v).length === 0;
  }
  return false;
}

function toMeaningfulText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return '';
  }
}

function isNonTrivialEvidence(v) {
  const text = toMeaningfulText(v);
  if (text.length < 4) return false;
  if (TRIVIAL_PLACEHOLDER_STRINGS.has(text.toLowerCase())) return false;
  if (text === '{}' || text === '[]') return false;
  return true;
}

function containsForbiddenDummy(v) {
  const text = toMeaningfulText(v);
  for (const re of FORBIDDEN_DUMMY_PATTERNS) {
    if (re.test(text)) return re.source;
  }
  return null;
}

function resolveArtifactPath(filePath, baseDirs) {
  if (!filePath || typeof filePath !== 'string') return null;
  const cleaned = filePath.trim();
  if (!cleaned) return null;
  if (path.isAbsolute(cleaned)) {
    return fs.existsSync(cleaned) ? cleaned : null;
  }
  for (const base of baseDirs) {
    if (!base) continue;
    const candidate = path.resolve(base, cleaned);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function isRound1EvidencePath(filePath) {
  const norm = String(filePath || '').replace(/\\/g, '/').toLowerCase();
  return norm.includes('ag14-swarm/evidence/') || norm.includes('ag14-swarm/screenshots/');
}

function isValidPngFile(absPath) {
  try {
    const stat = fs.statSync(absPath);
    if (!stat.isFile() || stat.size < 64) return { ok: false, reason: `文件过小或非常规文件 (${stat.size} bytes)` };
    const fd = fs.openSync(absPath, 'r');
    const buf = Buffer.alloc(8);
    fs.readSync(fd, buf, 0, 8, 0);
    fs.closeSync(fd);
    if (!buf.equals(PNG_MAGIC)) {
      return { ok: false, reason: 'PNG 文件头魔数校验失败' };
    }
    return { ok: true, size: stat.size };
  } catch (err) {
    return { ok: false, reason: err.message || String(err) };
  }
}

function createDimensionStats() {
  return { executed: 0, passed: 0, failed: 0, blocked: 0, untested: 0 };
}

function recordStat(stat, state) {
  if (state === 'untested') {
    stat.untested += 1;
  } else if (state === 'blocked') {
    stat.blocked += 1;
  } else if (state === 'passed') {
    stat.executed += 1;
    stat.passed += 1;
  } else {
    stat.executed += 1;
    stat.failed += 1;
  }
}

/**
 * 审计单份 R2 144 组合报告对象
 * @param {object} report - 解析后的 JSON 报告
 * @param {object} options - { reportPath, baseDir }
 */
export function auditR2Report(report, options = {}) {
  const violations = [];
  const reportPath = options.reportPath ? path.resolve(options.reportPath) : null;
  const reportDir = reportPath ? path.dirname(reportPath) : null;
  const baseDirs = [
    options.baseDir ? path.resolve(options.baseDir) : null,
    reportDir,
    DEFAULT_REPO_ROOT,
  ].filter(Boolean);

  const stats = {
    totalExpected: EXPECTED_TOTAL_COMBINATIONS,
    totalFound: 0,
    uniqueValidKeys: 0,
    passedCombinations: 0,
    failedCombinations: 0,
    dimensions: {
      entryFlow: createDimensionStats(),
      windowManager: createDimensionStats(),
      shortcuts: createDimensionStats(),
      coreFlow: createDimensionStats(),
      handoffExport: createDimensionStats(),
      reloadResume: createDimensionStats(),
      isolation: createDimensionStats(),
      screenshots: createDimensionStats(),
      runtimeHygiene: createDimensionStats(),
    },
  };

  function addViolation(comboId, field, code, message) {
    violations.push({ comboId, field, code, message });
  }

  if (!isPlainObject(report)) {
    addViolation('GLOBAL', 'root', 'INVALID_ROOT', '报告根节点必须是 JSON 对象');
    return { ok: false, stats, violations };
  }

  if (!report.generatedAt || typeof report.generatedAt !== 'string') {
    addViolation('GLOBAL', 'generatedAt', 'MISSING_METADATA', '缺少报告生成时间戳 generatedAt');
  }

  const combos = Array.isArray(report.combinations) ? report.combinations : null;
  if (!combos) {
    addViolation('GLOBAL', 'combinations', 'MISSING_COMBINATIONS', '缺少 combinations 数组');
    return { ok: false, stats, violations };
  }

  stats.totalFound = combos.length;

  const seenKeys = new Map();
  const validKeySet = new Set();

  for (let i = 0; i < combos.length; i += 1) {
    const c = combos[i];
    const fallbackId = `index[${i}]`;
    if (!isPlainObject(c)) {
      addViolation(fallbackId, 'entry', 'INVALID_COMBO_OBJECT', '组合记录不是对象');
      stats.failedCombinations += 1;
      continue;
    }

    const lessonId = String(c.lessonId || c.lesson || c.episodeId || '').trim().toUpperCase();
    const hero = normalizeHero(c.hero || c.heroId || c.heroName);
    const viewport = normalizeViewport(c.viewport || (c.width && c.height ? `${c.width}x${c.height}` : null));
    const comboId = c.comboId || `${lessonId || 'UNKNOWN'}_${hero || 'UNKNOWN'}_${viewport || 'UNKNOWN'}`;

    const comboViolationsBefore = violations.length;

    // 1. 组合键合法性与唯一性
    if (!EXPECTED_LESSONS.includes(lessonId)) {
      addViolation(comboId, 'lessonId', 'INVALID_LESSON', `非法课次 "${lessonId}"`);
    }
    if (!EXPECTED_HEROES.includes(hero)) {
      addViolation(comboId, 'hero', 'INVALID_HERO', `非法主角 "${c.hero ?? c.heroId}"（仅允许 chen / tang）`);
    }
    if (!EXPECTED_VIEWPORTS.includes(viewport)) {
      addViolation(comboId, 'viewport', 'INVALID_VIEWPORT', `非法视口 "${c.viewport}"（仅允许 1920x1080 / 1366x768 / 1024x768）`);
    }

    if (EXPECTED_LESSONS.includes(lessonId) && EXPECTED_HEROES.includes(hero) && EXPECTED_VIEWPORTS.includes(viewport)) {
      const canonicalKey = `${lessonId}|${hero}|${viewport}`;
      if (seenKeys.has(canonicalKey)) {
        addViolation(comboId, 'comboId', 'DUPLICATE_COMBINATION', `重复组合 ${canonicalKey}（首次出现于 index[${seenKeys.get(canonicalKey)}]）`);
      } else {
        seenKeys.set(canonicalKey, i);
        validKeySet.add(canonicalKey);
      }
    }

    // 检查是否整组被标为 skipped/blocked
    const rawStatus = String(c.status || '').trim().toUpperCase();
    if (rawStatus === 'SKIPPED' || rawStatus === 'UNTESTED') {
      addViolation(comboId, 'status', 'SKIPPED_COMBINATION', `组合状态为 ${rawStatus}，不得计入 PASS`);
    }

    // 2. 入口链路（大厅 → 两页开场 → 办公室 → 主角确认 → 进电脑）
    const entryObj = isPlainObject(c.entryFlow) ? c.entryFlow : c;
    const entryChecks = [
      ['hallOpened', entryObj.hallOpened === true],
      ['openingP1Ok', entryObj.openingP1Ok === true],
      ['openingP2Ok', entryObj.openingP2Ok === true],
      ['officeOk', entryObj.officeOk === true],
      ['heroApplied', entryObj.heroApplied === true],
      ['desktopOk', entryObj.desktopOk === true],
    ];
    const failedEntry = entryChecks.filter(([, ok]) => !ok).map(([k]) => k);
    if (failedEntry.length === entryChecks.length) {
      recordStat(stats.dimensions.entryFlow, 'untested');
      addViolation(comboId, 'entryFlow', 'MISSING_ENTRY_FLOW', `入口链路全部未完成：${failedEntry.join(', ')}`);
    } else if (failedEntry.length > 0) {
      recordStat(stats.dimensions.entryFlow, 'failed');
      addViolation(comboId, 'entryFlow', 'INCOMPLETE_ENTRY_FLOW', `入口链路缺项或失败：${failedEntry.join(', ')}`);
    } else {
      recordStat(stats.dimensions.entryFlow, 'passed');
    }

    // 3. windowManager（严禁 null / skipped / 裸布尔）
    const wm = c.windowManager;
    if (isSkippedOrEmpty(wm) || typeof wm === 'boolean') {
      recordStat(stats.dimensions.windowManager, 'untested');
      addViolation(comboId, 'windowManager', 'MISSING_OR_STUB_WINDOW_MANAGER', 'windowManager 缺失、为 null、skipped 或裸布尔值');
    } else if (!isPlainObject(wm)) {
      recordStat(stats.dimensions.windowManager, 'failed');
      addViolation(comboId, 'windowManager', 'INVALID_WINDOW_MANAGER', 'windowManager 必须是包含实测字段的对象');
    } else {
      const wmFailures = [];
      if (wm.windowOpened !== true) wmFailures.push('windowOpened!=true');
      if (wm.noDuplicateFullscreen !== true) wmFailures.push('noDuplicateFullscreen!=true');
      const hasSwitchOrAction =
        wm.appSwitchOk === true ||
        wm.switchAppOk === true ||
        wm.minimizeRestoreOk === true ||
        wm.closeReopenOk === true ||
        (Array.isArray(wm.testedActions) && wm.testedActions.length >= 2);
      if (!hasSwitchOrAction) wmFailures.push('缺少窗口操作/应用切换实测证据(appSwitchOk/minimizeRestoreOk/testedActions)');
      if (wm.unconditional === true || wm.stubbed === true) wmFailures.push('检测到伪造/无条件标记');

      if (wmFailures.length > 0) {
        recordStat(stats.dimensions.windowManager, 'failed');
        addViolation(comboId, 'windowManager', 'WINDOW_MANAGER_FAILED', wmFailures.join('; '));
      } else {
        recordStat(stats.dimensions.windowManager, 'passed');
      }
    }

    // 4. shortcuts（F7 / F8 / Esc）
    const sc = c.shortcuts;
    if (isSkippedOrEmpty(sc) || typeof sc === 'boolean') {
      recordStat(stats.dimensions.shortcuts, 'untested');
      addViolation(comboId, 'shortcuts', 'MISSING_OR_STUB_SHORTCUTS', 'shortcuts 缺失、为 null、skipped 或裸布尔值');
    } else if (!isPlainObject(sc)) {
      recordStat(stats.dimensions.shortcuts, 'failed');
      addViolation(comboId, 'shortcuts', 'INVALID_SHORTCUTS', 'shortcuts 必须是包含 F7/F8/Esc 实测字段的对象');
    } else {
      const scFailures = [];
      const f7 = sc.f7Ok === true || sc.f7QuietOk === true || sc.f7 === true;
      const f8 = sc.f8Ok === true || sc.f8PauseOk === true || sc.f8 === true;
      const esc = sc.escOk === true || sc.escCloseOk === true || sc.esc === true;
      if (!f7) scFailures.push('F7 未通过');
      if (!f8) scFailures.push('F8 未通过');
      if (!esc) scFailures.push('Esc 未通过');
      if (sc.unconditional === true || sc.stubbed === true) scFailures.push('检测到伪造/无条件标记');

      if (scFailures.length > 0) {
        recordStat(stats.dimensions.shortcuts, 'failed');
        addViolation(comboId, 'shortcuts', 'SHORTCUTS_FAILED', scFailures.join('; '));
      } else {
        recordStat(stats.dimensions.shortcuts, 'passed');
      }
    }

    // 5. coreFlow（预测 → 核心业务操作 → 反例被拒 → 修复通过 → 业务解释 → 提交）
    const cf = c.coreFlow;
    let dynamicTokensForExportCheck = [];
    if (isSkippedOrEmpty(cf) || typeof cf === 'boolean') {
      recordStat(stats.dimensions.coreFlow, 'untested');
      addViolation(comboId, 'coreFlow', 'MISSING_OR_STUB_CORE_FLOW', 'coreFlow 缺失、为 null、skipped 或裸布尔值');
    } else if (!isPlainObject(cf)) {
      recordStat(stats.dimensions.coreFlow, 'failed');
      addViolation(comboId, 'coreFlow', 'INVALID_CORE_FLOW', 'coreFlow 必须是包含五步闭环实测数据的对象');
    } else {
      const cfFailures = [];
      if (cf.unconditional === true || cf.stubbed === true || cf.skipped === true) {
        cfFailures.push('coreFlow 含 stubbed/unconditional/skipped 标记');
      }
      if (cf.predictionOk !== true) cfFailures.push('predictionOk!=true');

      const coreOpOk = cf.coreOperationOk === true || cf.coreMutationOk === true;
      if (!coreOpOk) cfFailures.push('coreOperationOk/coreMutationOk!=true');

      const errRejectOk = cf.counterexampleRejectedOk === true || cf.errorRejectedOk === true || cf.errorTriggerOk === true;
      if (!errRejectOk) cfFailures.push('counterexampleRejectedOk/errorTriggerOk!=true');

      if (cf.fixRecoveryOk !== true) cfFailures.push('fixRecoveryOk!=true');

      const impactOk = cf.businessImpactOk === true || cf.impactOk === true;
      if (!impactOk) cfFailures.push('businessImpactOk!=true');

      const submitOk = cf.submitOk === true || cf.handoffSubmittedOk === true || cf.handoffOk === true;
      if (!submitOk) cfFailures.push('submitOk/handoffOk!=true');

      // 强制检查可追溯动态证据（防止裸 true 或空壳通过）
      const inputVal = cf.input ?? cf.testInput ?? cf.coreInput;
      const expectedVal = cf.expected ?? cf.independentExpected;
      const actualVal = cf.actual ?? cf.actualResult;
      const errorEv = cf.errorEvidence ?? cf.counterexampleError ?? cf.errorMessage;
      const fixEv = cf.fixEvidence ?? cf.fixResult ?? cf.postFixActual;

      if (!isNonTrivialEvidence(inputVal)) cfFailures.push('缺少可追溯业务输入 input');
      if (!isNonTrivialEvidence(expectedVal)) cfFailures.push('缺少独立预期 expected');
      if (!isNonTrivialEvidence(actualVal)) cfFailures.push('缺少本轮实际结果 actual');
      if (!isNonTrivialEvidence(errorEv)) cfFailures.push('缺少反例被拒实证 errorEvidence（禁止无证据的 errorTriggerOk=true）');
      if (!isNonTrivialEvidence(fixEv)) cfFailures.push('缺少修复后复核实证 fixEvidence');

      // 反作弊：禁止首轮通用算式冒充单课验收
      for (const [k, val] of [['input', inputVal], ['actual', actualVal], ['fixEvidence', fixEv]]) {
        const hit = containsForbiddenDummy(val);
        if (hit) cfFailures.push(`${k} 命中首轮通用算式伪验收黑名单 (${hit})`);
      }

      // E24 必须确认完整九幕，不得跳过或无条件 true
      if (lessonId === 'E24') {
        const actsDone = Number(cf.actsCompleted ?? cf.e24ActsCompleted ?? 0);
        const nineActsOk = cf.nineActsCompleted === true || cf.e24NineActsOk === true || actsDone >= 9;
        if (!nineActsOk) {
          cfFailures.push('E24 缺少完整九幕实操证明 (nineActsCompleted!=true 且 actsCompleted<9)');
        }
      }

      // 提取用于校验下载交接文件是否包含本轮动态内容的特征片段
      if (Array.isArray(cf.exportExpectedTokens)) {
        dynamicTokensForExportCheck = cf.exportExpectedTokens.map((t) => String(t).trim()).filter((t) => t.length >= 2);
      } else if (typeof cf.dynamicMarker === 'string' && cf.dynamicMarker.trim().length >= 3) {
        dynamicTokensForExportCheck = [cf.dynamicMarker.trim()];
      }

      if (cfFailures.length > 0) {
        recordStat(stats.dimensions.coreFlow, 'failed');
        addViolation(comboId, 'coreFlow', 'CORE_FLOW_FAILED', cfFailures.join('; '));
      } else {
        recordStat(stats.dimensions.coreFlow, 'passed');
      }
    }

    // 6. handoffExport（必须真实下载并落盘、可解析、含本轮动态内容）
    const he = c.handoffExport ?? cf?.handoffExport;
    if (isSkippedOrEmpty(he) || typeof he === 'boolean') {
      recordStat(stats.dimensions.handoffExport, 'untested');
      addViolation(comboId, 'handoffExport', 'MISSING_OR_STUB_HANDOFF_EXPORT', 'handoffExport 缺失、为 null、skipped 或裸布尔值（禁止仅检查导出按钮存在）');
    } else if (!isPlainObject(he)) {
      recordStat(stats.dimensions.handoffExport, 'failed');
      addViolation(comboId, 'handoffExport', 'INVALID_HANDOFF_EXPORT', 'handoffExport 必须是包含下载文件实证的对象');
    } else {
      const heFailures = [];
      const dlOk = he.downloaded === true || he.exportOk === true;
      const parsedOk = he.parsedVerified === true || he.contentVerified === true;
      if (!dlOk) heFailures.push('downloaded/exportOk!=true');
      if (!parsedOk) heFailures.push('parsedVerified/contentVerified!=true');
      if (he.unconditional === true || he.stubbed === true) heFailures.push('检测到伪造/无条件标记');

      const relOrAbsFile = he.filePath || he.downloadedFile || he.path;
      if (!relOrAbsFile || typeof relOrAbsFile !== 'string') {
        heFailures.push('缺少真实下载交接文件路径 filePath');
      } else if (isRound1EvidencePath(relOrAbsFile)) {
        heFailures.push(`交接文件路径指向首轮历史目录 (${relOrAbsFile})`);
      } else {
        const absExport = resolveArtifactPath(relOrAbsFile, baseDirs);
        if (!absExport) {
          heFailures.push(`交接文件在磁盘上不存在: ${relOrAbsFile}`);
        } else {
          try {
            const rawContent = fs.readFileSync(absExport, 'utf8');
            if (rawContent.trim().length < 50) {
              heFailures.push(`交接文件内容过短 (${rawContent.trim().length} chars)，疑似空模板`);
            } else {
              if (absExport.toLowerCase().endsWith('.json')) {
                try {
                  const parsed = JSON.parse(rawContent);
                  if (!isPlainObject(parsed) || Object.keys(parsed).length === 0) {
                    heFailures.push('交接 JSON 为空对象');
                  }
                } catch (e) {
                  heFailures.push(`交接 JSON 解析失败: ${e.message}`);
                }
              }
              // 必须包含本课课次编号（证明非复用其他课次）
              if (lessonId && !rawContent.toUpperCase().includes(lessonId)) {
                heFailures.push(`交接文件未包含本课编号 ${lessonId}`);
              }
              // 必须包含本轮主角或本轮动态标记/特征词
              const heroNames = hero === 'chen' ? ['chen', '陈一航'] : hero === 'tang' ? ['tang', '唐悦'] : [];
              if (heroNames.length && !heroNames.some((h) => rawContent.toLowerCase().includes(h))) {
                heFailures.push(`交接文件未包含本轮主角标识 (${heroNames.join('/')})`);
              }
              const tokensToCheck = Array.isArray(he.expectedTokens) && he.expectedTokens.length
                ? he.expectedTokens.map((t) => String(t).trim()).filter((t) => t.length >= 2)
                : dynamicTokensForExportCheck;
              for (const tok of tokensToCheck) {
                if (!rawContent.includes(tok)) {
                  heFailures.push(`交接文件缺少本轮动态实算证据片段 "${tok}"`);
                }
              }
              const dummyHit = containsForbiddenDummy(rawContent);
              if (dummyHit) {
                heFailures.push(`交接文件包含首轮通用算式黑名单内容 (${dummyHit})`);
              }
            }
          } catch (err) {
            heFailures.push(`读取交接文件失败: ${err.message}`);
          }
        }
      }

      if (heFailures.length > 0) {
        recordStat(stats.dimensions.handoffExport, 'failed');
        addViolation(comboId, 'handoffExport', 'HANDOFF_EXPORT_FAILED', heFailures.join('; '));
      } else {
        recordStat(stats.dimensions.handoffExport, 'passed');
      }
    }

    // 7. reloadResume（刷新续讲并核对本轮状态）
    const rr = c.reloadResume;
    if (isSkippedOrEmpty(rr) || typeof rr === 'boolean') {
      recordStat(stats.dimensions.reloadResume, 'untested');
      addViolation(comboId, 'reloadResume', 'MISSING_OR_STUB_RELOAD_RESUME', 'reloadResume 缺失、为 null、skipped 或裸布尔值');
    } else if (!isPlainObject(rr)) {
      recordStat(stats.dimensions.reloadResume, 'failed');
      addViolation(comboId, 'reloadResume', 'INVALID_RELOAD_RESUME', 'reloadResume 必须是包含刷新续讲验证字段的对象');
    } else {
      const rrFailures = [];
      const reloaded = rr.reloaded === true || rr.ok === true;
      const preserved = rr.statePreserved === true || rr.progressPreserved === true || rr.evidencePreserved === true;
      if (!reloaded) rrFailures.push('reloaded/ok!=true');
      if (!preserved) rrFailures.push('statePreserved/progressPreserved!=true');
      if (rr.unconditional === true || rr.stubbed === true) rrFailures.push('检测到伪造/无条件标记');

      if (rrFailures.length > 0) {
        recordStat(stats.dimensions.reloadResume, 'failed');
        addViolation(comboId, 'reloadResume', 'RELOAD_RESUME_FAILED', rrFailures.join('; '));
      } else {
        recordStat(stats.dimensions.reloadResume, 'passed');
      }
    }

    // 8. isolation（退出/存档/切课隔离无残留）
    const iso = c.isolation;
    if (isSkippedOrEmpty(iso) || typeof iso === 'boolean') {
      recordStat(stats.dimensions.isolation, 'untested');
      addViolation(comboId, 'isolation', 'MISSING_OR_STUB_ISOLATION', 'isolation 缺失、为 null、skipped 或裸布尔值');
    } else if (!isPlainObject(iso)) {
      recordStat(stats.dimensions.isolation, 'failed');
      addViolation(comboId, 'isolation', 'INVALID_ISOLATION', 'isolation 必须是包含隔离验证字段的对象');
    } else {
      const isoFailures = [];
      const isoOk = iso.ok === true || iso.cleanExitOk === true || iso.isolated === true;
      if (!isoOk) isoFailures.push('isolation.ok/cleanExitOk!=true');
      if (iso.crossLeakDetected === true) isoFailures.push('检测到串课/状态泄漏 (crossLeakDetected=true)');
      if (iso.unconditional === true || iso.stubbed === true) isoFailures.push('检测到伪造/无条件标记');

      if (isoFailures.length > 0) {
        recordStat(stats.dimensions.isolation, 'failed');
        addViolation(comboId, 'isolation', 'ISOLATION_FAILED', isoFailures.join('; '));
      } else {
        recordStat(stats.dimensions.isolation, 'passed');
      }
    }

    // 9. screenshots（每组至少 1 张真实存在的新 R2 PNG 截图，严禁复用首轮 ag14-swarm 截图）
    const shots = Array.isArray(c.screenshots)
      ? c.screenshots
      : (Array.isArray(c.screenshotPaths) ? c.screenshotPaths : []);
    if (shots.length === 0) {
      recordStat(stats.dimensions.screenshots, 'untested');
      addViolation(comboId, 'screenshots', 'MISSING_SCREENSHOTS', '组合缺少截图证据 screenshots');
    } else {
      const shotFailures = [];
      let validCount = 0;
      for (const s of shots) {
        const sp = typeof s === 'string' ? s : (s?.path || s?.filePath || s?.file);
        if (!sp) {
          shotFailures.push('存在空截图路径项');
          continue;
        }
        if (isRound1EvidencePath(sp)) {
          shotFailures.push(`禁止复用首轮历史截图 (${sp})`);
          continue;
        }
        const absShot = resolveArtifactPath(sp, baseDirs);
        if (!absShot) {
          shotFailures.push(`截图文件不存在: ${sp}`);
          continue;
        }
        const pngCheck = isValidPngFile(absShot);
        if (!pngCheck.ok) {
          shotFailures.push(`截图无效 (${sp}): ${pngCheck.reason}`);
          continue;
        }
        validCount += 1;
      }
      if (shotFailures.length > 0 || validCount === 0) {
        recordStat(stats.dimensions.screenshots, 'failed');
        addViolation(comboId, 'screenshots', 'SCREENSHOT_AUDIT_FAILED', shotFailures.join('; ') || '有效截图为 0');
      } else {
        recordStat(stats.dimensions.screenshots, 'passed');
      }
    }

    // 10. 运行时卫生（零控制台错误、零页面崩溃、零 HTTP 错误、零外网请求、零未解 P0/P1）
    const hygieneFailures = [];
    if (Array.isArray(c.consoleErrors) && c.consoleErrors.length > 0) {
      hygieneFailures.push(`consoleErrors=${c.consoleErrors.length}`);
    }
    if (Array.isArray(c.pageErrors) && c.pageErrors.length > 0) {
      hygieneFailures.push(`pageErrors=${c.pageErrors.length}`);
    }
    if (Array.isArray(c.httpErrors) && c.httpErrors.length > 0) {
      hygieneFailures.push(`httpErrors=${c.httpErrors.length}`);
    }
    if (Array.isArray(c.externalRequests) && c.externalRequests.length > 0) {
      hygieneFailures.push(`externalRequests=${c.externalRequests.length}`);
    }
    if (Array.isArray(c.defects)) {
      const severe = c.defects.filter((d) => ['P0', 'P1'].includes(String(d?.severity || '').toUpperCase()));
      if (severe.length > 0) {
        hygieneFailures.push(`存在未解决 P0/P1 缺陷 (${severe.length})`);
      }
    }
    if (hygieneFailures.length > 0) {
      recordStat(stats.dimensions.runtimeHygiene, 'failed');
      addViolation(comboId, 'runtimeHygiene', 'RUNTIME_HYGIENE_FAILED', hygieneFailures.join('; '));
    } else {
      recordStat(stats.dimensions.runtimeHygiene, 'passed');
    }

    // 11. 组合最终状态一致性
    const hasNewViolation = violations.length > comboViolationsBefore;
    if (rawStatus !== 'PASS') {
      addViolation(comboId, 'status', 'STATUS_NOT_PASS', `组合状态为 "${c.status ?? 'undefined'}"（非 PASS）`);
    } else if (hasNewViolation) {
      addViolation(comboId, 'status', 'FALSE_PASS_DETECTED', '组合声明 status=PASS，但审计检出必需项缺失或失败（伪通过已拦截）');
    }

    if (violations.length === comboViolationsBefore) {
      stats.passedCombinations += 1;
    } else {
      stats.failedCombinations += 1;
    }
  }

  // 检查 144 组合全覆盖（缺失组合逐一报告）
  stats.uniqueValidKeys = validKeySet.size;
  const missingCombos = [];
  for (const lesson of EXPECTED_LESSONS) {
    for (const hero of EXPECTED_HEROES) {
      for (const vp of EXPECTED_VIEWPORTS) {
        const key = `${lesson}|${hero}|${vp}`;
        if (!validKeySet.has(key)) {
          missingCombos.push(key);
        }
      }
    }
  }
  if (missingCombos.length > 0) {
    addViolation(
      'GLOBAL',
      'combinations',
      'MISSING_COMBINATIONS_COVERAGE',
      `缺少 ${missingCombos.length} 个唯一组合（样例：${missingCombos.slice(0, 8).join(', ')}${missingCombos.length > 8 ? ' ...' : ''}）`,
    );
  }
  if (combos.length !== EXPECTED_TOTAL_COMBINATIONS) {
    addViolation(
      'GLOBAL',
      'combinations',
      'INVALID_TOTAL_COUNT',
      `组合总数应严格等于 ${EXPECTED_TOTAL_COMBINATIONS}，实际为 ${combos.length}`,
    );
  }

  return {
    ok: violations.length === 0 && stats.passedCombinations === EXPECTED_TOTAL_COMBINATIONS,
    stats,
    violations,
  };
}

/**
 * 构造一份最小有效 PNG（1x1 像素合法 PNG，约 67 bytes）用于自测
 */
function makeMinimalValidPng() {
  return Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489' +
    '0000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex',
  );
}

/**
 * 构造一份完整的合成 144 组对照报告（写到独立临时目录）
 */
function buildSyntheticValidReport(tmpDir) {
  const shotDir = path.join(tmpDir, 'screenshots');
  const exportDir = path.join(tmpDir, 'exports');
  fs.mkdirSync(shotDir, { recursive: true });
  fs.mkdirSync(exportDir, { recursive: true });

  const pngBytes = makeMinimalValidPng();
  const combinations = [];

  for (const lessonId of EXPECTED_LESSONS) {
    for (const hero of EXPECTED_HEROES) {
      for (const viewport of EXPECTED_VIEWPORTS) {
        const comboId = `${lessonId}_${hero}_${viewport}`;
        const shotRel = path.join('screenshots', `${comboId}.png`);
        fs.writeFileSync(path.join(tmpDir, shotRel), pngBytes);

        const dynMarker = `DYN-${lessonId}-${hero}-${viewport}-OK`;
        const exportRel = path.join('exports', `${comboId}-handoff.json`);
        const exportPayload = {
          episodeId: lessonId,
          heroId: hero,
          heroName: hero === 'chen' ? '陈一航' : '唐悦',
          viewport,
          runMode: 'simulation',
          dynamicMarker: dynMarker,
          evidence: {
            core: { verified: true, summary: `完成 ${lessonId} 核心任务与动态重算` },
            errorAndFix: { counterexampleBlocked: true, recovered: true },
            businessImpact: { text: `说明 ${lessonId} 业务影响与口径差异` },
          },
        };
        fs.writeFileSync(path.join(tmpDir, exportRel), JSON.stringify(exportPayload, null, 2), 'utf8');

        const coreFlow = {
          predictionOk: true,
          coreOperationOk: true,
          counterexampleRejectedOk: true,
          fixRecoveryOk: true,
          businessImpactOk: true,
          submitOk: true,
          input: `${lessonId} 业务输入数据集（含交叉数据）`,
          expected: `${lessonId} 独立预期结果（不含错例）`,
          actual: `${lessonId} 实测输出与预期完全一致 [${dynMarker}]`,
          errorEvidence: `${lessonId} 反例提交被系统明确拒绝：缺前置关键证据`,
          fixEvidence: `${lessonId} 修复后重新核验通过，交接单生成成功`,
          dynamicMarker: dynMarker,
          ...(lessonId === 'E24' ? { nineActsCompleted: true, actsCompleted: 9 } : {}),
        };

        combinations.push({
          comboId,
          lessonId,
          hero,
          viewport,
          status: 'PASS',
          hallOpened: true,
          openingP1Ok: true,
          openingP2Ok: true,
          officeOk: true,
          heroApplied: true,
          desktopOk: true,
          windowManager: {
            windowOpened: true,
            noDuplicateFullscreen: true,
            appSwitchOk: true,
            minimizeRestoreOk: true,
            testedActions: ['open', 'minimize', 'restore', 'switch-app'],
          },
          shortcuts: {
            f7Ok: true,
            f8Ok: true,
            escOk: true,
          },
          coreFlow,
          handoffExport: {
            downloaded: true,
            parsedVerified: true,
            filePath: exportRel,
            expectedTokens: [dynMarker],
          },
          reloadResume: {
            reloaded: true,
            statePreserved: true,
          },
          isolation: {
            ok: true,
            cleanExitOk: true,
            crossLeakDetected: false,
          },
          screenshots: [shotRel],
          consoleErrors: [],
          pageErrors: [],
          httpErrors: [],
          externalRequests: [],
          defects: [],
        });
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    buildId: 'selftest-r2-synthetic',
    combinations,
  };
}

/**
 * 反向拒绝自测 + 正向对照自测
 */
export function runSelfTest() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag14-r2-audit-selftest-'));
  const results = [];
  try {
    // 1. 正向对照：完整 144 组合有效报告必须通过
    const validReport = buildSyntheticValidReport(tmpDir);
    const rValid = auditR2Report(validReport, { baseDir: tmpDir });
    results.push({
      case: 'POSITIVE_VALID_144',
      expectedOk: true,
      actualOk: rValid.ok,
      violationCount: rValid.violations.length,
      passed: rValid.ok === true && rValid.stats.passedCombinations === 144,
    });

    // 2. 反向用例 A：缺项报告（模拟首轮：仅 24 组有 coreFlow/windowManager，48 组有 shortcuts，缺 reloadResume/isolation/handoffExport）
    const missingReport = structuredClone(validReport);
    missingReport.combinations.forEach((c, idx) => {
      if (!(c.hero === 'chen' && c.viewport === '1920x1080')) {
        c.coreFlow = null;
        c.windowManager = null;
      }
      if (c.viewport !== '1920x1080') {
        c.shortcuts = null;
      }
      if (idx % 5 === 0) {
        c.reloadResume = { skipped: true };
        c.isolation = null;
        c.handoffExport = true; // 裸 true 必须被拒
      }
    });
    const rMissing = auditR2Report(missingReport, { baseDir: tmpDir });
    const missingCodes = new Set(rMissing.violations.map((v) => v.code));
    const missingPassed =
      rMissing.ok === false &&
      missingCodes.has('MISSING_OR_STUB_CORE_FLOW') &&
      missingCodes.has('MISSING_OR_STUB_WINDOW_MANAGER') &&
      missingCodes.has('MISSING_OR_STUB_SHORTCUTS') &&
      missingCodes.has('MISSING_OR_STUB_RELOAD_RESUME') &&
      missingCodes.has('MISSING_OR_STUB_ISOLATION') &&
      missingCodes.has('MISSING_OR_STUB_HANDOFF_EXPORT') &&
      missingCodes.has('FALSE_PASS_DETECTED');
    results.push({
      case: 'NEGATIVE_MISSING_ITEMS_REPORT',
      expectedOk: false,
      actualOk: rMissing.ok,
      violationCount: rMissing.violations.length,
      detectedCodes: [...missingCodes],
      passed: missingPassed,
    });

    // 3. 反向用例 B：错误结果 / 伪通过报告（144 组全填满且都写 status=PASS，但暗藏 6 类作弊/错误结果）
    const wrongReport = structuredClone(validReport);
    // B1: E17 用通用算式 SELECT 120 + 35 冒充月报
    wrongReport.combinations[16 * 6].coreFlow.input = "SELECT 120 + 35 AS DynamicTotal, 'AG14_LIVE_CALC' AS Tag;";
    // B2: E01 反例无证据（空 errorEvidence 且 errorTriggerOk=false）
    wrongReport.combinations[0].coreFlow.counterexampleRejectedOk = false;
    wrongReport.combinations[0].coreFlow.errorEvidence = '';
    // B3: E05 交接文件不存在
    wrongReport.combinations[4 * 6].handoffExport.filePath = 'exports/non-existent-handoff.json';
    // B4: E10 交接文件内容被篡改，丢失本轮动态证据 token
    const badExportRel = 'exports/tampered-e10.json';
    fs.writeFileSync(
      path.join(tmpDir, badExportRel),
      JSON.stringify({ episodeId: 'E10', heroId: 'chen', note: '静态空模板，无本轮动态结果字段' }),
      'utf8',
    );
    wrongReport.combinations[9 * 6].handoffExport.filePath = badExportRel;
    // B5: E24 未完成九幕
    wrongReport.combinations[23 * 6].coreFlow.nineActsCompleted = false;
    wrongReport.combinations[23 * 6].coreFlow.actsCompleted = 2;
    // B6: E02 复用首轮历史截图 + 存在 pageErrors 却声明 PASS
    wrongReport.combinations[1 * 6].screenshots = ['work/antigravity/ag14-swarm/evidence/screenshots/E02_fake.png'];
    wrongReport.combinations[1 * 6].pageErrors = ['TypeError: Cannot read properties of null'];

    const rWrong = auditR2Report(wrongReport, { baseDir: tmpDir });
    const wrongCodes = new Set(rWrong.violations.map((v) => v.code));
    const wrongMsgs = rWrong.violations.map((v) => v.message).join(' | ');
    const wrongPassed =
      rWrong.ok === false &&
      wrongCodes.has('CORE_FLOW_FAILED') &&
      wrongCodes.has('HANDOFF_EXPORT_FAILED') &&
      wrongCodes.has('SCREENSHOT_AUDIT_FAILED') &&
      wrongCodes.has('RUNTIME_HYGIENE_FAILED') &&
      wrongCodes.has('FALSE_PASS_DETECTED') &&
      /黑名单/.test(wrongMsgs) &&
      /不存在/.test(wrongMsgs) &&
      /缺少本轮动态实算证据/.test(wrongMsgs) &&
      /九幕/.test(wrongMsgs) &&
      /禁止复用首轮历史截图/.test(wrongMsgs);
    results.push({
      case: 'NEGATIVE_WRONG_RESULTS_FAKE_PASS_REPORT',
      expectedOk: false,
      actualOk: rWrong.ok,
      violationCount: rWrong.violations.length,
      detectedCodes: [...wrongCodes],
      passed: wrongPassed,
    });

    // 4. 反向用例 C：组合数量不足 / 重复组合
    const dupReport = structuredClone(validReport);
    dupReport.combinations[143] = structuredClone(dupReport.combinations[0]);
    const rDup = auditR2Report(dupReport, { baseDir: tmpDir });
    const dupCodes = new Set(rDup.violations.map((v) => v.code));
    results.push({
      case: 'NEGATIVE_DUPLICATE_AND_MISSING_COVERAGE',
      expectedOk: false,
      actualOk: rDup.ok,
      violationCount: rDup.violations.length,
      detectedCodes: [...dupCodes],
      passed: rDup.ok === false && dupCodes.has('DUPLICATE_COMBINATION') && dupCodes.has('MISSING_COMBINATIONS_COVERAGE'),
    });

    const allOk = results.every((r) => r.passed);
    return { ok: allOk, results };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function parseCliArgs(argv) {
  const args = { selfTest: false, report: null, baseDir: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--self-test') args.selfTest = true;
    else if (a === '--json') args.json = true;
    else if (a === '--report' && argv[i + 1]) args.report = argv[++i];
    else if (a === '--base-dir' && argv[i + 1]) args.baseDir = argv[++i];
    else if (!a.startsWith('--') && !args.report) args.report = a;
  }
  return args;
}

if (path.resolve(process.argv[1] || '') === path.resolve(__filename)) {
  const cli = parseCliArgs(process.argv.slice(2));

  if (cli.selfTest) {
    const st = runSelfTest();
    if (cli.json) {
      console.log(JSON.stringify(st, null, 2));
    } else {
      console.log('=== AG14-R2 Independent Auditor Self-Test ===');
      for (const r of st.results) {
        console.log(`[${r.passed ? 'PASS' : 'FAIL'}] ${r.case} | expectedOk=${r.expectedOk} actualOk=${r.actualOk} violations=${r.violationCount}`);
        if (r.detectedCodes) console.log(`       detectedCodes: ${r.detectedCodes.join(', ')}`);
      }
      console.log(`SELF-TEST OVERALL: ${st.ok ? 'PASS (exit 0)' : 'FAIL (exit 1)'}`);
    }
    process.exit(st.ok ? 0 : 1);
  }

  if (!cli.report) {
    console.error('用法：node audit-r2-report.mjs --report <path/to/report.json> [--base-dir <dir>] [--json]');
    console.error('  或：node audit-r2-report.mjs --self-test');
    process.exit(2);
  }

  const absReport = path.resolve(cli.report);
  if (!fs.existsSync(absReport)) {
    console.error(`[AUDIT REJECT] 报告文件不存在：${absReport}`);
    process.exit(1);
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(absReport, 'utf8'));
  } catch (err) {
    console.error(`[AUDIT REJECT] 报告 JSON 解析失败：${err.message}`);
    process.exit(1);
  }

  const res = auditR2Report(parsed, { reportPath: absReport, baseDir: cli.baseDir });
  if (cli.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`=== AG14-R2 Independent 144-Combination Audit ===`);
    console.log(`Report: ${absReport}`);
    console.log(`Verdict: ${res.ok ? 'AUDIT_PASS (144/144)' : 'AUDIT_REJECT'}`);
    console.log(`Combinations: found=${res.stats.totalFound}/${res.stats.totalExpected}, uniqueValid=${res.stats.uniqueValidKeys}, passed=${res.stats.passedCombinations}, failed=${res.stats.failedCombinations}`);
    console.log('Dimensions:');
    for (const [dim, s] of Object.entries(res.stats.dimensions)) {
      console.log(`  - ${dim}: executed=${s.executed}, passed=${s.passed}, failed=${s.failed}, blocked=${s.blocked}, untested=${s.untested}`);
    }
    console.log(`Total violations: ${res.violations.length}`);
    for (const v of res.violations.slice(0, 40)) {
      console.log(`  [${v.code}] ${v.comboId}.${v.field}: ${v.message}`);
    }
    if (res.violations.length > 40) {
      console.log(`  ... and ${res.violations.length - 40} more violations`);
    }
  }
  process.exit(res.ok ? 0 : 1);
}
