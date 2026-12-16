#!/usr/bin/env node
/**
 * AG10 蜂群全学期课程包全量静态、结构与逻辑校验引擎（零外部依赖，Node.js >= 20）
 *
 * 覆盖：
 *  1. 24/24 课结构完整性与 Schema 校验
 *  2. 175/175 K 号覆盖与工单/学时唯一真源核对
 *  3. 跨课 5-gram 模板重复度检测
 *  4. TODO / TBD / 待补充 / 后续补充 / 占位内容 零容忍扫描
 *  5. 师生隔离核验 & acceptance.json studentPackageWhitelist 真实文件存在检查
 *  6. 全 ag10-swarm/ 目录 API Key 与敏感隐私零泄露扫描
 *  7. 互动类别标注合规性检查（防静态揭示/选择题冒充沙盒实算）
 *  8. 24 课 tests/verify-e##.mjs 执行
 *  9. Codex 专项静态回归核查（E10/E14/E17/E18/E23/E24）
 * 10. 严格分层输出 reports/VALIDATION_SUMMARY.md
 *
 * 用法：
 *   node work/antigravity/ag10-swarm/tests/validate-all.mjs
 *   node work/antigravity/ag10-swarm/tests/validate-all.mjs --lesson E17,E23
 *   node work/antigravity/ag10-swarm/tests/validate-all.mjs --no-lesson-tests
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SWARM_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SWARM_ROOT, '..', '..', '..');

const MAPPING_PATH = path.join(REPO_ROOT, 'docs', '星火数科_启动评审', '课程与工单映射.json');
const STANDARDS_DIR = path.join(SWARM_ROOT, 'standards');
const SCHEMA_PATH = path.join(STANDARDS_DIR, 'course-schema.json');
const COMMON_IDS_PATH = path.join(STANDARDS_DIR, 'COMMON_IDS.json');
const SEMESTER_PLAN_PATH = path.join(SWARM_ROOT, 'curriculum', 'semester-plan.json');
const K175_MATRIX_PATH = path.join(SWARM_ROOT, 'knowledge', 'k175-coverage-matrix.json');
const COURSES_DIR = path.join(SWARM_ROOT, 'courses');
const REPORTS_DIR = path.join(SWARM_ROOT, 'reports');

const REQUIRED_LESSON_JSONS = [
  'lesson.json',
  'objectives.json',
  'timeline.json',
  'story.json',
  'dialogue.json',
  'mail.json',
  'im.json',
  'events.json',
  'interactions.json',
  'acceptance.json',
];

const REQUIRED_LESSON_MDS = [
  'handbook.md',
  'teaching-plan.md',
  'teacher-runbook.md',
  'animation-storyboard.md',
  'HANDOFF.md',
];

const REQUIRED_LESSON_DIRS = ['lab', 'student', 'assets', 'tests'];

const PLACEHOLDER_PATTERNS = [
  { label: '后续补充', re: /后续补充/g },
  { label: '此处填写', re: /此处填写/g },
  { label: '待补充', re: /待补充/g },
  { label: '占位内容', re: /占位内容/g },
  { label: 'TODO', re: /\bTODO\b/g },
  { label: 'TBD', re: /\bTBD\b/g },
];

const FORCE_MISTAKE_PATTERNS = [
  { label: '强迫学生犯错', re: /强迫学生犯错/g },
  { label: '强制犯错', re: /强制(?:学生)?犯错/g },
  { label: '必须先犯错', re: /必须先犯错/g },
  { label: '必须写错才能', re: /必须(?:写错|出错|犯错)才能/g },
  { label: '只有犯错才能推进', re: /只有(?:犯错|出错)才能推进/g },
];

const STUDENT_FORBIDDEN_NAME_PATTERNS = [
  /teacher-runbook/i,
  /^08-/,
  /^99-/,
  /教师走课单/,
  /教师参考解/,
  /参考答案/,
];

const STUDENT_FORBIDDEN_CONTENT_PATTERNS = [
  { label: 'teacher-runbook', re: /teacher-runbook/gi },
  { label: '教师走课单', re: /教师走课单/g },
  { label: '完整教师参考解', re: /完整教师参考解/g },
  { label: '教师专用参考答案', re: /教师专用(?:参考)?答案/g },
];

const SECURITY_PATTERNS = [
  { label: 'API Key (sk-...)', re: /\bsk-[A-Za-z0-9_-]{16,}\b/g },
  { label: 'Google API Key (AIza...)', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { label: '硬编码 DashScope Key', re: /DASHSCOPE_API_KEY\s*[:=]\s*['"][A-Za-z0-9_-]{12,}['"]/g },
  { label: '疑似真实手机号', re: /(?<!\d)1[3-9]\d{9}(?!\d)/g },
  { label: '疑似真实身份证号', re: /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g },
  { label: '真实数据库连接密码', re: /(?:Password|Pwd)\s*=\s*[^;'"\s]{4,}/gi },
];

const ABSOLUTE_PATH_PATTERNS = [
  { label: 'Windows 盘符绝对路径', re: /(?:^|[\s"'`(])([A-Za-z]:\\[^\s"'`)]+)/g },
  { label: 'file:// 绝对链接', re: /file:\/\/\/[A-Za-z]:/gi },
];

const PROTECTED_DBS = [
  'XiangNong_Lab',
  'XiangNong_Lab_Full',
  'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time',
  'XN24_01',
];

const FILE_EXT_RE = /\.(json|md|sql|csv|png|jpe?g|webp|svg|wav|mp3|mjs|js|html|css|txt|py)$/i;
const TEXT_EXTS = new Set(['.json', '.md', '.sql', '.csv', '.txt', '.mjs', '.js', '.html', '.css', '.py', '.cmd', '.ps1']);

const VALID_INTERACTION_LABELS = [
  '沙盒实算',
  '沙盒实时计算',
  '教学模拟',
  '教学模拟与预设推演',
  'SQL Server 实测',
  'SQL Server实测',
  'SQL Server 真实执行',
  '离线复算',
  'sandbox',
  'simulation',
  'sql_server_verified',
  'guided_simulation',
];

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = {
    lessons: null,
    writeReport: null,
    runLessonTests: true,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--lesson' && argv[i + 1]) {
      opts.lessons = argv[++i]
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
    } else if (arg.startsWith('--lesson=')) {
      opts.lessons = arg
        .slice('--lesson='.length)
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
    } else if (arg === '--no-report') {
      opts.writeReport = false;
    } else if (arg === '--write-report') {
      opts.writeReport = true;
    } else if (arg === '--run-lesson-tests') {
      opts.runLessonTests = true;
    } else if (arg === '--no-lesson-tests') {
      opts.runLessonTests = false;
    }
  }
  if (opts.writeReport === null) {
    opts.writeReport = !opts.lessons;
  }
  return opts;
}

function relFromSwarm(absPath) {
  return path.relative(SWARM_ROOT, absPath).replace(/\\/g, '/');
}

function readJsonSafe(absPath) {
  if (!fs.existsSync(absPath)) {
    return { exists: false, data: null, error: '文件不存在' };
  }
  try {
    const raw = fs.readFileSync(absPath, 'utf8');
    if (!raw.trim()) {
      return { exists: true, data: null, error: '文件为空' };
    }
    return { exists: true, data: JSON.parse(raw), raw, error: null };
  } catch (err) {
    return { exists: true, data: null, error: `JSON 解析失败: ${err.message}` };
  }
}

function walkFiles(dirPath, results = []) {
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, results);
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function normalizeTicketId(t) {
  const str = String(t).trim().toUpperCase();
  const m = str.match(/(\d+)/);
  if (!m) return str;
  return `T${m[1].padStart(2, '0')}`;
}

function extractKIds(obj, out = new Set()) {
  if (obj == null) return out;
  if (typeof obj === 'string') {
    const matches = obj.match(/\bK\d{3}\b/g);
    if (matches) matches.forEach((k) => out.add(k));
    return out;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) extractKIds(item, out);
    return out;
  }
  if (typeof obj === 'object') {
    for (const val of Object.values(obj)) extractKIds(val, out);
  }
  return out;
}

function extractTicketIds(lessonObj) {
  const out = new Set();
  const candidates = [
    lessonObj?.ticket,
    lessonObj?.tickets,
    lessonObj?.ticketId,
    lessonObj?.ticketIds,
    lessonObj?.ticket_id,
    lessonObj?.ticket_ids,
    lessonObj?.workOrder,
    lessonObj?.workOrders,
  ];
  for (const c of candidates) {
    if (!c) continue;
    if (Array.isArray(c)) {
      for (const item of c) {
        if (typeof item === 'string' || typeof item === 'number') {
          out.add(normalizeTicketId(item));
        } else if (item && typeof item === 'object' && (item.id || item.ticketId || item.code)) {
          out.add(normalizeTicketId(item.id || item.ticketId || item.code));
        }
      }
    } else if (typeof c === 'string' || typeof c === 'number') {
      const matches = String(c).match(/T?\d{2}/gi);
      if (matches) matches.forEach((m) => out.add(normalizeTicketId(m)));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 轻量级 JSON Schema 校验器
// ---------------------------------------------------------------------------

function resolveRef(rootSchema, ref) {
  if (!ref || !ref.startsWith('#/')) return null;
  const parts = ref.slice(2).split('/');
  let cur = rootSchema;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) cur = cur[p];
    else return null;
  }
  return cur;
}

function validateAgainstSchema(value, schema, rootSchema, pointer = '$', errors = []) {
  if (!schema || typeof schema !== 'object') return errors;
  if (schema.$ref) {
    const resolved = resolveRef(rootSchema, schema.$ref);
    if (resolved) return validateAgainstSchema(value, resolved, rootSchema, pointer, errors);
    return errors;
  }
  if (schema.oneOf && Array.isArray(schema.oneOf)) {
    const passed = schema.oneOf.some((sub) => validateAgainstSchema(value, sub, rootSchema, pointer, []).length === 0);
    if (!passed) errors.push(`${pointer}: 不满足 oneOf 中任一结构约束`);
    return errors;
  }
  if (schema.anyOf && Array.isArray(schema.anyOf)) {
    const passed = schema.anyOf.some((sub) => validateAgainstSchema(value, sub, rootSchema, pointer, []).length === 0);
    if (!passed) errors.push(`${pointer}: 不满足 anyOf 中任一结构约束`);
    return errors;
  }
  if (schema.allOf && Array.isArray(schema.allOf)) {
    for (const sub of schema.allOf) validateAgainstSchema(value, sub, rootSchema, pointer, errors);
  }
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    const actual =
      value === null
        ? 'null'
        : Array.isArray(value)
          ? 'array'
          : typeof value === 'number' && Number.isInteger(value)
            ? 'integer'
            : typeof value;
    const typeOk = types.some((t) => t === actual || (t === 'number' && actual === 'integer'));
    if (!typeOk) {
      errors.push(`${pointer}: 期望类型 ${types.join('|')}，实际为 ${actual}`);
      return errors;
    }
  }
  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${pointer}: 期望常量 ${JSON.stringify(schema.const)}，实际为 ${JSON.stringify(value)}`);
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    errors.push(`${pointer}: 值 ${JSON.stringify(value)} 不在允许枚举 [${schema.enum.join(', ')}] 内`);
  }
  if (typeof value === 'string') {
    if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
      errors.push(`${pointer}: 字符串长度 ${value.length} 小于 minLength(${schema.minLength})`);
    }
    if (typeof schema.pattern === 'string') {
      if (!new RegExp(schema.pattern).test(value)) {
        errors.push(`${pointer}: 字符串 "${value}" 不匹配正则 /${schema.pattern}/`);
      }
    }
  }
  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) {
      errors.push(`${pointer}: 数值 ${value} 小于 minimum(${schema.minimum})`);
    }
    if (typeof schema.maximum === 'number' && value > schema.maximum) {
      errors.push(`${pointer}: 数值 ${value} 大于 maximum(${schema.maximum})`);
    }
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) {
      errors.push(`${pointer}: 数组长度 ${value.length} 小于 minItems(${schema.minItems})`);
    }
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) {
      errors.push(`${pointer}: 数组长度 ${value.length} 大于 maxItems(${schema.maxItems})`);
    }
    if (schema.uniqueItems === true) {
      const seen = new Set();
      for (const item of value) {
        const key = typeof item === 'object' ? JSON.stringify(item) : String(item);
        if (seen.has(key)) {
          errors.push(`${pointer}: 数组包含重复项 ${key}`);
          break;
        }
        seen.add(key);
      }
    }
    if (schema.items && typeof schema.items === 'object') {
      value.forEach((item, idx) => validateAgainstSchema(item, schema.items, rootSchema, `${pointer}[${idx}]`, errors));
    }
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (!(reqKey in value) || value[reqKey] === undefined) {
          errors.push(`${pointer}: 缺少必填字段 "${reqKey}"`);
        }
      }
    }
    if (schema.properties && typeof schema.properties === 'object') {
      for (const [k, subSchema] of Object.entries(schema.properties)) {
        if (k in value && value[k] !== undefined) {
          validateAgainstSchema(value[k], subSchema, rootSchema, `${pointer}.${k}`, errors);
        }
      }
    }
  }
  return errors;
}

function getSubSchemaForFile(courseSchema, fileName) {
  if (!courseSchema || typeof courseSchema !== 'object') return null;
  const stem = fileName.replace(/\.json$/i, '');
  const defs = courseSchema.$defs || courseSchema.definitions || courseSchema.files || courseSchema.schemas || {};
  const candidates = [
    courseSchema.properties?.[stem],
    courseSchema.properties?.[fileName],
    defs[stem],
    defs[fileName],
    defs[`${stem}Schema`],
    defs[stem.charAt(0).toUpperCase() + stem.slice(1)],
  ];
  return candidates.find((c) => c && typeof c === 'object') || null;
}

// ---------------------------------------------------------------------------
// 公共词典解析
// ---------------------------------------------------------------------------

function extractCommonDictionaries(commonIds) {
  const dict = { loaded: false, roles: new Set(), verificationLabels: new Set() };
  if (!commonIds || typeof commonIds !== 'object') return dict;
  dict.loaded = true;

  const collectIds = (node, targetSet) => {
    if (!node) return;
    if (typeof node === 'string') targetSet.add(node);
    else if (Array.isArray(node)) {
      for (const item of node) {
        if (typeof item === 'string') targetSet.add(item);
        else if (item && typeof item === 'object') {
          const id = item.id || item.code || item.key || item.name || item.label;
          if (typeof id === 'string') targetSet.add(id);
          if (typeof item.label === 'string') targetSet.add(item.label);
        }
      }
    } else if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (['description', 'note', 'notes', 'version'].includes(k)) continue;
        if (typeof v === 'string') {
          targetSet.add(k);
          targetSet.add(v);
        } else if (v && typeof v === 'object' && !Array.isArray(v)) {
          targetSet.add(k);
          if (typeof v.id === 'string') targetSet.add(v.id);
          if (typeof v.label === 'string') targetSet.add(v.label);
          if (typeof v.name === 'string') targetSet.add(v.name);
        } else if (Array.isArray(v)) {
          collectIds(v, targetSet);
        }
      }
    }
  };

  if (Array.isArray(commonIds.roles?.allValidIds)) {
    commonIds.roles.allValidIds.forEach((id) => dict.roles.add(id));
  } else {
    collectIds(commonIds.roles || commonIds.characters || commonIds.cast, dict.roles);
  }
  collectIds(
    commonIds.verificationLabels ||
      commonIds.verification_labels ||
      commonIds.verificationModes ||
      commonIds.labVerificationLevels,
    dict.verificationLabels
  );
  return dict;
}

// ---------------------------------------------------------------------------
// 90 分钟时间线核对
// ---------------------------------------------------------------------------

function extractTimelineMetrics(timelineData) {
  const result = {
    totalRegularMinutes: null,
    part1Minutes: null,
    part2Minutes: null,
    hasBuffer: false,
    hasCondensedPlan: false,
    hasOfflinePlan: false,
    detail: '',
  };
  if (!timelineData || typeof timelineData !== 'object') return result;

  const rawText = JSON.stringify(timelineData);
  result.hasBuffer = /buffer|缓冲/i.test(rawText);
  result.hasCondensedPlan = /condensed|fallback|shortened|behind|精简|进度落后/i.test(rawText);
  result.hasOfflinePlan = /offline|disconnect|断网|离线/i.test(rawText);

  const getDur = (item) => {
    if (!item || typeof item !== 'object') return null;
    for (const k of ['durationMinutes', 'duration_minutes', 'durationMin', 'duration_min', 'minutes', 'duration']) {
      if (typeof item[k] === 'number') return item[k];
    }
    return null;
  };
  const isOptionalOrNonRegular = (item) => {
    if (!item || typeof item !== 'object') return false;
    if (item.optional === true || item.isBackup === true || item.isFallback === true) return true;
    const kind = String(item.type || item.category || item.kind || '').toLowerCase();
    return /(fallback|offline|condensed|backup)/.test(kind);
  };
  const sumArray = (arr) => {
    if (!Array.isArray(arr) || arr.length === 0) return null;
    let sum = 0;
    let found = false;
    for (const item of arr) {
      if (isOptionalOrNonRegular(item)) continue;
      const d = getDur(item);
      if (d !== null) {
        sum += d;
        found = true;
      }
    }
    return found ? sum : null;
  };

  const sectionsArr = timelineData.sections || timelineData.sessions || timelineData.parts || timelineData.periods;
  if (Array.isArray(sectionsArr) && sectionsArr.length > 0) {
    let sum = 0;
    let found = false;
    const partSums = [];
    for (const sec of sectionsArr) {
      const subArr = sec.segments || sec.steps || sec.blocks || sec.activities || sec.items;
      let secSum = sumArray(subArr);
      if (secSum === null) secSum = getDur(sec);
      if (secSum !== null) {
        sum += secSum;
        partSums.push(secSum);
        found = true;
      }
    }
    if (found) {
      result.totalRegularMinutes = sum;
      if (partSums.length >= 2) {
        result.part1Minutes = partSums[0];
        result.part2Minutes = partSums[1];
      }
      result.detail = `按分节求和=${sum}分钟 (${partSums.join('+')})`;
      return result;
    }
  }

  for (const key of ['segments', 'steps', 'blocks', 'phases', 'activities', 'timeline', 'regularSegments']) {
    const s = sumArray(timelineData[key]);
    if (s !== null) {
      result.totalRegularMinutes = s;
      result.detail = `按 ${key} 求和=${s}分钟`;
      return result;
    }
  }

  const topDur = getDur(timelineData) ?? timelineData.totalMinutes ?? timelineData.total_minutes ?? null;
  if (typeof topDur === 'number') {
    result.totalRegularMinutes = topDur;
    result.detail = `仅检测到顶层总时长=${topDur}分钟`;
  }
  return result;
}

// ---------------------------------------------------------------------------
// 相对路径与链接核对
// ---------------------------------------------------------------------------

function resolveRelativeCandidate(refPath, baseFile) {
  if (!refPath || /^(https?:|mailto:|#|data:|javascript:)/i.test(refPath)) return { skip: true };
  const clean = refPath.split('#')[0].split('?')[0].trim();
  if (!clean) return { skip: true };
  if (/^[A-Za-z]:[\\/]/.test(clean) || /^file:\/\//i.test(clean)) {
    return { skip: false, isAbsolute: true, exists: false, clean };
  }
  const baseDir = path.dirname(baseFile);
  const candidates = [
    path.resolve(baseDir, clean),
    path.resolve(SWARM_ROOT, clean),
    path.resolve(REPO_ROOT, clean),
  ];
  const matched = candidates.find((p) => fs.existsSync(p));
  return { skip: false, isAbsolute: false, exists: Boolean(matched), clean };
}

function scanRelativePathsInMarkdown(content, absFile) {
  const issues = [];
  const stripped = content.replace(/```[\s\S]*?```/g, '');
  const linkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;
  let m;
  while ((m = linkRe.exec(stripped)) !== null) {
    const rawTarget = m[1].trim().replace(/^<|>$/g, '').split(/\s+/)[0];
    const check = resolveRelativeCandidate(rawTarget, absFile);
    if (check.skip) continue;
    if (check.isAbsolute) issues.push({ severity: 'P1', msg: `Markdown 链接含绝对路径: ${rawTarget}` });
    else if (!check.exists) issues.push({ severity: 'P1', msg: `Markdown 相对链接目标不存在: ${rawTarget}` });
  }
  return issues;
}

function scanRelativePathsInJson(data, absFile, issues = []) {
  if (data == null) return issues;
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (trimmed.length < 260 && !trimmed.includes('\n') && FILE_EXT_RE.test(trimmed)) {
      if (!/\s/.test(trimmed) || trimmed.includes('/')) {
        const check = resolveRelativeCandidate(trimmed, absFile);
        if (!check.skip) {
          if (check.isAbsolute) issues.push({ severity: 'P1', msg: `JSON 含绝对路径: ${trimmed}` });
          else if (!check.exists && (trimmed.includes('/') || trimmed.startsWith('.'))) {
            issues.push({ severity: 'P1', msg: `JSON 引用的相对路径不存在: ${trimmed}` });
          }
        }
      }
    }
    return issues;
  }
  if (Array.isArray(data)) {
    for (const item of data) scanRelativePathsInJson(item, absFile, issues);
    return issues;
  }
  if (typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) {
      if (['example', 'template', 'outputPath', 'expectedOutput', 'forbidCrossEpisodeLabels'].includes(k)) continue;
      scanRelativePathsInJson(v, absFile, issues);
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// 5-gram Shingle Jaccard 跨课重复度检测
// ---------------------------------------------------------------------------

function buildShingles(text, k = 5) {
  const clean = text.replace(/[\s\p{P}\p{S}]/gu, '');
  const set = new Set();
  for (let i = 0; i <= clean.length - k; i++) set.add(clean.slice(i, i + k));
  return set;
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  const [small, large] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const s of small) if (large.has(s)) inter++;
  return inter / (setA.size + setB.size - inter);
}

// ---------------------------------------------------------------------------
// 课程映射唯一真源
// ---------------------------------------------------------------------------

function loadCourseMapping() {
  const res = readJsonSafe(MAPPING_PATH);
  if (res.error) throw new Error(`无法读取唯一真源 课程与工单映射.json: ${res.error}`);
  const m = res.data;
  const sectionToKs = new Map();
  const allKSet = new Set();
  for (const mod of m.modules) {
    for (const sec of mod.sections) {
      const ks = sec.points.map((p) => p.id);
      sectionToKs.set(sec.section, ks);
      ks.forEach((k) => allKSet.add(k));
    }
  }

  const sessionsById = new Map();
  const allTickets = new Set();
  let totalPeriods = 0;
  for (const s of m.sessions) {
    const lessonId = `E${String(s.session).padStart(2, '0')}`;
    const tickets = s.tickets.map(normalizeTicketId);
    tickets.forEach((t) => allTickets.add(t));
    totalPeriods += s.periods;
    const expectedKs = [];
    for (const sec of s.sections) {
      for (const k of sectionToKs.get(sec) || []) {
        if (!expectedKs.includes(k)) expectedKs.push(k);
      }
    }
    sessionsById.set(lessonId, {
      lessonId,
      session: s.session,
      week: s.week,
      periods: s.periods,
      format: s.format,
      title: s.title,
      tickets,
      sections: s.sections,
      expectedKs,
    });
  }

  return { sessionsById, allKSet, allTickets, totalSessions: m.sessions.length, totalPeriods };
}

// ---------------------------------------------------------------------------
// 全目录 API Key 与安全红线扫描（覆盖 ag10-swarm 全部文件）
// ---------------------------------------------------------------------------

function scanGlobalSecurity() {
  const findings = [];
  const allFiles = walkFiles(SWARM_ROOT);
  let scannedFiles = 0;
  for (const absFile of allFiles) {
    const rel = relFromSwarm(absFile);
    if (rel.startsWith('tests/validate-all.mjs') || rel.startsWith('tests/e2e-browser.mjs')) continue;
    const ext = path.extname(absFile).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;
    scannedFiles++;
    const content = fs.readFileSync(absFile, 'utf8');
    for (const pat of SECURITY_PATTERNS) {
      const matches = content.match(pat.re);
      if (matches) {
        const realHits = matches.filter((x) => {
          if (/^1[3-9]\d0{8}$/.test(x) || /^13800138000$/.test(x)) return false;
          if (/Password\s*=\s*(?:<|你的|xxx|your_|placeholder|\*{3,})/i.test(x)) return false;
          if (rel.startsWith('tests/test-') && x === 'sk-1234567890abcdef123456') return false;
          return true;
        });
        if (realHits.length > 0) {
          findings.push({
            severity: 'P0',
            category: 'global-security',
            message: `全仓安全扫描命中 "${pat.label}"（示例: ${realHits[0].slice(0, 8)}***）`,
            file: rel,
          });
        }
      }
      pat.re.lastIndex = 0;
    }
  }
  return { scannedFiles, findings };
}

// ---------------------------------------------------------------------------
// 互动类别标注合规性检查
// ---------------------------------------------------------------------------

function checkInteractionCategoryCompliance(interactionsData, interPath, add) {
  if (!interactionsData || typeof interactionsData !== 'object') return;
  const list = Array.isArray(interactionsData)
    ? interactionsData
    : Array.isArray(interactionsData.interactions)
      ? interactionsData.interactions
      : Array.isArray(interactionsData.widgets)
        ? interactionsData.widgets
        : Array.isArray(interactionsData.items)
          ? interactionsData.items
          : [interactionsData];

  let checkedCount = 0;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object') continue;
    checkedCount++;
    const itemRaw = JSON.stringify(item);
    const modeLabel =
      item.verificationLabel ||
      item.verificationMode ||
      item.computeMode ||
      item.categoryLabel ||
      item.modeLabel ||
      item.executionMode ||
      item.category ||
      item.mode ||
      '';
    const hasExplicitLabel =
      VALID_INTERACTION_LABELS.some((lbl) => String(modeLabel).includes(lbl)) ||
      /(沙盒实算|沙盒实时计算|教学模拟|教学模拟与预设推演|SQL Server\s*(?:实测|真实执行)|离线复算)/.test(itemRaw);

    if (!hasExplicitLabel) {
      add(
        'P1',
        'interaction-label',
        `interactions.json 第 ${i + 1} 项 (${item.id || item.widgetId || item.title || '未命名'}) 缺少明确的互动类别标注（须区分“沙盒实算 / 教学模拟 / SQL Server 实测”）`,
        interPath
      );
    }

    // 检查是否存在“静态揭示/选择题冒充沙盒实算”
    const typeStr = String(item.type || item.widgetType || item.interactionType || '').toLowerCase();
    const claimsRealSandbox = /沙盒实算/.test(String(modeLabel));
    const isStaticOrChoice =
      /(static|reveal|quiz|single[_-]?choice|multiple[_-]?choice|flashcard|accordion)/.test(typeStr) &&
      !/sandbox|sql|engine|calculator|simulator|builder/.test(typeStr);
    if (claimsRealSandbox && isStaticOrChoice) {
      add(
        'P0',
        'interaction-label',
        `interactions.json 第 ${i + 1} 项 (${item.id || item.title || '未命名'}) 类型为 "${typeStr}" 却标注为“沙盒实算”，涉嫌静态/选择题冒充真实计算`,
        interPath
      );
    }
  }
  return checkedCount;
}

// ---------------------------------------------------------------------------
// 单课校验
// ---------------------------------------------------------------------------

function validateLesson(lessonId, mapping, courseSchema, commonDict, runLessonTests) {
  const expected = mapping.sessionsById.get(lessonId);
  const lessonDir = path.join(COURSES_DIR, lessonId);
  const findings = [];
  const add = (severity, category, message, file = null) => {
    findings.push({ severity, category, message, file: file ? relFromSwarm(file) : null });
  };

  if (!fs.existsSync(lessonDir)) {
    return {
      lessonId,
      title: expected?.title || '未知',
      exists: false,
      status: 'MISSING',
      counts: { P0: 1, P1: 0, P2: 0 },
      findings: [{ severity: 'P0', category: 'completeness', message: `课程目录 courses/${lessonId}/ 尚未创建`, file: `courses/${lessonId}` }],
      metrics: { lessonTestStatus: 'MISSING', whitelistChecked: 0, whitelistMissing: 0 },
      shingles: new Set(),
    };
  }

  // 1. 必选文件与目录完整性
  const parsedJsons = {};
  for (const jsonName of REQUIRED_LESSON_JSONS) {
    const f = path.join(lessonDir, jsonName);
    const res = readJsonSafe(f);
    if (!res.exists) {
      add('P0', 'completeness', `缺少必选文件 ${jsonName}`, f);
    } else if (res.error) {
      add('P0', 'json-syntax', `${jsonName}: ${res.error}`, f);
    } else {
      parsedJsons[jsonName] = res.data;
      if (res.raw.trim().length < 50) {
        add('P0', 'quality', `${jsonName} 内容过短（${res.raw.trim().length} 字符），疑似空壳文件`, f);
      }
      if (courseSchema) {
        const subSchema = getSubSchemaForFile(courseSchema, jsonName);
        if (subSchema) {
          for (const se of validateAgainstSchema(res.data, subSchema, courseSchema)) {
            add('P1', 'schema', `${jsonName} Schema 不合规: ${se}`, f);
          }
        }
      }
      for (const pIssue of scanRelativePathsInJson(res.data, f)) {
        add(pIssue.severity, 'paths', pIssue.msg, f);
      }
    }
  }

  for (const mdName of REQUIRED_LESSON_MDS) {
    const f = path.join(lessonDir, mdName);
    if (!fs.existsSync(f)) {
      add('P0', 'completeness', `缺少必选文档 ${mdName}`, f);
    } else {
      const content = fs.readFileSync(f, 'utf8');
      if (content.trim().length < 80) {
        add('P0', 'quality', `${mdName} 内容过短（${content.trim().length} 字符），疑似敷衍/空文件`, f);
      }
      for (const pIssue of scanRelativePathsInMarkdown(content, f)) {
        add(pIssue.severity, 'paths', pIssue.msg, f);
      }
    }
  }

  for (const dirName of REQUIRED_LESSON_DIRS) {
    const d = path.join(lessonDir, dirName);
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) {
      add('P0', 'completeness', `缺少必选目录 ${dirName}/`, d);
    } else if (walkFiles(d).length === 0) {
      add('P0', 'completeness', `目录 ${dirName}/ 为空，无任何实际文件`, d);
    }
  }

  const assetManifest = path.join(lessonDir, 'assets', 'asset-manifest.json');
  if (!fs.existsSync(assetManifest)) {
    add('P0', 'completeness', '缺少必选子文件 assets/asset-manifest.json', assetManifest);
  } else {
    const amRes = readJsonSafe(assetManifest);
    if (amRes.error) add('P0', 'json-syntax', `assets/asset-manifest.json: ${amRes.error}`, assetManifest);
  }

  const verifyScriptExpected = path.join(lessonDir, 'tests', `verify-${lessonId.toLowerCase()}.mjs`);
  if (!fs.existsSync(verifyScriptExpected)) {
    add('P0', 'completeness', `缺少必选课内自检脚本 tests/verify-${lessonId.toLowerCase()}.mjs`, verifyScriptExpected);
  }

  // 2. 课程映射精确一致性（工单、K号、学时）
  const metrics = {
    expectedTickets: expected?.tickets || [],
    foundTickets: [],
    expectedKs: expected?.expectedKs || [],
    foundKs: [],
    timelineRegularMinutes: null,
    lessonTestStatus: 'SKIPPED',
    whitelistChecked: 0,
    whitelistMissing: 0,
    interactionsChecked: 0,
  };

  if (expected && parsedJsons['lesson.json']) {
    const lessonData = parsedJsons['lesson.json'];
    const foundTickets = extractTicketIds(lessonData);
    metrics.foundTickets = [...foundTickets].sort();
    for (const et of expected.tickets) {
      if (!foundTickets.has(et)) {
        add('P0', 'mapping', `lesson.json 缺少映射工单 ${et}（期望: ${expected.tickets.join(',')}，实际: ${metrics.foundTickets.join(',') || '无'}）`, path.join(lessonDir, 'lesson.json'));
      }
    }
    for (const ft of foundTickets) {
      if (!expected.tickets.includes(ft)) {
        add('P1', 'mapping', `lesson.json 出现映射外工单 ${ft}（期望: ${expected.tickets.join(',')}）`, path.join(lessonDir, 'lesson.json'));
      }
    }

    const primaryKs = Array.isArray(lessonData.knowledgePoints)
      ? new Set(lessonData.knowledgePoints.map((k) => String(k).trim()))
      : new Set([...extractKIds(lessonData), ...extractKIds(parsedJsons['objectives.json'])]);
    const allMentionedKs = new Set([
      ...extractKIds(lessonData),
      ...extractKIds(parsedJsons['objectives.json']),
    ]);
    metrics.foundKs = [...primaryKs].sort();

    const missingKs = expected.expectedKs.filter((k) => !primaryKs.has(k));
    if (missingKs.length > 0) {
      add('P0', 'mapping', `lesson.json knowledgePoints 遗漏课程映射知识点 (${missingKs.length}个): ${missingKs.join(', ')}`, path.join(lessonDir, 'lesson.json'));
    }
    const unexpectedPrimaryKs = Array.isArray(lessonData.knowledgePoints)
      ? [...primaryKs].filter((k) => !expected.expectedKs.includes(k))
      : [];
    if (unexpectedPrimaryKs.length > 0) {
      add('P1', 'mapping', `lesson.json knowledgePoints 含本课映射外知识点: ${unexpectedPrimaryKs.join(', ')}`, path.join(lessonDir, 'lesson.json'));
    }
    const fabricatedKs = [...allMentionedKs].filter((k) => !mapping.allKSet.has(k));
    if (fabricatedKs.length > 0) {
      add('P0', 'mapping', `出现非法知识点编号（不在 K001–K175 中）: ${fabricatedKs.join(', ')}`, path.join(lessonDir, 'lesson.json'));
    }

    const periods = lessonData.periods ?? lessonData.hours ?? lessonData.creditHours ?? lessonData.classHours;
    if (periods !== undefined && Number(periods) !== expected.periods) {
      add('P0', 'mapping', `学时不符：期望 ${expected.periods} 学时，实际为 ${periods}`, path.join(lessonDir, 'lesson.json'));
    }
  }

  // 3. 公共 ID 词典合规性
  if (commonDict.loaded && commonDict.roles.size > 0) {
    const checkRoleIds = (obj, srcFile) => {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) {
        obj.forEach((x) => checkRoleIds(x, srcFile));
        return;
      }
      for (const [k, v] of Object.entries(obj)) {
        if (['speaker', 'speakerId', 'sender', 'senderId', 'roleId', 'characterId', 'from'].includes(k) && typeof v === 'string') {
          if (/^[a-z][a-z0-9_-]{1,20}$/.test(v) && !['system', 'student', 'teacher', 'narrator', 'all', 'group', 'assistant', 'self'].includes(v)) {
            if (!commonDict.roles.has(v)) {
              add('P1', 'common-ids', `角色 ID "${v}"（字段 ${k}）不在 COMMON_IDS.json 规范词典中`, srcFile);
            }
          }
        } else if (typeof v === 'object') {
          checkRoleIds(v, srcFile);
        }
      }
    };
    if (parsedJsons['dialogue.json']) checkRoleIds(parsedJsons['dialogue.json'], path.join(lessonDir, 'dialogue.json'));
    if (parsedJsons['im.json']) checkRoleIds(parsedJsons['im.json'], path.join(lessonDir, 'im.json'));
  }

  // 4. 90 分钟时间线核对
  if (parsedJsons['timeline.json']) {
    const tl = extractTimelineMetrics(parsedJsons['timeline.json']);
    metrics.timelineRegularMinutes = tl.totalRegularMinutes;
    const tlPath = path.join(lessonDir, 'timeline.json');
    if (tl.totalRegularMinutes === null) {
      add('P0', 'timeline', '无法从 timeline.json 计算出常规环节总时长', tlPath);
    } else if (tl.totalRegularMinutes !== 90) {
      add('P0', 'timeline', `timeline.json 常规环节总时长不等于 90 分钟（当前=${tl.totalRegularMinutes} 分钟，${tl.detail}）`, tlPath);
    }
    if (tl.part1Minutes !== null && tl.part2Minutes !== null && (tl.part1Minutes !== 45 || tl.part2Minutes !== 45)) {
      add('P0', 'timeline', `timeline.json 两节时长必须严格为 45+45 分钟（当前=${tl.part1Minutes}+${tl.part2Minutes}）`, tlPath);
    }
    if (!tl.hasBuffer) add('P1', 'timeline', 'timeline.json 缺少缓冲时间配置', tlPath);
    if (!tl.hasCondensedPlan) add('P1', 'timeline', 'timeline.json 缺少进度落后精简方案配置', tlPath);
    if (!tl.hasOfflinePlan) add('P1', 'timeline', 'timeline.json 缺少断网备用方案配置', tlPath);
  }

  // 5. 剧情、事件、互动类别标注
  if (parsedJsons['story.json']) {
    const st = parsedJsons['story.json'];
    const stPath = path.join(lessonDir, 'story.json');
    if (!st.opening?.page1 || !st.opening?.page2) {
      add('P0', 'story-rule', 'story.json 缺少两页动态开场结构 opening.page1 / opening.page2', stPath);
    }
    if (st.heroPerspectiveRules && st.heroPerspectiveRules.mistakeAttributionFixed !== true) {
      add('P0', 'story-rule', 'story.json heroPerspectiveRules.mistakeAttributionFixed 必须恒为 true', stPath);
    }
    if (!/"isStudentProactiveCatch"\s*:\s*true/.test(JSON.stringify(st))) {
      add('P0', 'story-rule', 'story.json 缺少至少 1 个 isStudentProactiveCatch: true 的不强迫犯错承接分支', stPath);
    }
  }

  if (parsedJsons['events.json']) {
    const evRaw = JSON.stringify(parsedJsons['events.json']);
    const evPath = path.join(lessonDir, 'events.json');
    if (!/prereq|depends|前置|before/i.test(evRaw)) add('P1', 'events', 'events.json 未检测到前置事件定义字段', evPath);
    if (!/skip|jump|recap|跳课|前情/i.test(evRaw)) add('P0', 'events', 'events.json 未检测到教师跳课前情补充/兼容配置', evPath);
  }

  if (parsedJsons['interactions.json']) {
    metrics.interactionsChecked = checkInteractionCategoryCompliance(
      parsedJsons['interactions.json'],
      path.join(lessonDir, 'interactions.json'),
      add
    );
  }

  // 6. 师生隔离 & studentPackageWhitelist 真实文件存在检查（AG10 强制增强）
  if (parsedJsons['acceptance.json']) {
    const accPath = path.join(lessonDir, 'acceptance.json');
    const boundary = parsedJsons['acceptance.json']?.isolationBoundary || {};
    const teacherOnlyList = Array.isArray(boundary.teacherOnlyFiles) ? boundary.teacherOnlyFiles : [];
    const whitelist =
      boundary.studentPackageWhitelist ||
      boundary.studentAllowedFiles ||
      parsedJsons['acceptance.json']?.studentPackageWhitelist;

    const teacherOnlyResolved = new Set(
      teacherOnlyList
        .filter((p) => typeof p === 'string' && p.trim())
        .map((p) => path.resolve(lessonDir, p).toLowerCase())
    );

    if (!Array.isArray(whitelist) || whitelist.length === 0) {
      add('P0', 'isolation', 'acceptance.json 缺少有效的 isolationBoundary.studentPackageWhitelist 白名单数组', accPath);
    } else {
      for (const relItem of whitelist) {
        if (typeof relItem !== 'string' || !relItem.trim()) {
          add('P0', 'isolation', 'studentPackageWhitelist 包含非法空条目', accPath);
          continue;
        }
        metrics.whitelistChecked++;
        const absTarget = path.resolve(lessonDir, relItem);
        if (!fs.existsSync(absTarget)) {
          metrics.whitelistMissing++;
          add('P0', 'isolation', `studentPackageWhitelist 声明文件不存在（断链）: "${relItem}"`, accPath);
        }
        if (teacherOnlyResolved.has(absTarget.toLowerCase())) {
          add('P0', 'isolation', `studentPackageWhitelist 与 teacherOnlyFiles 冲突（师生混放）: "${relItem}"`, accPath);
        }
        const baseName = path.basename(relItem);
        for (const re of STUDENT_FORBIDDEN_NAME_PATTERNS) {
          if (re.test(baseName)) {
            add('P0', 'isolation', `studentPackageWhitelist 包含禁止下发学生的教师文件名: "${relItem}"`, accPath);
          }
        }
      }
    }

    // mail.json 附件不得指向 teacherOnlyFiles
    if (parsedJsons['mail.json'] && Array.isArray(parsedJsons['mail.json']?.inbox)) {
      const mailPath = path.join(lessonDir, 'mail.json');
      for (const mail of parsedJsons['mail.json'].inbox) {
        for (const att of mail?.attachments || []) {
          if (typeof att?.relativePath === 'string' && att.relativePath.trim()) {
            const resolvedAtt = path.resolve(lessonDir, att.relativePath).toLowerCase();
            if (teacherOnlyResolved.has(resolvedAtt)) {
              add('P0', 'isolation', `mail.json 邮件 ${mail.mailId || '(未知)'} 附件 "${att.relativePath}" 指向 teacherOnlyFiles`, mailPath);
            }
          }
        }
      }
    }
  }

  // 7. Codex 专项静态回归检查（E14/E17/E18/E23/E24 + SQL 安全护栏）
  const labSqlFiles = walkFiles(path.join(lessonDir, 'lab')).filter((f) => f.toLowerCase().endsWith('.sql'));
  for (const sqlFile of labSqlFiles) {
    const sqlText = fs.readFileSync(sqlFile, 'utf8');
    // 剔除 SQL 单行与块级注释后，检测真实可执行 DROP 语句
    const sqlExecutable = sqlText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\r\n]*/g, '');
    const base = path.basename(sqlFile);
    const isRefAnswer = /^(08|99)-/.test(base);
    if (!isRefAnswer && /\bDROP\s+(?:TABLE|VIEW|DATABASE)\b/i.test(sqlExecutable)) {
      const hasOwnershipGuard = /RAISERROR|THROW/i.test(sqlExecutable) && /DB_NAME\(\)/i.test(sqlExecutable);
      if (!hasOwnershipGuard) {
        add('P0', 'sql-safety', `SQL 脚本含可执行 DROP 语句但缺少实验库归属安全护栏（DB_NAME()+RAISERROR）`, sqlFile);
      }
    }
    if (lessonId === 'E17' || lessonId === 'E18') {
      if (/^01-/.test(base)) {
        const hasGuard = /DB_NAME\(\)/i.test(sqlExecutable) && /RAISERROR|THROW/i.test(sqlExecutable);
        if (!hasGuard) {
          add('P0', 'codex-regression', `${lessonId} 初始化脚本缺少个人练习库归属校验与 RAISERROR 安全停止护栏`, sqlFile);
        }
      }
    }
  }

  if (lessonId === 'E14' && parsedJsons['interactions.json']) {
    const cloneWithoutForbidden = JSON.parse(JSON.stringify(parsedJsons['interactions.json']), (k, v) =>
      /forbid|disallow|ban|prohibit/i.test(k) ? undefined : v
    );
    const rawE14 = JSON.stringify(cloneWithoutForbidden);
    if (/E13/.test(rawE14)) {
      add('P0', 'codex-regression', 'E14 interactions.json 中残留“E13”错配提示（AG10-P1-005）', path.join(lessonDir, 'interactions.json'));
    }
  }

  if (lessonId === 'E24') {
    const storyRaw = parsedJsons['story.json'] ? JSON.stringify(parsedJsons['story.json']) : '';
    const labAllText = walkFiles(path.join(lessonDir, 'lab'))
      .filter((f) => ['.sql', '.json', '.md'].includes(path.extname(f).toLowerCase()))
      .map((f) => fs.readFileSync(f, 'utf8'))
      .join('\n');
    for (const tbl of ['Product', 'Customer', 'Orders', 'OrderItem']) {
      if (!new RegExp(`\\b${tbl}\\b`, 'i').test(labAllText + storyRaw)) {
        add('P0', 'codex-regression', `E24 缺少四表 XiangNong_Lab 核心表名 ${tbl}`, lessonDir);
      }
    }
  }

  // 8. 课内所有文件扫描：反占位符、反绝对路径、反强迫犯错、隐私安全、师生隔离
  const allLessonFiles = walkFiles(lessonDir);
  const studentDir = path.join(lessonDir, 'student');
  for (const absFile of allLessonFiles) {
    const rel = relFromSwarm(absFile);
    const ext = path.extname(absFile).toLowerCase();
    const isText = TEXT_EXTS.has(ext);
    const isInStudent = absFile.startsWith(studentDir + path.sep);

    if (isInStudent) {
      const baseName = path.basename(absFile);
      for (const re of STUDENT_FORBIDDEN_NAME_PATTERNS) {
        if (re.test(baseName)) add('P0', 'isolation', `student/ 目录出现禁止文件名 "${baseName}"`, absFile);
      }
    }

    if (!isText) continue;
    const content = fs.readFileSync(absFile, 'utf8');
    if (content.trim().length === 0) {
      add('P0', 'quality', `发现空文件: ${rel}`, absFile);
      continue;
    }

    if (isInStudent) {
      for (const pat of STUDENT_FORBIDDEN_CONTENT_PATTERNS) {
        if (pat.re.test(content)) add('P0', 'isolation', `student/ 目录正文命中教师敏感词 "${pat.label}"`, absFile);
        pat.re.lastIndex = 0;
      }
    }

    const isLessonTestScript = rel.includes('/tests/') && ext === '.mjs';
    if (!isLessonTestScript) {
      for (const pat of PLACEHOLDER_PATTERNS) {
        const lines = content.split(/\r?\n/);
        for (let idx = 0; idx < lines.length; idx++) {
          const line = lines[idx];
          if (pat.re.test(line) && !/(零|无|不含|严禁|禁止|杜绝|没有)[^\n]{0,16}(TODO|TBD|占位|待补充|后续补充)/.test(line)) {
            add('P0', 'placeholder', `第 ${idx + 1} 行命中禁止占位符 "${pat.label}"`, absFile);
            break;
          }
          pat.re.lastIndex = 0;
        }
      }
      for (const pat of ABSOLUTE_PATH_PATTERNS) {
        const m = content.match(pat.re);
        if (m) add('P1', 'paths', `命中 ${pat.label}: ${m[0].trim().slice(0, 60)}`, absFile);
        pat.re.lastIndex = 0;
      }
      for (const pat of FORCE_MISTAKE_PATTERNS) {
        const lines = content.split(/\r?\n/);
        for (let idx = 0; idx < lines.length; idx++) {
          const line = lines[idx];
          if (pat.re.test(line) && !/(严禁|禁止|不得|不能|不|避免|杜绝|反)[^\n]{0,8}(强迫|强制|必须)/.test(line)) {
            add('P0', 'story-rule', `第 ${idx + 1} 行疑似存在“${pat.label}”禁用模式`, absFile);
          }
          pat.re.lastIndex = 0;
        }
      }
    }
  }

  // 9. 执行课内自检脚本 tests/verify-e##.mjs
  if (runLessonTests) {
    if (fs.existsSync(verifyScriptExpected)) {
      const proc = spawnSync(process.execPath, [verifyScriptExpected], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        timeout: 15000,
      });
      if (proc.status === 0) {
        metrics.lessonTestStatus = 'PASS';
      } else {
        metrics.lessonTestStatus = 'FAIL';
        add('P0', 'lesson-test', `课内自检脚本 verify-${lessonId.toLowerCase()}.mjs 失败 (exit=${proc.status}): ${(proc.stderr || proc.stdout || '').trim().slice(0, 220)}`, verifyScriptExpected);
      }
    } else {
      metrics.lessonTestStatus = 'MISSING';
    }
  }

  // 10. 跨课相似度指纹
  let fingerprintText = '';
  for (const name of ['story.json', 'teaching-plan.md', 'handbook.md']) {
    const f = path.join(lessonDir, name);
    if (fs.existsSync(f)) fingerprintText += '\n' + fs.readFileSync(f, 'utf8');
  }

  const counts = { P0: 0, P1: 0, P2: 0 };
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1;

  const status = counts.P0 > 0 ? 'FAIL' : counts.P1 > 0 ? 'WARN' : 'PASS';
  return {
    lessonId,
    title: expected?.title || '未知',
    exists: true,
    status,
    counts,
    findings,
    metrics,
    shingles: buildShingles(fingerprintText, 5),
  };
}

// ---------------------------------------------------------------------------
// 公共基线核对
// ---------------------------------------------------------------------------

function validateBaselines(mapping) {
  const baseline = {
    schemaLoaded: false,
    commonIdsLoaded: false,
    semesterPlanLoaded: false,
    k175MatrixLoaded: false,
    findings: [],
  };
  const add = (severity, category, message, file = null) => {
    baseline.findings.push({ severity, category, message, file: file ? relFromSwarm(file) : null });
  };

  const schemaRes = readJsonSafe(SCHEMA_PATH);
  if (!schemaRes.exists) add('P1', 'baseline', '尚未检测到 standards/course-schema.json', SCHEMA_PATH);
  else if (schemaRes.error) add('P0', 'baseline', `standards/course-schema.json 损坏: ${schemaRes.error}`, SCHEMA_PATH);
  else baseline.schemaLoaded = true;

  const commonRes = readJsonSafe(COMMON_IDS_PATH);
  if (!commonRes.exists) add('P1', 'baseline', '尚未检测到 standards/COMMON_IDS.json', COMMON_IDS_PATH);
  else if (commonRes.error) add('P0', 'baseline', `standards/COMMON_IDS.json 损坏: ${commonRes.error}`, COMMON_IDS_PATH);
  else baseline.commonIdsLoaded = true;

  const semRes = readJsonSafe(SEMESTER_PLAN_PATH);
  if (!semRes.exists) add('P1', 'baseline', '尚未检测到 curriculum/semester-plan.json', SEMESTER_PLAN_PATH);
  else if (semRes.error) add('P0', 'baseline', `curriculum/semester-plan.json 损坏: ${semRes.error}`, SEMESTER_PLAN_PATH);
  else {
    baseline.semesterPlanLoaded = true;
    const ks = extractKIds(semRes.data);
    if (ks.size > 0 && ks.size < 175) {
      add('P0', 'baseline', `curriculum/semester-plan.json 仅覆盖 ${ks.size}/175 个知识点`, SEMESTER_PLAN_PATH);
    }
  }

  const k175Res = readJsonSafe(K175_MATRIX_PATH);
  if (!k175Res.exists) add('P1', 'baseline', '尚未检测到 knowledge/k175-coverage-matrix.json', K175_MATRIX_PATH);
  else if (k175Res.error) add('P0', 'baseline', `knowledge/k175-coverage-matrix.json 损坏: ${k175Res.error}`, K175_MATRIX_PATH);
  else {
    baseline.k175MatrixLoaded = true;
    const ks = extractKIds(k175Res.data);
    const missing = [...mapping.allKSet].filter((k) => !ks.has(k));
    if (missing.length > 0) add('P0', 'baseline', `k175-coverage-matrix.json 遗漏 ${missing.length} 个 K 号: ${missing.slice(0, 10).join(', ')}`, K175_MATRIX_PATH);
    const extra = [...ks].filter((k) => !mapping.allKSet.has(k));
    if (extra.length > 0) add('P0', 'baseline', `k175-coverage-matrix.json 出现非法 K 号: ${extra.join(', ')}`, K175_MATRIX_PATH);
  }

  return { baseline, courseSchema: schemaRes.data, commonDict: extractCommonDictionaries(commonRes.data) };
}

// ---------------------------------------------------------------------------
// 严格分层报告生成（reports/VALIDATION_SUMMARY.md）
// ---------------------------------------------------------------------------

function buildMarkdownSummary(report) {
  const lines = [];
  lines.push('# AG10 蜂群自动化静态、结构与逻辑校验报告（VALIDATION_SUMMARY）');
  lines.push('');
  lines.push(`- **生成时间**：${report.generatedAt}`);
  lines.push(`- **执行命令**：\`node work/antigravity/ag10-swarm/tests/validate-all.mjs${report.runLessonTests ? '' : ' --no-lesson-tests'}\``);
  lines.push(`- **检查范围**：${report.mode === 'single' ? `单课/子集 (${report.targetLessons.join(', ')})` : '全学期 24 课 (E01–E24)'}`);
  lines.push(`- **课程映射真源**：24 课 / ${report.mappingBaseline.totalPeriods} 学时 / ${report.mappingBaseline.totalTickets} 工单 / ${report.mappingBaseline.totalKnowledgePoints} 知识点`);
  lines.push('');

  lines.push('## 一、严格分层验收口径（严禁混统）');
  lines.push('');
  const structPass = report.summary.failLessons === 0 && report.summary.missingLessons === 0 && report.baseline.findings.every((f) => f.severity !== 'P0') && report.globalSecurity.findings.length === 0;
  const logicPassCount = report.lessons.filter((r) => r.metrics?.lessonTestStatus === 'PASS').length;
  const logicFailCount = report.lessons.filter((r) => r.metrics?.lessonTestStatus === 'FAIL').length;
  const logicStatus = !report.runLessonTests
    ? '未运行（跳过）'
    : logicFailCount === 0 && logicPassCount === report.summary.totalChecked
      ? `PASS (${logicPassCount}/${report.summary.totalChecked})`
      : `FAIL/待补全 (PASS=${logicPassCount}, FAIL=${logicFailCount}, 其他=${report.summary.totalChecked - logicPassCount - logicFailCount})`;

  lines.push('| 验收层级 | 状态 | 实测范围与说明 |');
  lines.push('|---|---|---|');
  lines.push('| 1. 资源访问测试 | 见浏览器报告 | 由 `tests/e2e-browser.mjs` 实跑本地预览服务验证，详见 `reports/E2E_BROWSER_REPORT.md` |');
  lines.push(`| 2. 结构校验（本报告） | **${structPass ? 'PASS' : 'FAIL / 待补全'}** | 已落盘 ${report.summary.existingLessons}/${report.summary.totalChecked} 课，PASS=${report.summary.passLessons} WARN=${report.summary.warnLessons} FAIL=${report.summary.failLessons}，K覆盖 ${report.summary.coveredKnowledgePoints}/175，全仓安全扫描 ${report.globalSecurity.scannedFiles} 文件（命中 ${report.globalSecurity.findings.length}） |`);
  lines.push(`| 3. 逻辑计算测试（本报告） | **${logicStatus}** | 执行各课 \`tests/verify-e##.mjs\` 独立逻辑复算脚本 |`);
  lines.push('| 4. 浏览器操作测试 | 见浏览器报告 | 由 `tests/e2e-browser.mjs`（Playwright + 本机 Edge/Chrome）执行三档分辨率与 24 课全交互，详见 `reports/E2E_BROWSER_REPORT.md` |');
  lines.push('| 5. 人工视觉复核 | **未做** | 本自动化脚本不含真人视觉审片，留待人工抽检 `reports/e2e-screenshots/` |');
  lines.push('| 6. 真实 SQL Server 验证 | **未实测** | 严禁连接真实 SQL Server 及保护五库；仅作静态护栏与离线脚本检查 |');
  lines.push('| 7. 真实机房验证 | **未实测** | 尚未在真实高校机房与多学生并发环境下实测 |');
  lines.push('');

  lines.push('## 二、结构与安全总体统计');
  lines.push('');
  lines.push('| 指标 | 数值 |');
  lines.push('|---|---|');
  lines.push(`| 检查课次总数 | ${report.summary.totalChecked} |`);
  lines.push(`| 已落盘课次 | ${report.summary.existingLessons} |`);
  lines.push(`| 尚未落盘课次 (MISSING) | ${report.summary.missingLessons} |`);
  lines.push(`| 通过 (PASS) | ${report.summary.passLessons} |`);
  lines.push(`| 告警 (WARN, 仅 P1) | ${report.summary.warnLessons} |`);
  lines.push(`| 阻断失败 (FAIL, 含 P0) | ${report.summary.failLessons} |`);
  lines.push(`| 全库已覆盖知识点数 | ${report.summary.coveredKnowledgePoints} / 175 |`);
  lines.push(`| 全仓安全/API Key 扫描文件数 | ${report.globalSecurity.scannedFiles}（命中 ${report.globalSecurity.findings.length}） |`);
  lines.push(`| 跨课高相似度告警对数 (≥55%) | ${report.similarityWarnings.length} |`);
  lines.push('');

  if (report.globalSecurity.findings.length > 0) {
    lines.push('## 三、全仓安全与 API Key 零泄露告警（P0 阻断）');
    lines.push('');
    for (const f of report.globalSecurity.findings) {
      lines.push(`- **[${f.severity}]** ${f.message} — \`${f.file}\``);
    }
    lines.push('');
  }

  if (report.baseline.findings.length > 0) {
    lines.push('## 四、公共基线检查结果');
    lines.push('');
    for (const f of report.baseline.findings) {
      lines.push(`- **[${f.severity}]** (${f.category}) ${f.message}${f.file ? ` — \`${f.file}\`` : ''}`);
    }
    lines.push('');
  }

  lines.push('## 五、24 课逐课结构与自检总览');
  lines.push('');
  lines.push('| 课次 | 标题 | 结构状态 | P0 | P1 | 常规时长 | K号覆盖 | 学生白名单(缺失/总数) | verify-e## |');
  lines.push('|---|---|---|---|---|---|---|---|---|');
  for (const r of report.lessons) {
    const dur = r.metrics?.timelineRegularMinutes ?? '-';
    const kInfo = r.exists ? `${r.metrics.foundKs?.length ?? 0}/${r.metrics.expectedKs?.length ?? 0}` : '-';
    const wlInfo = r.exists ? `${r.metrics.whitelistMissing ?? 0}/${r.metrics.whitelistChecked ?? 0}` : '-';
    const vt = r.metrics?.lessonTestStatus || '-';
    lines.push(`| ${r.lessonId} | ${r.title} | **${r.status}** | ${r.counts.P0} | ${r.counts.P1} | ${dur} | ${kInfo} | ${wlInfo} | ${vt} |`);
  }
  lines.push('');

  const lessonsWithIssues = report.lessons.filter((r) => r.exists && r.findings.length > 0);
  if (lessonsWithIssues.length > 0) {
    lines.push('## 六、已落盘课程缺陷明细（供返工修复）');
    lines.push('');
    for (const r of lessonsWithIssues) {
      lines.push(`### ${r.lessonId} · ${r.title}（${r.status}：P0=${r.counts.P0}, P1=${r.counts.P1}）`);
      lines.push('');
      for (const f of r.findings) {
        lines.push(`- **[${f.severity}]** \`${f.category}\` ${f.message}${f.file ? `（\`${f.file}\`）` : ''}`);
      }
      lines.push('');
    }
  }

  if (report.similarityWarnings.length > 0) {
    lines.push('## 七、跨课模板重复度告警（5-gram ≥ 55%）');
    lines.push('');
    for (const w of report.similarityWarnings) {
      lines.push(`- **[P1]** ${w.lessonA} ↔ ${w.lessonB}：5-gram 相似度 **${(w.similarity * 100).toFixed(1)}%**`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// 主入口
// ---------------------------------------------------------------------------

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const mapping = loadCourseMapping();
  const { baseline, courseSchema, commonDict } = validateBaselines(mapping);
  const globalSecurity = scanGlobalSecurity();

  const allLessonIds = [...mapping.sessionsById.keys()];
  const targetLessons = opts.lessons ? opts.lessons : allLessonIds;
  for (const id of targetLessons) {
    if (!mapping.sessionsById.has(id)) {
      console.error(`[ERROR] 未知课次编号: ${id}（有效范围 E01–E24）`);
      process.exit(2);
    }
  }

  const lessonResults = [];
  const coveredKsAcrossChecked = new Set();

  for (const id of targetLessons) {
    const res = validateLesson(id, mapping, courseSchema, commonDict, opts.runLessonTests);
    if (res.exists && res.metrics.foundKs) {
      for (const k of res.metrics.foundKs) {
        if (mapping.allKSet.has(k)) coveredKsAcrossChecked.add(k);
      }
    }
    lessonResults.push(res);
  }

  const similarityWarnings = [];
  const existing = lessonResults.filter((r) => r.exists && r.shingles.size > 50);
  for (let i = 0; i < existing.length; i++) {
    for (let j = i + 1; j < existing.length; j++) {
      const sim = jaccardSimilarity(existing[i].shingles, existing[j].shingles);
      if (sim >= 0.55) {
        similarityWarnings.push({
          lessonA: existing[i].lessonId,
          lessonB: existing[j].lessonId,
          similarity: Number(sim.toFixed(4)),
        });
      }
    }
  }

  const cleanLessons = lessonResults.map(({ shingles, ...rest }) => rest);
  const summary = {
    totalChecked: cleanLessons.length,
    existingLessons: cleanLessons.filter((r) => r.exists).length,
    missingLessons: cleanLessons.filter((r) => !r.exists).length,
    passLessons: cleanLessons.filter((r) => r.status === 'PASS').length,
    warnLessons: cleanLessons.filter((r) => r.status === 'WARN').length,
    failLessons: cleanLessons.filter((r) => r.status === 'FAIL').length,
    coveredKnowledgePoints: coveredKsAcrossChecked.size,
  };

  const report = {
    generatedAt: new Date().toISOString(),
    mode: opts.lessons ? 'single' : 'full',
    runLessonTests: opts.runLessonTests,
    targetLessons,
    mappingBaseline: {
      totalSessions: mapping.totalSessions,
      totalPeriods: mapping.totalPeriods,
      totalTickets: mapping.allTickets.size,
      totalKnowledgePoints: mapping.allKSet.size,
    },
    baseline,
    globalSecurity,
    summary,
    similarityWarnings,
    lessons: cleanLessons,
  };

  if (opts.writeReport) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
    fs.writeFileSync(path.join(REPORTS_DIR, 'VALIDATION_SUMMARY.md'), buildMarkdownSummary(report), 'utf8');
  }

  console.log(
    `[AG10 validate-all] 模式=${report.mode} | 已落盘=${summary.existingLessons}/${summary.totalChecked} | PASS=${summary.passLessons} WARN=${summary.warnLessons} FAIL=${summary.failLessons} | K覆盖=${summary.coveredKnowledgePoints}/175 | 全仓安全命中=${globalSecurity.findings.length}`
  );
  for (const r of cleanLessons) {
    if (r.exists || opts.lessons) {
      console.log(
        `  - ${r.lessonId} (${r.title}): ${r.status} [P0=${r.counts.P0}, P1=${r.counts.P1}, 时长=${r.metrics?.timelineRegularMinutes ?? '-'}分, 白名单缺=${r.metrics?.whitelistMissing ?? '-'}, verify=${r.metrics?.lessonTestStatus}]`
      );
    }
  }

  const hasBlockingError =
    cleanLessons.some((r) => r.status === 'FAIL' || !r.exists) ||
    baseline.findings.some((f) => f.severity === 'P0') ||
    globalSecurity.findings.length > 0;
  process.exit(hasBlockingError ? 1 : 0);
}

main();
