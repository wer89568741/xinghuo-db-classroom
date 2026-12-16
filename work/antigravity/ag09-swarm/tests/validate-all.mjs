#!/usr/bin/env node
/**
 * AG09 蜂群全学期课程包自动化验收引擎（零外部依赖，Node.js >= 20）
 *
 * 用法：
 *   node work/antigravity/ag09-swarm/tests/validate-all.mjs
 *   node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E02
 *   node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E02,E09 --run-lesson-tests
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
  { label: '疑似真实手机号', re: /(?<!\d)1[3-9]\d{9}(?!\d)/g },
  { label: '疑似真实身份证号', re: /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g },
  { label: '真实数据库连接密码', re: /(?:Password|Pwd)\s*=\s*[^;'"\s]{4,}/gi },
];

const ABSOLUTE_PATH_PATTERNS = [
  { label: 'Windows 盘符绝对路径', re: /(?:^|[\s"'`(])([A-Za-z]:\\[^\s"'`)]+)/g },
  { label: 'file:// 绝对链接', re: /file:\/\/\/[A-Za-z]:/gi },
];

const FILE_EXT_RE = /\.(json|md|sql|csv|png|jpe?g|webp|svg|wav|mp3|mjs|js|html|css|txt|py)$/i;

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = {
    lessons: null, // null 表示全量 E01..E24
    writeReport: null, // null 表示：全量模式默认写报告，单课模式默认不覆写全局报告（防并发冲突）
    runLessonTests: false,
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
// 轻量级 JSON Schema 校验器（零外部依赖）
// ---------------------------------------------------------------------------

function resolveRef(rootSchema, ref) {
  if (!ref || !ref.startsWith('#/')) return null;
  const parts = ref.slice(2).split('/');
  let cur = rootSchema;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = cur[p];
    } else {
      return null;
    }
  }
  return cur;
}

function validateAgainstSchema(value, schema, rootSchema, pointer = '$', errors = []) {
  if (!schema || typeof schema !== 'object') return errors;
  if (schema.$ref) {
    const resolved = resolveRef(rootSchema, schema.$ref);
    if (resolved) {
      return validateAgainstSchema(value, resolved, rootSchema, pointer, errors);
    }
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
    for (const sub of schema.allOf) {
      validateAgainstSchema(value, sub, rootSchema, pointer, errors);
    }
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
    const typeOk = types.some((t) => {
      if (t === actual) return true;
      if (t === 'number' && actual === 'integer') return true;
      return false;
    });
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
      const re = new RegExp(schema.pattern);
      if (!re.test(value)) {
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
      value.forEach((item, idx) => {
        validateAgainstSchema(item, schema.items, rootSchema, `${pointer}[${idx}]`, errors);
      });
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
// 公共词典解析（自适应 COMMON_IDS.json 各种组织形式）
// ---------------------------------------------------------------------------

function extractCommonDictionaries(commonIds) {
  const dict = {
    loaded: false,
    roles: new Set(),
    verificationLabels: new Set(),
    evidenceTypes: new Set(),
    businessObjects: new Set(),
  };
  if (!commonIds || typeof commonIds !== 'object') return dict;
  dict.loaded = true;

  const collectIds = (node, targetSet) => {
    if (!node) return;
    if (typeof node === 'string') {
      targetSet.add(node);
    } else if (Array.isArray(node)) {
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
        if (k === 'description' || k === 'note' || k === 'notes' || k === 'version') continue;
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
      commonIds.verification_modes ||
      commonIds.labVerificationLevels,
    dict.verificationLabels
  );
  collectIds(commonIds.evidenceTypes || commonIds.evidence_types || commonIds.evidences, dict.evidenceTypes);
  collectIds(commonIds.businessObjects || commonIds.business_objects || commonIds.entities, dict.businessObjects);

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
    if (/(fallback|offline|condensed|backup)/.test(kind)) return true;
    return false;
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

  // 方式 1：两节结构 sections / sessions / parts / periods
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

  // 方式 2：平铺数组 segments / steps / blocks / phases / timeline
  for (const key of ['segments', 'steps', 'blocks', 'phases', 'activities', 'timeline', 'regularSegments']) {
    const s = sumArray(timelineData[key]);
    if (s !== null) {
      result.totalRegularMinutes = s;
      result.detail = `按 ${key} 求和=${s}分钟`;
      return result;
    }
  }

  // 方式 3：顶层字段
  const topDur = getDur(timelineData) ?? timelineData.totalMinutes ?? timelineData.total_minutes ?? null;
  if (typeof topDur === 'number') {
    result.totalRegularMinutes = topDur;
    result.detail = `仅检测到顶层总时长=${topDur}分钟（建议补充逐环节分钟数）`;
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
  // 去掉代码块避免误报示例代码
  const stripped = content.replace(/```[\s\S]*?```/g, '');
  const linkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;
  let m;
  while ((m = linkRe.exec(stripped)) !== null) {
    const rawTarget = m[1].trim().replace(/^<|>$/g, '').split(/\s+/)[0];
    const check = resolveRelativeCandidate(rawTarget, absFile);
    if (check.skip) continue;
    if (check.isAbsolute) {
      issues.push({ severity: 'P1', msg: `Markdown 链接含绝对路径: ${rawTarget}` });
    } else if (!check.exists) {
      issues.push({ severity: 'P1', msg: `Markdown 相对链接目标不存在: ${rawTarget}` });
    }
  }
  return issues;
}

function scanRelativePathsInJson(data, absFile, issues = []) {
  if (data == null) return issues;
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (trimmed.length < 260 && !trimmed.includes('\n') && FILE_EXT_RE.test(trimmed)) {
      // 跳过纯文件名无路径分隔符且位于描述文本中的句子
      if (!/\s/.test(trimmed) || trimmed.includes('/')) {
        const check = resolveRelativeCandidate(trimmed, absFile);
        if (!check.skip) {
          if (check.isAbsolute) {
            issues.push({ severity: 'P1', msg: `JSON 含绝对路径: ${trimmed}` });
          } else if (!check.exists && (trimmed.includes('/') || trimmed.startsWith('.'))) {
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
      if (k === 'example' || k === 'template' || k === 'outputPath' || k === 'expectedOutput') continue;
      scanRelativePathsInJson(v, absFile, issues);
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// 文本相似度检测（5-gram Shingle Jaccard，发现机械套模板）
// ---------------------------------------------------------------------------

function buildShingles(text, k = 5) {
  const clean = text.replace(/[\s\p{P}\p{S}]/gu, '');
  const set = new Set();
  for (let i = 0; i <= clean.length - k; i++) {
    set.add(clean.slice(i, i + k));
  }
  return set;
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  const [small, large] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const s of small) {
    if (large.has(s)) inter++;
  }
  return inter / (setA.size + setB.size - inter);
}

// ---------------------------------------------------------------------------
// 加载课程映射唯一真源
// ---------------------------------------------------------------------------

function loadCourseMapping() {
  const res = readJsonSafe(MAPPING_PATH);
  if (res.error) {
    throw new Error(`无法读取唯一真源 课程与工单映射.json: ${res.error}`);
  }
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

  return {
    sessionsById,
    allKSet,
    allTickets,
    totalSessions: m.sessions.length,
    totalPeriods,
  };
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
      metrics: {},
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
      // Schema 校验
      if (courseSchema) {
        const subSchema = getSubSchemaForFile(courseSchema, jsonName);
        if (subSchema) {
          const schemaErrs = validateAgainstSchema(res.data, subSchema, courseSchema);
          for (const se of schemaErrs) {
            add('P1', 'schema', `${jsonName} Schema 不合规: ${se}`, f);
          }
        }
      }
      // JSON 相对路径校验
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
    } else {
      const filesInDir = walkFiles(d);
      if (filesInDir.length === 0) {
        add('P0', 'completeness', `目录 ${dirName}/ 为空，无任何实际文件`, d);
      }
    }
  }

  // 必选子文件（对齐 standards/course-schema.json x-package-structure）
  const assetManifest = path.join(lessonDir, 'assets', 'asset-manifest.json');
  if (!fs.existsSync(assetManifest)) {
    add('P0', 'completeness', '缺少必选子文件 assets/asset-manifest.json', assetManifest);
  } else {
    const amRes = readJsonSafe(assetManifest);
    if (amRes.error) add('P0', 'json-syntax', `assets/asset-manifest.json: ${amRes.error}`, assetManifest);
  }
  const verifyScriptExpected = path.join(lessonDir, 'tests', `verify-${lessonId.toLowerCase()}.mjs`);
  if (!fs.existsSync(verifyScriptExpected)) {
    add('P1', 'completeness', `缺少推荐自检脚本 tests/verify-${lessonId.toLowerCase()}.mjs`, verifyScriptExpected);
  }

  // 2. 课程映射精确一致性（工单、K号、学时）
  const metrics = {
    expectedTickets: expected?.tickets || [],
    foundTickets: [],
    expectedKs: expected?.expectedKs || [],
    foundKs: [],
    timelineRegularMinutes: null,
    lessonTestStatus: 'SKIPPED',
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
      add('P1', 'mapping', `lesson.json knowledgePoints 含本课映射外知识点（若为回顾请移入 reviewKnowledgePoints）: ${unexpectedPrimaryKs.join(', ')}`, path.join(lessonDir, 'lesson.json'));
    }
    const fabricatedKs = [...allMentionedKs].filter((k) => !mapping.allKSet.has(k));
    if (fabricatedKs.length > 0) {
      add('P0', 'mapping', `出现编造/非法知识点编号（不在 K001–K175 中）: ${fabricatedKs.join(', ')}`, path.join(lessonDir, 'lesson.json'));
    }

    const periods = lessonData.periods ?? lessonData.hours ?? lessonData.creditHours ?? lessonData.classHours;
    if (periods !== undefined && Number(periods) !== expected.periods) {
      add('P0', 'mapping', `学时不符：期望 ${expected.periods} 学时，实际为 ${periods}`, path.join(lessonDir, 'lesson.json'));
    }
  }

  // 3. 公共 ID 词典合规性检查（角色 ID）
  if (commonDict.loaded && commonDict.roles.size > 0) {
    const checkRoleIds = (obj, srcFile) => {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) {
        obj.forEach((x) => checkRoleIds(x, srcFile));
        return;
      }
      for (const [k, v] of Object.entries(obj)) {
        if (['speaker', 'speakerId', 'sender', 'senderId', 'roleId', 'characterId', 'from'].includes(k) && typeof v === 'string') {
          // 跳过邮箱地址或明显是中文姓名/系统的情况，仅对小写英文 ID 做严格词典核对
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

  // 4. 90 分钟时间总量核对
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
    if (typeof parsedJsons['timeline.json'].bufferMinutes === 'number' && parsedJsons['timeline.json'].bufferMinutes < 5) {
      add('P1', 'timeline', `timeline.json bufferMinutes=${parsedJsons['timeline.json'].bufferMinutes} 小于 5 分钟`, tlPath);
    }
    if (!tl.hasBuffer) {
      add('P1', 'timeline', 'timeline.json 缺少缓冲时间（buffer/缓冲）配置', tlPath);
    }
    if (!tl.hasCondensedPlan) {
      add('P1', 'timeline', 'timeline.json 缺少进度落后精简方案（condensed/behindSchedulePlan/精简）配置', tlPath);
    }
    if (!tl.hasOfflinePlan) {
      add('P1', 'timeline', 'timeline.json 缺少断网备用方案（offlineFallback/断网）配置', tlPath);
    }
  }

  // 5. 事件、跳课入口、剧情不强迫犯错分支与 IM 控场边界检查
  if (parsedJsons['story.json']) {
    const st = parsedJsons['story.json'];
    const stPath = path.join(lessonDir, 'story.json');
    if (!st.opening?.page1 || !st.opening?.page2) {
      add('P0', 'story-rule', 'story.json 缺少两页动态开场结构 opening.page1 / opening.page2', stPath);
    }
    if (st.heroPerspectiveRules && st.heroPerspectiveRules.mistakeAttributionFixed !== true) {
      add('P0', 'story-rule', 'story.json heroPerspectiveRules.mistakeAttributionFixed 必须恒为 true', stPath);
    }
    const stRaw = JSON.stringify(st);
    if (!/"isStudentProactiveCatch"\s*:\s*true/.test(stRaw)) {
      add('P0', 'story-rule', 'story.json 缺少至少 1 个 isStudentProactiveCatch: true 的不强迫犯错承接分支', stPath);
    }
  }

  if (parsedJsons['events.json']) {
    const evRaw = JSON.stringify(parsedJsons['events.json']);
    const evPath = path.join(lessonDir, 'events.json');
    if (!/prereq|depends|前置|before/i.test(evRaw)) {
      add('P1', 'events', 'events.json 未检测到前置事件定义字段', evPath);
    }
    if (!/skip|jump|recap|跳课|前情/i.test(evRaw)) {
      add('P0', 'events', 'events.json 未检测到教师跳课前情补充/兼容配置', evPath);
    }
  }

  // 5b. 跨文件师生隔离核验：mail.json 收件箱附件严禁指向 acceptance.json 声明的 teacherOnlyFiles
  if (parsedJsons['acceptance.json'] && parsedJsons['mail.json']) {
    const teacherOnlyList = parsedJsons['acceptance.json']?.isolationBoundary?.teacherOnlyFiles;
    const inbox = parsedJsons['mail.json']?.inbox;
    if (Array.isArray(teacherOnlyList) && Array.isArray(inbox)) {
      const teacherOnlyResolved = new Set(
        teacherOnlyList
          .filter((p) => typeof p === 'string' && p.trim())
          .map((p) => path.resolve(lessonDir, p).toLowerCase())
      );
      const mailPath = path.join(lessonDir, 'mail.json');
      for (const mail of inbox) {
        for (const att of mail?.attachments || []) {
          if (typeof att?.relativePath === 'string' && att.relativePath.trim()) {
            const resolvedAtt = path.resolve(lessonDir, att.relativePath).toLowerCase();
            if (teacherOnlyResolved.has(resolvedAtt)) {
              add(
                'P0',
                'isolation',
                `mail.json 邮件 ${mail.mailId || '(未知)'} 附件 "${att.relativePath}" 指向了 acceptance.json 声明的 teacherOnlyFiles，存在学生视图答案泄露风险`,
                mailPath
              );
            }
          }
        }
      }
    }
  }

  // 6. 课内所有文件扫描：反占位符、反绝对路径、反强迫犯错、隐私安全、师生隔离
  const allLessonFiles = walkFiles(lessonDir);
  const studentDir = path.join(lessonDir, 'student');
  for (const absFile of allLessonFiles) {
    const rel = relFromSwarm(absFile);
    const ext = path.extname(absFile).toLowerCase();
    const isText = ['.json', '.md', '.sql', '.csv', '.txt', '.mjs', '.js', '.html', '.css', '.py'].includes(ext);
    const isInStudent = absFile.startsWith(studentDir + path.sep);

    // 师生隔离：文件名检查
    if (isInStudent) {
      const baseName = path.basename(absFile);
      for (const re of STUDENT_FORBIDDEN_NAME_PATTERNS) {
        if (re.test(baseName)) {
          add('P0', 'isolation', `student/ 目录出现禁止文件名 "${baseName}"`, absFile);
        }
      }
    }

    if (!isText) continue;
    const content = fs.readFileSync(absFile, 'utf8');
    if (content.trim().length === 0) {
      add('P0', 'quality', `发现空文件: ${rel}`, absFile);
      continue;
    }

    // 师生隔离：正文检查
    if (isInStudent) {
      for (const pat of STUDENT_FORBIDDEN_CONTENT_PATTERNS) {
        if (pat.re.test(content)) {
          add('P0', 'isolation', `student/ 目录正文命中教师敏感词 "${pat.label}"`, absFile);
        }
        pat.re.lastIndex = 0;
      }
    }

    // 跳过本课自己的 verify-*.mjs 中的规则定义文本，避免误报
    const isLessonTestScript = rel.includes('/tests/') && ext === '.mjs';

    if (!isLessonTestScript) {
      // 反占位符
      for (const pat of PLACEHOLDER_PATTERNS) {
        if (pat.re.test(content)) {
          add('P0', 'placeholder', `命中禁止占位符 "${pat.label}"`, absFile);
        }
        pat.re.lastIndex = 0;
      }

      // 反绝对路径
      for (const pat of ABSOLUTE_PATH_PATTERNS) {
        const m = content.match(pat.re);
        if (m) {
          add('P1', 'paths', `命中 ${pat.label}: ${m[0].trim().slice(0, 60)}`, absFile);
        }
        pat.re.lastIndex = 0;
      }

      // 反强迫犯错
      for (const pat of FORCE_MISTAKE_PATTERNS) {
        // 排除“严禁强迫学生犯错 / 不强迫学生犯错”这类正向约束声明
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

    // 隐私与凭证安全（全部文本均扫）
    for (const pat of SECURITY_PATTERNS) {
      const matches = content.match(pat.re);
      if (matches) {
        // 过滤明显全零脱敏假手机号如 13800000000
        const realHits = matches.filter((x) => !/^1[3-9]\d0{8}$/.test(x) && !/^13800138000$/.test(x));
        if (realHits.length > 0) {
          add('P0', 'security', `命中隐私/安全红线 "${pat.label}"（示例: ${realHits[0].slice(0, 8)}***）`, absFile);
        }
      }
      pat.re.lastIndex = 0;
    }
  }

  // 7. 可选运行课内自带自检脚本 tests/verify-e##.mjs
  const verifyScript = path.join(lessonDir, 'tests', `verify-${lessonId.toLowerCase()}.mjs`);
  if (runLessonTests && fs.existsSync(verifyScript)) {
    const proc = spawnSync(process.execPath, [verifyScript], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      timeout: 15000,
    });
    if (proc.status === 0) {
      metrics.lessonTestStatus = 'PASS';
    } else {
      metrics.lessonTestStatus = 'FAIL';
      add('P1', 'lesson-test', `课内自检脚本运行失败 (exit=${proc.status}): ${(proc.stderr || proc.stdout || '').trim().slice(0, 200)}`, verifyScript);
    }
  }

  // 8. 提取用于跨课相似度检测的文本指纹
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
// 公共基线核对（standards / curriculum / knowledge）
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
  if (!schemaRes.exists) {
    add('P1', 'baseline', '尚未检测到 standards/course-schema.json（等待 @a-arch 发布）', SCHEMA_PATH);
  } else if (schemaRes.error) {
    add('P0', 'baseline', `standards/course-schema.json 损坏: ${schemaRes.error}`, SCHEMA_PATH);
  } else {
    baseline.schemaLoaded = true;
  }

  const commonRes = readJsonSafe(COMMON_IDS_PATH);
  if (!commonRes.exists) {
    add('P1', 'baseline', '尚未检测到 standards/COMMON_IDS.json（等待 @a-arch 发布）', COMMON_IDS_PATH);
  } else if (commonRes.error) {
    add('P0', 'baseline', `standards/COMMON_IDS.json 损坏: ${commonRes.error}`, COMMON_IDS_PATH);
  } else {
    baseline.commonIdsLoaded = true;
  }

  const semRes = readJsonSafe(SEMESTER_PLAN_PATH);
  if (!semRes.exists) {
    add('P1', 'baseline', '尚未检测到 curriculum/semester-plan.json（等待 @a-curriculum 发布）', SEMESTER_PLAN_PATH);
  } else if (semRes.error) {
    add('P0', 'baseline', `curriculum/semester-plan.json 损坏: ${semRes.error}`, SEMESTER_PLAN_PATH);
  } else {
    baseline.semesterPlanLoaded = true;
    const ks = extractKIds(semRes.data);
    if (ks.size > 0 && ks.size < 175) {
      add('P0', 'baseline', `curriculum/semester-plan.json 仅覆盖 ${ks.size}/175 个知识点`, SEMESTER_PLAN_PATH);
    }
  }

  const k175Res = readJsonSafe(K175_MATRIX_PATH);
  if (!k175Res.exists) {
    add('P1', 'baseline', '尚未检测到 knowledge/k175-coverage-matrix.json（等待 @a-curriculum 发布）', K175_MATRIX_PATH);
  } else if (k175Res.error) {
    add('P0', 'baseline', `knowledge/k175-coverage-matrix.json 损坏: ${k175Res.error}`, K175_MATRIX_PATH);
  } else {
    baseline.k175MatrixLoaded = true;
    const ks = extractKIds(k175Res.data);
    const missing = [...mapping.allKSet].filter((k) => !ks.has(k));
    if (missing.length > 0) {
      add('P0', 'baseline', `knowledge/k175-coverage-matrix.json 遗漏 ${missing.length} 个 K 号: ${missing.slice(0, 10).join(', ')}`, K175_MATRIX_PATH);
    }
    const extra = [...ks].filter((k) => !mapping.allKSet.has(k));
    if (extra.length > 0) {
      add('P0', 'baseline', `knowledge/k175-coverage-matrix.json 出现非法 K 号: ${extra.join(', ')}`, K175_MATRIX_PATH);
    }
  }

  return {
    baseline,
    courseSchema: schemaRes.data,
    commonDict: extractCommonDictionaries(commonRes.data),
  };
}

// ---------------------------------------------------------------------------
// 报告生成
// ---------------------------------------------------------------------------

function buildMarkdownSummary(report) {
  const lines = [];
  lines.push('# AG09 蜂群自动化质量验收报告（VALIDATION_SUMMARY）');
  lines.push('');
  lines.push(`- **生成时间**：${report.generatedAt}`);
  lines.push(`- **检查范围**：${report.mode === 'single' ? `单课/子集 (${report.targetLessons.join(', ')})` : '全学期 24 课 (E01–E24)'}`);
  lines.push(`- **课程映射真源**：24 课 / ${report.mappingBaseline.totalPeriods} 学时 / ${report.mappingBaseline.totalTickets} 工单 / ${report.mappingBaseline.totalKnowledgePoints} 知识点`);
  lines.push(`- **公共标准加载**：Schema(${report.baseline.schemaLoaded ? '已加载' : '未就绪'}) · COMMON_IDS(${report.baseline.commonIdsLoaded ? '已加载' : '未就绪'}) · semester-plan(${report.baseline.semesterPlanLoaded ? '已加载' : '未就绪'}) · k175-matrix(${report.baseline.k175MatrixLoaded ? '已加载' : '未就绪'})`);
  lines.push('');
  lines.push('## 一、总体统计');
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
  lines.push(`| 跨课高相似度告警对数 | ${report.similarityWarnings.length} |`);
  lines.push('');

  if (report.baseline.findings.length > 0) {
    lines.push('## 二、公共基线检查结果');
    lines.push('');
    for (const f of report.baseline.findings) {
      lines.push(`- **[${f.severity}]** (${f.category}) ${f.message}${f.file ? ` — \`${f.file}\`` : ''}`);
    }
    lines.push('');
  }

  lines.push('## 三、逐课状态总览');
  lines.push('');
  lines.push('| 课次 | 标题 | 状态 | P0 | P1 | 常规时长(分) | K号覆盖 | 工单 |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const r of report.lessons) {
    const dur = r.metrics?.timelineRegularMinutes ?? '-';
    const kInfo = r.exists ? `${r.metrics.foundKs?.length ?? 0}/${r.metrics.expectedKs?.length ?? 0}` : '-';
    const tInfo = r.exists ? (r.metrics.foundTickets?.join(',') || '-') : '-';
    lines.push(`| ${r.lessonId} | ${r.title} | **${r.status}** | ${r.counts.P0} | ${r.counts.P1} | ${dur} | ${kInfo} | ${tInfo} |`);
  }
  lines.push('');

  const lessonsWithIssues = report.lessons.filter((r) => r.exists && r.findings.length > 0);
  if (lessonsWithIssues.length > 0) {
    lines.push('## 四、已落盘课程缺陷明细（供退回修复）');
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
    lines.push('## 五、跨课相似度告警（反机械套模板）');
    lines.push('');
    for (const w of report.similarityWarnings) {
      lines.push(`- **[P1]** ${w.lessonA} ↔ ${w.lessonB}：5-gram 相似度 **${(w.similarity * 100).toFixed(1)}%**（超过阈值 55%，请复核是否存在大段复制模板）`);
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

  // 跨课相似度检测（仅在 >= 2 门已落盘课程时计算）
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
    targetLessons,
    mappingBaseline: {
      totalSessions: mapping.totalSessions,
      totalPeriods: mapping.totalPeriods,
      totalTickets: mapping.allTickets.size,
      totalKnowledgePoints: mapping.allKSet.size,
    },
    baseline,
    summary,
    similarityWarnings,
    lessons: cleanLessons,
  };

  if (opts.writeReport) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
    const jsonReportPath = path.join(REPORTS_DIR, 'validation-report.json');
    const mdReportPath = path.join(REPORTS_DIR, 'VALIDATION_SUMMARY.md');
    fs.writeFileSync(jsonReportPath, JSON.stringify(report, null, 2), 'utf8');
    fs.writeFileSync(mdReportPath, buildMarkdownSummary(report), 'utf8');
  }

  // 控制台精炼输出
  console.log(`[validate-all] 模式=${report.mode} | 已落盘=${summary.existingLessons}/${summary.totalChecked} | PASS=${summary.passLessons} WARN=${summary.warnLessons} FAIL=${summary.failLessons} | K覆盖=${summary.coveredKnowledgePoints}/175`);
  for (const r of cleanLessons) {
    if (r.exists || opts.lessons) {
      console.log(`  - ${r.lessonId} (${r.title}): ${r.status} [P0=${r.counts.P0}, P1=${r.counts.P1}, 时长=${r.metrics?.timelineRegularMinutes ?? '-'}分]`);
      if (opts.lessons && r.findings.length > 0) {
        for (const f of r.findings) {
          console.log(`      [${f.severity}] (${f.category}) ${f.message}${f.file ? ` -> ${f.file}` : ''}`);
        }
      }
    }
  }
  if (similarityWarnings.length > 0) {
    console.log(`  [相似度告警] ${similarityWarnings.length} 对课程相似度 >= 55%`);
  }

  // 若检查的已落盘课程存在 P0 或单课模式下课程缺失，返回非 0 退出码
  const hasBlockingError =
    cleanLessons.some((r) => r.status === 'FAIL') ||
    (opts.lessons && cleanLessons.some((r) => !r.exists)) ||
    baseline.findings.some((f) => f.severity === 'P0');
  process.exit(hasBlockingError ? 1 : 0);
}

main();
