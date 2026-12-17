#!/usr/bin/env node
// 课程大厅和本机课堂共用回环端口。E24 请求沿用课件服务的原始验证和生命周期。
import { belongsToExperiment } from '../core/experiment-scope.js';
import {createAppServer} from '../../e24/server.mjs';
import {spawn} from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbEnvAdapter } from '../adapters/db-env-adapter.js';
import { pythonSampleAdapter, PYTHON_SAMPLE_COURSE } from '../adapters/python-sample-adapter.js';
import { evaluateDefaultCleanupPlan, REAL_DELETE_ENABLED } from '../adapters/env-adapter-interface.js';
import { createSaveStore } from './save-store.mjs';
import { DEFAULT_ENV_PREFERENCES, EXP_STATUS, createSchoolReservationFields } from '../core/env-center.js';
import { DUMMY_EXT_COURSE, dummyExtEnvAdapter } from '../plugins/dummy-ext-test/index.js';
import { getSchoolReservationCapabilities } from '../core/school-reservation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AG11_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(AG11_ROOT, '..', '..');
const WEB_ROOT = path.join(AG11_ROOT, 'web');
const CORE_ROOT = path.join(AG11_ROOT, 'core');
const ADAPTERS_ROOT = path.join(AG11_ROOT, 'adapters');
const DESIGN_ROOT = path.join(AG11_ROOT, 'design');
const SHARED_ROOT = path.join(AG11_ROOT, 'shared');
const CLASSROOM_ROOT = path.join(AG11_ROOT, 'classroom');
const PLUGINS_ROOT = path.join(AG11_ROOT, 'plugins');
const COURSES_ROOT = path.join(AG11_ROOT, 'courses');
const PACKAGES_ROOT = path.join(AG11_ROOT, 'packages');
const PLATFORM_ASSETS_ROOT = path.join(AG11_ROOT, 'assets');
const AG10_ROOT = path.join(REPO_ROOT, 'work', 'antigravity', 'ag10-swarm');
const PUBLIC_E24_ROOT = path.join(REPO_ROOT, 'public', 'e24');

function firstExistingPath(candidates = []) {
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return candidates[0] || '';
}

function resolveHandoutPath(relPath) {
  if (relPath === 'student-pkg/E24-student-package.zip') {
    return firstExistingPath([
      path.join(PACKAGES_ROOT, 'E24', 'E24-student-package.zip'),
      path.join(REPO_ROOT, '交付', '第24课-备份恢复与安全管理-AG13版-学生SQL实验包-20261216.zip'),
    ]);
  }
  if (relPath === 'student-pkg/E24-manual.pdf') {
    return firstExistingPath([
      path.join(PACKAGES_ROOT, 'E24', 'student', '第24课_SQLServer备份与还原_学生操作手册.pdf'),
      path.join(REPO_ROOT, 'work', 'antigravity', 'ag06', '学生操作手册', '第24课_SQLServer备份与还原_学生操作手册.pdf'),
    ]);
  }
  return null;
}

const HANDOUT_KEYS = new Set([
  'student-pkg/E24-student-package.zip',
  'student-pkg/E24-manual.pdf',
]);

// Only these teacher documents are available through the lesson's materials tab.
const TEACHER_DIR = fs.existsSync(path.join(REPO_ROOT,'教师资料','AG13-一页纸教师讲台速查表.md'))
  ? path.join(REPO_ROOT,'教师资料')
  : path.join(REPO_ROOT,'交付','AG13-第24课-教师资料-20261216');
const TEACHER_DOC_NAMES = [
  'AG13-一页纸教师讲台速查表.md',
  'AG13-一页纸教师讲台速查表.pdf',
  'AG13-第24课-90分钟修订教师讲稿.md',
  'AG13-操作路径变化对照表与应急手册.md',
];
function resolveTeacherFilePath(relPath) {
  if (!relPath || !relPath.startsWith('teacher-ag13/')) return null;
  const name = relPath.slice('teacher-ag13/'.length);
  if (!TEACHER_DOC_NAMES.includes(name)) return null;
  return firstExistingPath([
    path.join(PACKAGES_ROOT, 'E24', 'teacher', name),
    path.join(TEACHER_DIR, name),
  ]);
}

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.py': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.webm': 'video/webm',
  '.zip': 'application/zip',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
});

const PLANNED_COURSES = Object.freeze([
  {
    id: 'planned-python',
    pluginId: 'planned-python',
    title: 'Python 程序设计',
    subtitle: '星火数科 · 数据处理与自动化实习生',
    companyWorld: '星火数科 · 效率工程组',
    status: 'planned',
    planned: true,
    devSample: false,
    statusLabel: '规划中 / 暂未开放',
    episodeCount: 0,
    episodes: [],
    heroImage: '/assets/ag10/e02_excel_chaos_desk.png',
  },
  {
    id: 'planned-java',
    pluginId: 'planned-java',
    title: 'Java 程序设计',
    subtitle: '星火数科 · 后端服务开发实习生',
    companyWorld: '星火数科 · 业务中台组',
    status: 'planned',
    planned: true,
    devSample: false,
    statusLabel: '规划中 / 暂未开放',
    episodeCount: 0,
    episodes: [],
    heroImage: '/assets/ag10/e14_seven_table_blueprint.png',
  },
  {
    id: 'planned-network',
    pluginId: 'planned-network',
    title: '计算机网络',
    subtitle: '星火数科 · 网关与链路排障实习生',
    companyWorld: '星火数科 · 基础设施组',
    status: 'planned',
    planned: true,
    devSample: false,
    statusLabel: '规划中 / 暂未开放',
    episodeCount: 0,
    episodes: [],
    heroImage: '/assets/ag10/e18_spinning_loader_night_tuning.png',
  },
  {
    id: 'planned-os',
    pluginId: 'planned-os',
    title: '操作系统',
    subtitle: '星火数科 · 进程调度与内存诊断',
    companyWorld: '星火数科 · 系统内核组',
    status: 'planned',
    planned: true,
    devSample: false,
    statusLabel: '规划中 / 暂未开放',
    episodeCount: 0,
    episodes: [],
    heroImage: '/assets/ag10/e23_live_stream_last_box.png',
  },
  {
    id: 'planned-linux',
    pluginId: 'planned-linux',
    title: 'Linux 系统管理',
    subtitle: '星火数科 · 线上机房值守实习生',
    companyWorld: '星火数科 · 运维保障组',
    status: 'planned',
    planned: true,
    devSample: false,
    statusLabel: '规划中 / 暂未开放',
    episodeCount: 0,
    episodes: [],
    heroImage: '/assets/ag10/e08_wrong_db_master_warning.png',
  },
  {
    id: 'planned-web',
    pluginId: 'planned-web',
    title: 'Web 前端开发',
    subtitle: '星火数科 · 交互界面与组件工程',
    companyWorld: '星火数科 · 体验设计组',
    status: 'planned',
    planned: true,
    devSample: false,
    statusLabel: '规划中 / 暂未开放',
    episodeCount: 0,
    episodes: [],
    heroImage: '/assets/ag10/e01_morning_arrival_slips.png',
  },
  {
    id: 'planned-se',
    pluginId: 'planned-se',
    title: '软件工程',
    subtitle: '星火数科 · 需求迭代与交付协同',
    companyWorld: '星火数科 · 产研协同组',
    status: 'planned',
    planned: true,
    devSample: false,
    statusLabel: '规划中 / 暂未开放',
    episodeCount: 0,
    episodes: [],
    heroImage: '/assets/ag10/e04_er_whiteboard.png',
  },
  {
    id: 'planned-ds',
    pluginId: 'planned-ds',
    title: '数据结构',
    subtitle: '星火数科 · 检索索引与路径优化',
    companyWorld: '星火数科 · 算法基础组',
    status: 'planned',
    planned: true,
    devSample: false,
    statusLabel: '规划中 / 暂未开放',
    episodeCount: 0,
    episodes: [],
    heroImage: '/assets/ag10/e20_missing_one_cent_ledger.png',
  },
]);

const ROLE_DIRECTORY = Object.freeze({
  chen: { id: 'chen', name: '陈一航', role: '研发一组实习生', isHero: true, portrait: '/assets/e24/portrait-chen.jpg', avatar: '/assets/e24/avatar-chen.jpg' },
  tang: { id: 'tang', name: '唐悦', role: '研发一组实习生', isHero: true, portrait: '/assets/e24/portrait-tang.jpg', avatar: '/assets/e24/avatar-tang.jpg' },
  xu: { id: 'xu', name: '许岚', role: '研发主管', isHero: false, portrait: '/assets/e24/portrait-xu.jpg', avatar: '/assets/e24/avatar-xu.jpg' },
  su: { id: 'su', name: '苏瑾', role: '测试工程师', isHero: false, portrait: '/assets/e24/portrait-su.jpg', avatar: '/assets/e24/avatar-su.jpg' },
  lu: { id: 'lu', name: '陆明远', role: '资深工程师', isHero: false, portrait: '/assets/e24/portrait-lu.jpg', avatar: '/assets/e24/avatar-lu.jpg' },
  zhou: { id: 'zhou', name: '周总', role: '业务负责人', isHero: false, portrait: '/assets/e24/portrait-zhou.jpg', avatar: '/assets/e24/avatar-zhou.jpg' },
});

function sortCastHeroFirst(roleIds, epId) {
  const unique = Array.from(new Set(roleIds)).filter((r) => (epId === 'E24' ? r !== 'lu' : true) && ROLE_DIRECTORY[r]);
  const priority = { chen: 0, tang: 1, xu: 2, su: 3, lu: 4, zhou: 5 };
  unique.sort((a, b) => (priority[a] ?? 99) - (priority[b] ?? 99));
  return unique.map((r) => ROLE_DIRECTORY[r]);
}

const STAGE_LABELS = Object.freeze({
  stage1: '第一阶段 · 入职认知与数据建模',
  stage2: '第二阶段 · 关系模型与建库约束',
  stage3: '第三阶段 · 基础查询与业务对账',
  stage4: '第四阶段 · 多表联查与性能优化',
  stage5: '第五阶段 · 事务并发与编程对象',
  stage6: '第六阶段 · 备份恢复与安全交接',
});

// 24 课主视觉回退映射（优先使用 AG10 art/generated 专属图，缺失课次按主题语义复用已有定稿原画）
const AG10_GENERATED_ART = Object.freeze({
  E01: '/assets/ag10/e01_morning_arrival_slips.png',
  E02: '/assets/ag10/e02_excel_chaos_desk.png',
  E04: '/assets/ag10/e04_er_whiteboard.png',
  E08: '/assets/ag10/e08_wrong_db_master_warning.png',
  E09: '/assets/ag10/e09_warehouse_negative_stock.png',
  E11: '/assets/ag10/e11_eight_phone_numbers_board.png',
  E12: '/assets/ag10/e12_one_yuan_flash_alert.png',
  E14: '/assets/ag10/e14_seven_table_blueprint.png',
  E17: '/assets/ag10/e17_missing_third_coop.png',
  E18: '/assets/ag10/e18_spinning_loader_night_tuning.png',
  E20: '/assets/ag10/e20_missing_one_cent_ledger.png',
  E22: '/assets/ag10/e22_double_deduction_trigger_test.png',
  E23: '/assets/ag10/e23_live_stream_last_box.png',
  E24: '/assets/e24-launch-hero.jpg',
});

const FALLBACK_ART_CYCLE = [
  '/assets/e24/office.jpg',
  '/assets/e24/glass-door.jpg',
  '/assets/e24/handoff.jpg',
  '/assets/ag10/e04_er_whiteboard.png',
  '/assets/ag10/e14_seven_table_blueprint.png',
];

function safeReadJson(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

function safeResolveUnder(rootDir, relPath) {
  if (typeof relPath !== 'string' || relPath.includes('\0')) return null;
  const cleaned = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(rootDir, cleaned);
  const normalizedRoot = path.resolve(rootDir);
  if (resolved !== normalizedRoot && !resolved.startsWith(normalizedRoot + path.sep)) {
    return null;
  }
  return resolved;
}

function isTeacherOnlyPath(relPath, extraTeacherFiles = []) {
  const normalized = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const lower = normalized.toLowerCase();
  const base = path.posix.basename(lower);

  if (!normalized) return true;
  // 显式允许学生手册，避免被 handbook.md 误伤
  if (base === 'student-handbook.md') return false;

  const exactForbidden = new Set([
    'teacher-guide.md',
    'teaching-plan.md',
    'teacher-runbook.md',
    'handbook.md',
    'handoff.md',
    'acceptance.json',
    'animation-storyboard.md',
    '走课单.html',
    'ag06-script-map.md',
    'counterexamples-and-recovery.md',
    'four-table-reference.json',
  ]);
  if (exactForbidden.has(base)) return true;

  for (const tf of extraTeacherFiles || []) {
    const tfNorm = String(tf).replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
    if (lower === tfNorm || base === path.posix.basename(tfNorm)) return true;
  }

  if (lower.startsWith('tests/')) return true;
  if (base.startsWith('08-') || base.startsWith('99-')) return true;
  if (/teacher|教师|参考解|走课单|清理\.sql|权限管理演示|script-map|counterexamples|four-table-reference/i.test(normalized)) return true;

  return false;
}

const STUDENT_FORBIDDEN_REF_RE = /(?<![a-z0-9_-])(?:handbook\.md|teacher-guide\.md|teaching-plan\.md|teacher-runbook\.md|HANDOFF\.md|08-[^"'\s]*\.sql|99-[^"'\s]*\.sql)/gi;

function sanitizeForStudentView(value, teacherOnlyFiles = [], depth = 0) {
  if (depth > 12 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.replace(STUDENT_FORBIDDEN_REF_RE, '[已隔离]');
  }
  if (Array.isArray(value)) {
    const out = [];
    for (const item of value) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const candidatePath = item.relativePath || item.path || item.filePath || item.file;
        if (typeof candidatePath === 'string' && isTeacherOnlyPath(candidatePath, teacherOnlyFiles)) {
          continue;
        }
      } else if (typeof item === 'string' && STUDENT_FORBIDDEN_REF_RE.test(item)) {
        STUDENT_FORBIDDEN_REF_RE.lastIndex = 0;
        if (isTeacherOnlyPath(item, teacherOnlyFiles)) continue;
      }
      out.push(sanitizeForStudentView(item, teacherOnlyFiles, depth + 1));
    }
    return out;
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === 'teacherOnlyFiles' || k === 'teacherStopHere' || k === 'ag06Integration') continue;
      if ((k === 'relativePath' || k === 'path' || k === 'filePath') && typeof v === 'string' && isTeacherOnlyPath(v, teacherOnlyFiles)) {
        continue;
      }
      out[k] = sanitizeForStudentView(v, teacherOnlyFiles, depth + 1);
    }
    return out;
  }
  return value;
}

let cachedOpenings = null;
function getOpeningsData() {
  if (!cachedOpenings) {
    cachedOpenings = safeReadJson(path.join(AG10_ROOT, 'openings', 'openings-data.json')) || { episodes: [], themes: {} };
  }
  return cachedOpenings;
}

function buildDbCourseCatalog() {
  const openingsData = getOpeningsData();
  const openingMap = new Map();
  for (const ep of openingsData.episodes || []) {
    openingMap.set(ep.id, ep);
  }

  const coursesDir = path.join(AG10_ROOT, 'courses');
  const episodes = [];
  const stageSet = new Map();

  for (let i = 1; i <= 24; i += 1) {
    const epId = `E${String(i).padStart(2, '0')}`;
    const epDir = path.join(coursesDir, epId);
    const ag14EpDir = path.join(COURSES_ROOT, epId);
    const ag14Manifest = safeReadJson(path.join(ag14EpDir, 'manifest.json'));
    const lesson = safeReadJson(path.join(epDir, 'lesson.json')) || {};
    const story = safeReadJson(path.join(epDir, 'story.json')) || {};
    const opening = openingMap.get(epId) || null;

    const meta = ag14Manifest?.meta || {};
    const stageId = meta.stageId || lesson.stageId || `stage${Math.ceil(i / 4)}`;
    const stageLabel = meta.stageLabel || STAGE_LABELS[stageId] || stageId;
    if (!stageSet.has(stageId)) {
      stageSet.set(stageId, { id: stageId, label: stageLabel });
    }

    // E24 严禁出现陆工本人（陆工休假，仅课末电话），且优先排列双主角陈一航与唐悦
    const rawRoles = Array.isArray(lesson.roles) ? lesson.roles : ['chen', 'tang', 'xu', 'su'];
    const cast = ag14Manifest?.cast
      ? [
          ...(ag14Manifest.cast.heroes || []).map((h) => ({
            id: h.id,
            name: h.name,
            role: h.deskLabel || '实习生',
            isHero: true,
            portrait: h.portrait || ROLE_DIRECTORY[h.id]?.portrait || '',
            avatar: h.avatar || ROLE_DIRECTORY[h.id]?.avatar || '',
          })),
          ...(ag14Manifest.cast.npcs || [])
            .filter((n) => n.presentInOffice !== false)
            .map((n) => ({
              id: n.id,
              name: n.name,
              role: n.title || '',
              isHero: false,
              portrait: n.portrait || ROLE_DIRECTORY[n.id]?.portrait || '',
              avatar: n.avatar || ROLE_DIRECTORY[n.id]?.avatar || '',
            })),
        ].slice(0, 4)
      : sortCastHeroFirst(rawRoles, epId).slice(0, 4);

    const heroImage = ag14Manifest?.opening?.page1?.heroImage
      || AG10_GENERATED_ART[epId]
      || FALLBACK_ART_CYCLE[(i - 1) % FALLBACK_ART_CYCLE.length];

    const acts = Array.isArray(ag14Manifest?.acts) && ag14Manifest.acts.length
      ? ag14Manifest.acts.map((a, idx) => ({
          index: idx,
          actId: a.id || `act-${idx + 1}`,
          title: a.title || `第 ${idx + 1} 幕`,
          task: a.summary || '',
          location: a.location || '',
        }))
      : Array.isArray(story.acts)
        ? story.acts.map((a, idx) => ({
            index: idx,
            actId: a.actId || `act_${idx + 1}`,
            title: a.title || `阶段 ${idx + 1}`,
            task: a.summary || a.location || '',
            location: a.location || '',
          }))
        : [];

    const useE24Bridge = epId === 'E24' && ag14Manifest?.legacyCompatibility?.runtimeType !== 'unified-classroom';

    episodes.push({
      id: epId,
      lessonNo: meta.lessonNo || lesson.lessonNo || i,
      week: meta.week || lesson.week || Math.ceil(i / 2),
      tickets: Array.isArray(meta.tickets) ? meta.tickets : (Array.isArray(lesson.tickets) ? lesson.tickets : []),
      knowledgePoints: Array.isArray(meta.knowledgePoints) ? meta.knowledgePoints : (Array.isArray(lesson.knowledgePoints) ? lesson.knowledgePoints : []),
      stageId,
      stageLabel,
      storyTitle: epId === 'E24'
        ? (ag14Manifest?.meta?.storyTitle || opening?.page1?.title || '陆工休假的一天')
        : (meta.storyTitle || opening?.page1?.title || lesson.storyTitle || story.storyTitle || `第 ${i} 课`),
      title: epId === 'E24'
        ? (ag14Manifest?.meta?.storyTitle || opening?.page1?.title || '陆工休假的一天')
        : (meta.storyTitle || opening?.page1?.title || lesson.storyTitle || lesson.title || `第 ${i} 课`),
      topic: epId === 'E24'
        ? (meta.title || opening?.page1?.subtitle || '备份恢复与安全管理')
        : (meta.title || lesson.title || opening?.courseTitle || ''),
      subtitle: meta.subtitle || lesson.subtitle || opening?.page1?.subtitle || '',
      room: meta.room || lesson.room || '教室',
      format: meta.format || lesson.calendarFormat || opening?.format || '理论',
      durationMinutes: meta.durationMinutes || lesson.durationMinutes || 90,
      heroImage,
      launchHero: epId === 'E24' ? '/assets/e24-launch-hero.jpg' : heroImage,
      epilogueArt: epId === 'E24' ? '/assets/ag10/e24_glass_door_pull_epilogue.png' : null,
      runtimeType: useE24Bridge ? 'e24-iframe' : 'unified-classroom',
      runtimeKind: useE24Bridge ? 'e24-bridge' : 'unified-classroom',
      formalClassroom: true,
      hasAg14Manifest: Boolean(ag14Manifest),
      realSqlApplicability: ag14Manifest?.realSql?.applicability || null,
      luAbsentRule: epId === 'E24',
      cast,
      actCount: acts.length,
      acts,
      openingBadge: ag14Manifest?.opening?.page1?.badge || opening?.page1?.badge || `第 ${i} 课`,
    });
  }

  return {
    id: 'db-principles',
    pluginId: 'plugin-db-principles',
    title: '数据库原理与应用',
    subtitle: '星火数科 · 实习生的一学期 · 数据库篇',
    companyWorld: '星火数科 · 湘农鲜达助农电商平台',
    status: 'open',
    planned: false,
    devSample: false,
    statusLabel: '正式开放 · 24 次课',
    recommendedEpisodeId: 'E24',
    heroImage: '/assets/hall-campus-hero.jpg',
    hallHero: '/assets/hall-campus-hero.jpg',
    episodeCount: episodes.length,
    stages: Array.from(stageSet.values()),
    episodes,
  };
}

function listFilesRecursive(dirPath, baseRel = '') {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    const rel = baseRel ? `${baseRel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, rel));
    } else if (entry.isFile()) {
      const stat = fs.statSync(full);
      results.push({ rel, full, size: stat.size, ext: path.extname(entry.name).toLowerCase() });
    }
  }
  return results;
}

function makeFileDescriptor(courseId, epId, view, relPath, meta = {}) {
  const encoded = encodeURIComponent(relPath);
  return {
    path: relPath,
    name: meta.name || path.posix.basename(relPath),
    group: meta.group || 'general',
    ext: meta.ext || path.posix.extname(relPath).toLowerCase(),
    size: meta.size || 0,
    description: meta.description || '',
    previewUrl: `/api/courses/${encodeURIComponent(courseId)}/episodes/${encodeURIComponent(epId)}/file?view=${view}&path=${encoded}`,
    downloadUrl: `/api/courses/${encodeURIComponent(courseId)}/episodes/${encodeURIComponent(epId)}/file?view=${view}&path=${encoded}&download=1`,
  };
}

function buildDbEpisodeBundle(epId, view) {
  const ag14EpDir = safeResolveUnder(COURSES_ROOT, epId);
  const ag14Manifest = ag14EpDir ? safeReadJson(path.join(ag14EpDir, 'manifest.json')) : null;
  const ag14PkgDir = safeResolveUnder(PACKAGES_ROOT, epId);
  const epDir = safeResolveUnder(path.join(AG10_ROOT, 'courses'), epId);
  const hasAg10EpDir = Boolean(epDir && fs.existsSync(epDir));
  const hasAg14 = Boolean(ag14Manifest || (ag14PkgDir && fs.existsSync(ag14PkgDir)));
  if (!hasAg10EpDir && !hasAg14) return null;

  const lesson = (hasAg10EpDir ? safeReadJson(path.join(epDir, 'lesson.json')) : null)
    || (ag14Manifest?.meta ? { ...ag14Manifest.meta, episodeId: epId } : {});
  const story = (hasAg10EpDir ? safeReadJson(path.join(epDir, 'story.json')) : null)
    || (ag14Manifest ? { storyTitle: ag14Manifest.meta?.storyTitle || epId, acts: ag14Manifest.acts || [], opening: ag14Manifest.opening || null } : {});
  const objectives = (hasAg10EpDir ? safeReadJson(path.join(epDir, 'objectives.json')) : null)
    || (ag14Manifest?.opening?.page2 ? { objectives: ag14Manifest.opening.page2.objectives || [] } : null);
  const dialogue = hasAg10EpDir ? (safeReadJson(path.join(epDir, 'dialogue.json')) || null) : null;
  const mail = (hasAg10EpDir ? safeReadJson(path.join(epDir, 'mail.json')) : null) || ag14Manifest?.apps?.mail || null;
  const im = (hasAg10EpDir ? safeReadJson(path.join(epDir, 'im.json')) : null) || ag14Manifest?.apps?.chat || null;
  const openingsData = getOpeningsData();
  const opening = ag14Manifest?.opening || (openingsData.episodes || []).find((e) => e.id === epId) || story.opening || null;

  const teacherOnlyList = Array.isArray(lesson.teacherOnlyFiles) ? lesson.teacherOnlyFiles : [];
  const allEpFiles = hasAg10EpDir ? listFilesRecursive(epDir) : [];
  const files = [];

  if (view === 'teacher') {
    if(epId==='E24'){
      for(const name of TEACHER_DOC_NAMES){
        const rel = 'teacher-ag13/' + name;
        const disk = resolveTeacherFilePath(rel);
        if(!disk || !fs.existsSync(disk))continue;
        files.push(makeFileDescriptor('db-principles',epId,'teacher',rel,{
          name:path.basename(disk,'.md'),group:'teacher-docs',size:fs.statSync(disk).size
        }));
      }
    }
    const teacherDocMeta = {
      'teaching-plan.md': { name: '教师教案（教学目标与课时安排）', group: 'teacher-docs' },
      'teacher-guide.md': { name: '教师教学指导（重难点与常见错误）', group: 'teacher-docs' },
      'teacher-runbook.md': { name: '教师走课单与机房应急方案', group: 'teacher-docs' },
      'handbook.md': { name: '教师操作与知识对照手册', group: 'teacher-docs' },
      'student-handbook.md': { name: '学生操作手册（教师审阅版）', group: 'student-preview' },
    };

    for (const f of allEpFiles) {
      if (f.rel.startsWith('tests/') || f.rel === 'HANDOFF.md' || f.rel === 'acceptance.json') continue;
      if (f.ext === '.json' && !f.rel.startsWith('lab/') && !f.rel.startsWith('student/')) continue;
      const custom = teacherDocMeta[f.rel];
      const group = custom?.group
        || (f.rel.startsWith('lab/') ? 'lab-files' : f.rel.startsWith('student/') ? 'student-preview' : 'teacher-docs');
      files.push(makeFileDescriptor('db-principles', epId, 'teacher', f.rel, {
        name: custom?.name || f.rel,
        group,
        ext: f.ext,
        size: f.size,
      }));
    }

    // E24 教师侧补充挂载 public/e24/ 教师走课单与 08/99 脚本（仅 view=teacher 可见）
    if (epId === 'E24') {
      const e24TeacherExtras = [
        { rel: 'e24-public/走课单.html', name: '第 24 课教师走课单（独立网页版）', group: 'teacher-docs' },
        { rel: 'e24-public/lab/08-教师权限管理演示.sql', name: '08-教师权限管理演示.sql（仅教师演示）', group: 'teacher-only-sql' },
        { rel: 'e24-public/lab/99-教师专用清理.sql', name: '99-教师专用清理.sql（仅教师清理）', group: 'teacher-only-sql' },
      ];
      for (const extra of e24TeacherExtras) {
        const diskPath = safeResolveUnder(PUBLIC_E24_ROOT, extra.rel.replace(/^e24-public\//, ''));
        if (diskPath && fs.existsSync(diskPath)) {
          const st = fs.statSync(diskPath);
          files.push(makeFileDescriptor('db-principles', epId, 'teacher', extra.rel, {
            name: extra.name,
            group: extra.group,
            ext: path.extname(diskPath).toLowerCase(),
            size: st.size,
          }));
        }
      }
    }
  } else {
    // 严格学生视图（view=student）：彻底隔离所有教师专属文件
    for (const f of allEpFiles) {
      if (epId==='E24' || isTeacherOnlyPath(f.rel, teacherOnlyList)) continue;
      const inAllowedArea =
        f.rel === 'student-handbook.md' ||
        f.rel.startsWith('student/') ||
        f.rel.startsWith('lab/');
      if (!inAllowedArea) continue;
      files.push(makeFileDescriptor('db-principles', epId, 'student', f.rel, {
        name: f.rel === 'student-handbook.md' ? '学生操作手册' : path.posix.basename(f.rel),
        group: f.rel.startsWith('lab/') ? 'student-lab' : 'student-docs',
        ext: f.ext,
        size: f.size,
      }));
    }

    // 挂载学生独立实验包 ZIP（优先 AG14 PACKAGES_ROOT，确保独立包/内嵌包/大厅下载三方 SHA256 一致）
    const zipRel = `student-pkg/${epId}-student-package.zip`;
    const zipDisk = (epId === 'E24' ? resolveHandoutPath(zipRel) : null)
      || firstExistingPath([
        path.join(PACKAGES_ROOT, epId, `${epId}-student-package.zip`),
        path.join(AG10_ROOT, 'student-packages', `${epId}-student-package.zip`),
      ]);
    if (zipDisk && fs.existsSync(zipDisk)) {
      const st = fs.statSync(zipDisk);
      files.push(makeFileDescriptor('db-principles', epId, 'student', zipRel, {
        name: `${epId} 学生独立实验包（ZIP）`,
        group: 'student-package',
        ext: '.zip',
        size: st.size,
      }));
    }

    // E24 学生视图额外挂载 public/e24/lab/ 下 00–07 SQL 与 14 页学生手册/实验记录（严禁混入 08/99！）
    if (epId === 'E24') {
      const labDir = path.join(PUBLIC_E24_ROOT, 'lab');
      if (fs.existsSync(labDir)) {
        const sqlFiles = fs.readdirSync(labDir).filter((name) => /^0[0-7]-.*\.sql$/i.test(name)).sort();
        for (const name of sqlFiles) {
          const full = path.join(labDir, name);
          const st = fs.statSync(full);
          files.push(makeFileDescriptor('db-principles', epId, 'student', `e24-public/lab/${name}`, {
            name,
            group: 'student-sql',
            ext: '.sql',
            size: st.size,
            description: '四表学生实操 SQL 脚本（已隔离教师权限与清理脚本）',
          }));
        }
      }
      const recordPath = path.join(PUBLIC_E24_ROOT, '实验记录.html');
      if (fs.existsSync(recordPath)) {
        const st = fs.statSync(recordPath);
        files.push(makeFileDescriptor('db-principles', epId, 'student', 'e24-public/实验记录.html', {
          name: '第 24 课学生实验记录表（可打印/填写）',
          group: 'student-docs',
          ext: '.html',
          size: st.size,
          description: '配合 14 页四表学生操作手册使用的课堂实操记录单',
        }));
      }
      const handbookPath = resolveHandoutPath('student-pkg/E24-manual.pdf');
      if (handbookPath && fs.existsSync(handbookPath)) {
        const st = fs.statSync(handbookPath);
        files.push(makeFileDescriptor('db-principles', epId, 'student', 'student-pkg/E24-manual.pdf', {
          name: '14 页四表学生操作手册（PDF）',
          group: 'student-docs',
          ext: '.pdf',
          size: st.size,
          description: '涵盖 00–07 全部实操步骤与核对标准（不含教师参考解）',
        }));
      }
    }
  }

  // 清洗 lesson 里的教师专属字段，防止 student 视图泄露
  const safeLesson = view === 'teacher'
    ? lesson
    : {
        episodeId: lesson.episodeId || epId,
        lessonNo: lesson.lessonNo,
        week: lesson.week,
        title: lesson.title,
        storyTitle: lesson.storyTitle,
        subtitle: lesson.subtitle,
        tickets: lesson.tickets,
        stageId: lesson.stageId,
        durationMinutes: lesson.durationMinutes,
        knowledgePoints: lesson.knowledgePoints,
      };

  const cast = sortCastHeroFirst(Array.isArray(lesson.roles) ? lesson.roles : ['chen', 'tang', 'xu', 'su'], epId);

  const rawStory = {
    storyTitle: story.storyTitle || lesson.storyTitle || epId,
    acts: Array.isArray(story.acts) ? story.acts : [],
    opening: story.opening || null,
  };
  const rawDialogue = view === 'teacher' ? dialogue : (dialogue ? { lines: dialogue.lines || dialogue } : null);

  return {
    courseId: 'db-principles',
    episodeId: epId,
    view,
    isolated: view === 'student',
    isolationNotice: view === 'student'
      ? '学生发放区（服务端已严格隔离教师教案、参考解、08 权限演示与 99 清理脚本）'
      : '教师备课区（含教案、走课单、重难点提示与应急方案）',
    lesson: safeLesson,
    opening: view === 'student' ? sanitizeForStudentView(opening, teacherOnlyList) : opening,
    story: view === 'student' ? sanitizeForStudentView(rawStory, teacherOnlyList) : rawStory,
    cast,
    objectives: view === 'student' ? sanitizeForStudentView(objectives, teacherOnlyList) : objectives,
    dialogue: view === 'student' ? sanitizeForStudentView(rawDialogue, teacherOnlyList) : rawDialogue,
    mail: view === 'student' ? sanitizeForStudentView(mail, teacherOnlyList) : mail,
    im: view === 'student' ? sanitizeForStudentView(im, teacherOnlyList) : im,
    files,
    envAdapterId: dbEnvAdapter.id,
    envRunModes: dbEnvAdapter.getRunModes(),
    envConsoleDescriptor: dbEnvAdapter.getConsoleDescriptor(),
  };
}

function buildPythonSampleBundle(epId, view) {
  const ep = PYTHON_SAMPLE_COURSE.episodes.find((e) => e.id === epId);
  if (!ep) return null;

  const files = [];
  if (view === 'teacher') {
    for (const [rel, content] of Object.entries(PYTHON_SAMPLE_COURSE.sampleFiles.teacher)) {
      files.push(makeFileDescriptor(PYTHON_SAMPLE_COURSE.id, epId, 'teacher', rel, {
        name: rel,
        group: 'teacher-docs',
        ext: path.posix.extname(rel),
        size: Buffer.byteLength(content, 'utf8'),
      }));
    }
  }
  for (const [rel, content] of Object.entries(PYTHON_SAMPLE_COURSE.sampleFiles.student)) {
    files.push(makeFileDescriptor(PYTHON_SAMPLE_COURSE.id, epId, view, rel, {
      name: path.posix.basename(rel),
      group: rel.startsWith('lab/') ? 'student-lab' : 'student-docs',
      ext: path.posix.extname(rel),
      size: Buffer.byteLength(content, 'utf8'),
    }));
  }

  return {
    courseId: PYTHON_SAMPLE_COURSE.id,
    episodeId: epId,
    view,
    isolated: view === 'student',
    devSample: true,
    isolationNotice: view === 'student'
      ? '学生发放区（已隔离教师指导与教案）'
      : '教师备课区（Python 多课架构开发验收样例）',
    lesson: {
      episodeId: ep.id,
      lessonNo: ep.lessonNo,
      week: ep.week,
      title: ep.topic,
      storyTitle: ep.title,
      subtitle: ep.subtitle,
    },
    opening: ep.opening,
    story: {
      storyTitle: ep.title,
      acts: ep.acts,
      opening: ep.opening,
    },
    cast: ep.cast,
    files,
    envAdapterId: pythonSampleAdapter.id,
    envRunModes: pythonSampleAdapter.getRunModes(),
    envConsoleDescriptor: pythonSampleAdapter.getConsoleDescriptor(),
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function serveStaticFile(res, filePath, { download = false, downloadName = null, injectE24Script = false } = {}) {
  if (!filePath || !fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const stat = fs.statSync(filePath);
  if (stat.isDirectory()) {
    const idx = path.join(filePath, 'index.html');
    if (fs.existsSync(idx)) {
      serveStaticFile(res, idx, { download, downloadName, injectE24Script });
      return;
    }
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=300',
  };

  if (download) {
    const fname = downloadName || path.basename(filePath);
    headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(fname)}`;
  }

  if (injectE24Script && ext === '.html') {
    let html = fs.readFileSync(filePath, 'utf8').replace('<script src="app.js">','<script src="/modules/e24-session.js"></script><script src="app.js">');
    const tag = '<script src="/modules/ag11-e24-injected.js"></script>';
    if (!html.includes('ag11-e24-injected.js')) {
      if (html.includes('</body>')) {
        html = html.replace('</body>', `${tag}\n</body>`);
      } else {
        html += `\n${tag}\n`;
      }
    }
    headers['Cache-Control'] = 'no-store';
    res.writeHead(200, headers);
    res.end(html);
    return;
  }

  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

let cachedAiAgentPromise = null;
async function getControlledAiAgent() {
  const agentPath = path.join(SHARED_ROOT, 'ai-audio', 'server-ai-agent.mjs');
  if (!fs.existsSync(agentPath)) return null;
  if (!cachedAiAgentPromise) {
    cachedAiAgentPromise = import('../shared/ai-audio/server-ai-agent.mjs').catch(() => null);
  }
  return cachedAiAgentPromise;
}

let cachedDbAdapterPromise = null;
async function getControlledDbAdapter(serverCtx = null) {
  if (serverCtx?.dbAdapter) return serverCtx.dbAdapter;
  const adapterPath = path.join(__dirname, 'db-adapter.mjs');
  if (!fs.existsSync(adapterPath)) return null;
  if (serverCtx?.dbAdapterOptions || serverCtx?.liveExecutor) {
    if (!serverCtx._customDbAdapterPromise) {
      serverCtx._customDbAdapterPromise = import('./db-adapter.mjs').then((mod) => {
        if (typeof mod.createDbAdapter === 'function') {
          return mod.createDbAdapter({
            ...(serverCtx.dbAdapterOptions || {}),
            ...(serverCtx.liveExecutor ? { liveExecutor: serverCtx.liveExecutor } : {}),
          });
        }
        return mod.default || mod;
      }).catch(() => null);
    }
    return serverCtx._customDbAdapterPromise;
  }
  if (!cachedDbAdapterPromise) {
    cachedDbAdapterPromise = import('./db-adapter.mjs').then((mod) => {
      if (typeof mod.createDbAdapter === 'function') return mod.createDbAdapter({ allowLiveSql: false });
      return mod.default || mod;
    }).catch(() => null);
  }
  return cachedDbAdapterPromise;
}

function buildFallbackAg14Manifest(epId) {
  const epDir = safeResolveUnder(path.join(AG10_ROOT, 'courses'), epId);
  if (!epDir || !fs.existsSync(epDir)) return null;
  const lesson = safeReadJson(path.join(epDir, 'lesson.json')) || {};
  const story = safeReadJson(path.join(epDir, 'story.json')) || {};
  const objectives = safeReadJson(path.join(epDir, 'objectives.json')) || {};
  const openingsData = getOpeningsData();
  const opening = (openingsData.episodes || []).find((e) => e.id === epId) || {};
  const num = Number(lesson.lessonNo || String(epId).replace(/\D/g, '') || 1);
  const heroImage = AG10_GENERATED_ART[epId] || '/assets/e24/office.jpg';
  const rawObjs = Array.isArray(objectives.objectives) ? objectives.objectives : (Array.isArray(opening.page2?.goals) ? opening.page2.goals : []);
  const normObjs = [0, 1, 2].map((idx) => {
    const item = rawObjs[idx];
    return {
      id: `obj-${idx + 1}`,
      text: typeof item === 'string' ? item : (item?.text || item?.title || `掌握 ${lesson.title || epId} 的核心方法（目标 ${idx + 1}）`),
      knowledgePoints: Array.isArray(item?.knowledgePoints) ? item.knowledgePoints : (lesson.knowledgePoints || []),
      observableEvidence: typeof item === 'object' && item?.evidence ? item.evidence : '完成课堂实操并提交交接单',
    };
  });
  const rawActs = Array.isArray(story.acts) && story.acts.length >= 3 ? story.acts : [
    { actId: 'act-1', title: '接收任务与问题预测', summary: lesson.subtitle || '明确本课核心任务并做出预测', location: 'office' },
    { actId: 'act-2', title: '工位实操与反例修复', summary: '在虚拟电脑完成核心操作、触发并修复典型错误', location: 'desktop' },
    { actId: 'act-3', title: '业务影响研判与交接', summary: '用实验结果解释业务影响并提交工作交接', location: 'desktop' },
  ];
  return {
    contractVersion: 'ag14.lesson.v1',
    meta: {
      courseId: 'db-principles',
      episodeId: epId,
      lessonNo: num,
      week: lesson.week || Math.ceil(num / 2),
      title: lesson.title || epId,
      storyTitle: lesson.storyTitle || opening.page1?.title || epId,
      subtitle: lesson.subtitle || opening.page1?.subtitle || lesson.title || epId,
      tickets: Array.isArray(lesson.tickets) ? lesson.tickets : [],
      knowledgePoints: Array.isArray(lesson.knowledgePoints) ? lesson.knowledgePoints : [],
      stageId: lesson.stageId || `stage${Math.ceil(num / 4)}`,
      stageLabel: STAGE_LABELS[lesson.stageId] || '数据库实训阶段',
      room: lesson.room || '教室',
      format: lesson.calendarFormat || '理论',
      durationMinutes: 90,
      pacing: {
        firstHalfMinutes: 45,
        secondHalfMinutes: 45,
        hardCountdown: false,
        routes: {
          normal: lesson.pacing90Min?.normalRoute || '前45分钟导入与核心操作，后45分钟反例修复与交接。',
          simplified: lesson.pacing90Min?.simplifiedRoute || '聚焦主线操作与核心错误修复。',
          extended: lesson.pacing90Min?.extendedRoute || '增加边界条件追问与跨课衔接。',
          compressed: lesson.pacing90Min?.compressedRoute || '跳过开场直入核心任务。',
        },
      },
    },
    realSql: {
      applicability: 'not_applicable',
      rationale: '兼容回退清单：等待单课 manifest.json 落盘后更新精确真实 SQL 适用性。',
      sandboxLabel: '教学模拟',
    },
    opening: {
      page1: {
        badge: opening.page1?.badge || `第 ${num} 课`,
        title: lesson.storyTitle || opening.page1?.title || epId,
        subtitle: lesson.title || opening.page1?.subtitle || '',
        tagline: lesson.subtitle || '',
        heroImage,
      },
      page2: {
        heading: '本课三条可观察学习目标',
        objectives: normObjs,
      },
    },
    cast: {
      heroes: [
        { id: 'chen', name: '陈一航', shortName: '一航', seat: 'A', deskLabel: '研发一组 · A 工位', partnerId: 'tang', avatar: '/assets/e24/avatar-chen.jpg', portrait: '/assets/e24/portrait-chen.jpg' },
        { id: 'tang', name: '唐悦', shortName: '唐悦', seat: 'B', deskLabel: '研发一组 · B 工位', partnerId: 'chen', avatar: '/assets/e24/avatar-tang.jpg', portrait: '/assets/e24/portrait-tang.jpg' },
      ],
      npcs: [
        { id: 'xu', name: '许岚', title: '研发主管', presentInOffice: true, avatar: '/assets/e24/avatar-xu.jpg', portrait: '/assets/e24/portrait-xu.jpg' },
        { id: 'su', name: '苏瑾', title: '测试工程师', presentInOffice: true, avatar: '/assets/e24/avatar-su.jpg', portrait: '/assets/e24/portrait-su.jpg' },
        { id: 'lu', name: '陆明远', title: '资深工程师', presentInOffice: epId !== 'E24', phoneOnly: epId === 'E24', absenceReason: epId === 'E24' ? '陆工休假，仅结尾电话连线' : '', avatar: '/assets/e24/avatar-lu.jpg', portrait: '/assets/e24/portrait-lu.jpg' },
      ],
    },
    acts: rawActs.map((a, idx) => ({
      id: a.actId || `act-${idx + 1}`,
      index: idx + 1,
      half: idx < Math.ceil(rawActs.length / 2) ? 1 : 2,
      title: a.title || `第 ${idx + 1} 幕`,
      suggestedMinutes: Math.max(10, Math.floor(90 / rawActs.length)),
      location: idx === 0 ? 'office' : 'desktop',
      summary: a.summary || '',
      jumpInPatch: {
        recapText: `已跳至第 ${idx + 1} 幕（模拟模式已补齐前置状态）。`,
        allowAutoReplayInRealEnv: false,
        simulatedStatePatch: { completedSteps: [] },
      },
    })),
    desktop: {
      wallpaper: 'sparktech-win11',
      icons: [
        { id: 'ico-lab', appId: 'lab', label: '核心实验台', icon: '⚡' },
        { id: 'ico-mail', appId: 'mail', label: '星火邮箱', icon: '✉️' },
        { id: 'ico-chat', appId: 'chat', label: '工作群聊', icon: '💬' },
        { id: 'ico-hb', appId: 'handbook', label: '值班手册', icon: '📘' },
        { id: 'ico-biz', appId: 'business-viewer', label: '业务单据', icon: '📋' },
        { id: 'ico-ho', appId: 'handoff-desk', label: '交接验收', icon: '✅' },
        { id: 'ico-fs', appId: 'file-explorer', label: '此电脑', icon: '🖥️' },
      ],
      vfs: {
        virtualDriveLabel: `模拟盘 (V:) · 星火数科 ${epId} 工作区`,
        folders: [],
        files: [],
      },
    },
    apps: {
      mail: { inbox: [] },
      chat: { channels: [{ id: 'team', name: '湘农鲜达项目群', members: ['chen', 'tang', 'xu', 'su'] }], messages: [] },
      handbook: { title: `${epId} 值班手册`, sections: [{ id: 's1', title: '操作说明', content: lesson.subtitle || '按本课清单执行核心实验。' }] },
      businessViewer: { title: '业务单据台', items: [] },
      handoffDesk: {
        title: `${epId} 任务交接台`,
        targetRoleId: 'xu',
        checklist: [
          { id: 'c1', label: '完成预测', stepKind: 'predict', evidenceKey: `${epId}_predict` },
          { id: 'c2', label: '完成核心操作', stepKind: 'core_action', evidenceKey: `${epId}_core` },
          { id: 'c3', label: '完成错误与修复', stepKind: 'error_fix', evidenceKey: `${epId}_errfix` },
          { id: 'c4', label: '解释业务影响', stepKind: 'business_impact', evidenceKey: `${epId}_impact` },
          { id: 'c5', label: '提交工作交付', stepKind: 'deliverable', evidenceKey: `${epId}_deliverable` },
        ],
      },
    },
    fiveStepLoop: {
      prediction: { id: 'p1', prompt: '请预测本课关键操作前的风险点', choices: [{ id: 'a', label: '直接修改不做核验', feedback: '存在业务风险' }, { id: 'b', label: '先留存证据再按规范验证', isRecommended: true, feedback: '思路正确' }], evidenceKey: `${epId}_predict` },
      coreAction: { id: 'p2', toolId: 'db.ssms', executionCategory: 'teaching-simulation', prompt: '完成本课核心操作', evidenceKey: `${epId}_core` },
      reproducibleErrorAndFix: { id: 'p3', toolId: 'db.ssms', errorPrompt: '复现并修复典型错误', expectedErrorCode: 'DEMO_ERR', fixGuidance: '按手册修复', evidenceKey: `${epId}_errfix` },
      businessImpact: { id: 'p4', prompt: '结合操作结果说明对业务的影响', rubricPoints: ['数据准确性', '可复现性'], evidenceKey: `${epId}_impact` },
      deliverable: { id: 'p5', kind: 'handoff-report', targetRoleId: 'xu', title: `${epId} 工作交接单`, requiredEvidenceKeys: [`${epId}_predict`, `${epId}_core`, `${epId}_errfix`, `${epId}_impact`], evidenceKey: `${epId}_deliverable` },
    },
    lab: { pluginId: 'database', primaryToolId: 'db.ssms', executionCategory: 'teaching-simulation', hasLogicModule: false, config: {} },
    aiAudio: { characterContext: { episodeSummary: lesson.subtitle || epId }, localFallbackQA: [], voiceLines: [] },
  };
}

function buildManifestResponse(courseId, epId) {
  if (courseId === DUMMY_EXT_COURSE.id && epId === 'D01') {
    const manifest = safeReadJson(path.join(PLUGINS_ROOT, 'dummy-ext-test', 'manifest.json'));
    if (!manifest) return null;
    return {
      source: 'ag14-plugin-package',
      logicModuleUrl: '/plugins/dummy-ext-test/lab-logic.js',
      manifest,
    };
  }
  if (courseId === 'db-principles') {
    const epDir = safeResolveUnder(COURSES_ROOT, epId);
    if (epDir && fs.existsSync(path.join(epDir, 'manifest.json'))) {
      const manifest = safeReadJson(path.join(epDir, 'manifest.json'));
      if (manifest) {
        const hasLogic = fs.existsSync(path.join(epDir, 'lab-logic.js'));
        return {
          source: 'ag14-course-package',
          logicModuleUrl: hasLogic ? `/courses/${encodeURIComponent(epId)}/lab-logic.js` : null,
          manifest,
        };
      }
    }
    const fallback = buildFallbackAg14Manifest(epId);
    if (fallback) {
      return {
        source: 'ag10-compat-fallback',
        logicModuleUrl: null,
        manifest: fallback,
      };
    }
  }
  return null;
}

function listAg14PackagesForEpisode(epId, view) {
  const pkgRoot = safeResolveUnder(PACKAGES_ROOT, epId);
  if (!pkgRoot || !fs.existsSync(pkgRoot)) return [];
  const files = [];
  const subDirName = view === 'teacher' ? 'teacher' : 'student';
  const targetDir = path.join(pkgRoot, subDirName);
  if (fs.existsSync(targetDir)) {
    for (const f of listFilesRecursive(targetDir)) {
      if (view !== 'teacher' && isTeacherOnlyPath(f.rel)) continue;
      files.push(makeFileDescriptor('db-principles', epId, view, `ag14-pkg/${subDirName}/${f.rel}`, {
        name: path.posix.basename(f.rel),
        group: view === 'teacher' ? 'ag14-teacher-docs' : 'ag14-student-docs',
        ext: f.ext,
        size: f.size,
      }));
    }
  }
  // 学生包 ZIP（位于 packages/E##/E##-student-package.zip）
  const zipName = `${epId}-student-package.zip`;
  const zipDisk = path.join(pkgRoot, zipName);
  if (fs.existsSync(zipDisk)) {
    const st = fs.statSync(zipDisk);
    files.push(makeFileDescriptor('db-principles', epId, view, `ag14-pkg/${zipName}`, {
      name: `${epId} AG14 学生独立资料包（ZIP）`,
      group: 'student-package',
      ext: '.zip',
      size: st.size,
    }));
  }
  return files;
}

async function handleApi(req, res, urlObj, serverCtx = null) {
  const pathname = urlObj.pathname;

  // 1. GET /api/health
  if (pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'ag11-platform',
      ag14Ready: true,
      version: '2.0.0-ag14',
      classroomSaveVersion: 1,
      mode: 'teacher-local',
      environmentCheck: 'on-request',
      timestamp: new Date().toISOString(),
    });
  }

  // 1b. GET /api/platform/school-reservation/capabilities
  if (pathname === '/api/platform/school-reservation/capabilities') {
    return sendJson(res, 200, getSchoolReservationCapabilities());
  }

  // 1c. POST /api/platform/ai/chat（委托 shared/ai-audio/server-ai-agent.mjs：绝不泄密/绝不执行 SQL/关闭后零联网）
  if (pathname === '/api/platform/ai/chat' && req.method === 'POST') {
    const body = await readJsonBody(req);
    if (body.aiEnabled === false) {
      return sendJson(res, 200, { ok: true, source: 'local-offline-ai-disabled', answer: null });
    }
    const aiAgent = await getControlledAiAgent();
    if (aiAgent && typeof aiAgent.handlePlatformAiChat === 'function') {
      const result = await aiAgent.handlePlatformAiChat({
        question: body.question,
        roleId: body.roleId,
        roleProfile: body.roleProfile || { id: body.roleId, name: body.roleName || body.roleId, title: body.roleTitle || '' },
        characterContext: body.characterContext || { episodeSummary: body.episodeSummary || '' },
        history: body.history || [],
      });
      return sendJson(res, 200, { ok: true, ...result });
    }
    return sendJson(res, 200, { ok: true, source: 'local-fallback', answer: null, notice: '本机离线回退模式。' });
  }

  // 1c-2. POST /api/platform/audio/tts（仅阿里云百炼已授权渠道，严禁本地语音推理）
  if (pathname === '/api/platform/audio/tts' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const aiAgent = await getControlledAiAgent();
    if (aiAgent && typeof aiAgent.handlePlatformBailianTts === 'function') {
      const result = await aiAgent.handlePlatformBailianTts(body);
      if (result?.ok && result?.audioBuffer) {
        res.writeHead(200, { 'Content-Type': result.contentType || 'audio/wav', 'Cache-Control': 'no-store' });
        res.end(result.audioBuffer);
        return;
      }
      return sendJson(res, 200, { ok: false, fallback: 'subtitle-offline', ...(result || {}) });
    }
    return sendJson(res, 200, { ok: false, fallback: 'subtitle-offline', reason: 'tts-unavailable' });
  }

  // 1d-0. GET /api/platform/db/status（诚实汇报受控实库执行器状态，无执行器明确显示不可用，绝不伪装实测）
  if (pathname === '/api/platform/db/status' && req.method === 'GET') {
    const adapter = await getControlledDbAdapter(serverCtx);
    if (!adapter || typeof adapter.getStatus !== 'function') {
      return sendJson(res, 200, {
        ok: true,
        allowLiveSql: false,
        hasLiveExecutor: false,
        executionCategory: 'teaching-simulation',
        executionLabel: '教学模拟（未接入真实 SQL 执行器）',
        honestNotice: '本机未配置受控真实 SQL 执行器，不可执行真实 SQL Server 操作；请由教师明确使用教学模拟/沙盒实算模式。',
      });
    }
    const status = await adapter.getStatus();
    return sendJson(res, 200, { ok: true, ...status });
  }

  // 1d. POST /api/platform/db/(check|execute|files)（委托 db-sql-engine 独占的 db-adapter.mjs）
  if ((pathname === '/api/platform/db/check' || pathname === '/api/platform/db/execute' || pathname === '/api/platform/db/files') && req.method === 'POST') {
    const body = await readJsonBody(req);
    const adapter = await getControlledDbAdapter(serverCtx);
    if (!adapter) {
      return sendJson(res, 200, {
        ok: false,
        executionCategory: 'teaching-simulation',
        executionLabel: '教学模拟（实库适配器未加载）',
        message: '当前运行于离线安全模拟模式，受控实库适配器尚未加载，不会触碰任何真实 SQL Server 库。',
      });
    }
    if (pathname.endsWith('/check')) {
      const result = typeof adapter.checkConnection === 'function'
        ? await adapter.checkConnection(body)
        : (typeof adapter.getStatus === 'function' ? await adapter.getStatus(body) : { ok: false });
      return sendJson(res, 200, result);
    }
    if (pathname.endsWith('/files')) {
      const result = typeof adapter.listVerifiedFiles === 'function'
        ? await adapter.listVerifiedFiles(body)
        : { ok: false, files: [] };
      return sendJson(res, 200, result);
    }
    const result = typeof adapter.executeControlled === 'function'
      ? await adapter.executeControlled(body)
      : { ok: false, message: 'db-adapter 未实现 executeControlled()' };
    return sendJson(res, 200, result);
  }

  // 2. GET /api/platform/courses
  if (pathname === '/api/platform/courses') {
    const includeDevSamples = urlObj.searchParams.get('includeDevSamples') === '1';
    const dbCourse = buildDbCourseCatalog();
    return sendJson(res, 200, {
      schemaVersion: '2.0.0-ag14',
      platformName: '星火数科 · 沉浸式项目课程教学平台',
      hallHero: '/assets/hall-campus-hero.jpg',
      courses: [dbCourse],
      plannedCourses: PLANNED_COURSES,
      devSamples: includeDevSamples ? [DUMMY_EXT_COURSE, PYTHON_SAMPLE_COURSE] : [],
      includeDevSamples,
    });
  }

  // 3. GET /api/courses/:courseId/episodes/:epId/(manifest|packages|bundle|file|env-check)
  const epMatch = pathname.match(/^\/api\/courses\/([^/]+)\/episodes\/([^/]+)\/(manifest|packages|bundle|file|env-check)$/);
  if (epMatch) {
    const courseId = decodeURIComponent(epMatch[1]);
    const epId = decodeURIComponent(epMatch[2]);
    const action = epMatch[3];

    if (action === 'manifest') {
      const payload = buildManifestResponse(courseId, epId);
      if (!payload) {
        return sendJson(res, 404, { error: `Manifest not found: ${courseId}/${epId}` });
      }
      return sendJson(res, 200, payload);
    }

    if (action === 'packages') {
      const view = urlObj.searchParams.get('view') === 'teacher' ? 'teacher' : 'student';
      const files = courseId === 'db-principles' ? listAg14PackagesForEpisode(epId, view) : [];
      return sendJson(res, 200, {
        courseId,
        episodeId: epId,
        view,
        isolated: view === 'student',
        files,
      });
    }

    if (action === 'bundle') {
      const view = urlObj.searchParams.get('view') === 'teacher' ? 'teacher' : 'student';
      let bundle = null;
      if (courseId === 'db-principles') {
        bundle = buildDbEpisodeBundle(epId, view);
        if (bundle) {
          const ag14Files = listAg14PackagesForEpisode(epId, view);
          if (ag14Files.length) {
            const existing = Array.isArray(bundle.files) ? bundle.files : [];
            const seenNames = new Set(
              existing.map((f) => path.posix.basename(String(f.path || f.name || '')).toLowerCase())
            );
            const hasE24ManualPdf = epId === 'E24' && view === 'student' && existing.some((f) => f.path === 'student-pkg/E24-manual.pdf');
            const deduped = ag14Files.filter((f) => {
              const base = path.posix.basename(String(f.path || f.name || '')).toLowerCase();
              if (!base || seenNames.has(base)) return false;
              if (hasE24ManualPdf && f.ext === '.pdf' && /学生操作手册\.pdf$/i.test(base)) return false;
              seenNames.add(base);
              return true;
            });
            bundle.files = [...existing, ...deduped];
          }
        }
      } else if (courseId === PYTHON_SAMPLE_COURSE.id) {
        bundle = buildPythonSampleBundle(epId, view);
      } else if (courseId === DUMMY_EXT_COURSE.id) {
        const mPayload = buildManifestResponse(courseId, epId);
        if (mPayload) {
          bundle = {
            courseId,
            episodeId: epId,
            view,
            isolated: view === 'student',
            devSample: true,
            lesson: mPayload.manifest.meta,
            opening: mPayload.manifest.opening,
            story: { storyTitle: mPayload.manifest.meta.storyTitle, acts: mPayload.manifest.acts },
            cast: DUMMY_EXT_COURSE.episodes[0].cast,
            files: [],
            envAdapterId: dummyExtEnvAdapter.id,
            envRunModes: dummyExtEnvAdapter.getRunModes(),
            envConsoleDescriptor: dummyExtEnvAdapter.getConsoleDescriptor(),
          };
        }
      }
      if (!bundle) {
        return sendJson(res, 404, { error: `Episode not found: ${courseId}/${epId}` });
      }
      return sendJson(res, 200, bundle);
    }

    if (action === 'file') {
      const view = urlObj.searchParams.get('view') === 'teacher' ? 'teacher' : 'student';
      const relPath = urlObj.searchParams.get('path') || '';
      const download = urlObj.searchParams.get('download') === '1';

      if (!relPath || relPath.includes('..') || relPath.includes('\0') || path.isAbsolute(relPath)) {
        return sendJson(res, 400, { error: 'Invalid file path' });
      }

      if (courseId === PYTHON_SAMPLE_COURSE.id) {
        if (view !== 'teacher' && (isTeacherOnlyPath(relPath) || Object.prototype.hasOwnProperty.call(PYTHON_SAMPLE_COURSE.sampleFiles.teacher, relPath))) {
          return sendJson(res, 403, { error: 'Forbidden: teacher-only resource cannot be accessed in student view' });
        }
        const content = PYTHON_SAMPLE_COURSE.sampleFiles.student[relPath]
          ?? (view === 'teacher' ? PYTHON_SAMPLE_COURSE.sampleFiles.teacher[relPath] : null);
        if (content === undefined || content === null) {
          return sendJson(res, 404, { error: 'Sample file not found' });
        }
        const ext = path.posix.extname(relPath).toLowerCase();
        const headers = { 'Content-Type': MIME_TYPES[ext] || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' };
        if (download) {
          headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(path.posix.basename(relPath))}`;
        }
        res.writeHead(200, headers);
        res.end(content);
        return;
      }

      if (courseId === 'db-principles') {
        const ag14EpDir = safeResolveUnder(COURSES_ROOT, epId);
        const ag14PkgDir = safeResolveUnder(PACKAGES_ROOT, epId);
        const epDir = safeResolveUnder(path.join(AG10_ROOT, 'courses'), epId);
        const hasAnyEpSource = Boolean(
          (ag14EpDir && fs.existsSync(ag14EpDir))
          || (ag14PkgDir && fs.existsSync(ag14PkgDir))
          || (epDir && fs.existsSync(epDir))
        );
        if (!hasAnyEpSource) {
          return sendJson(res, 404, { error: 'Episode not found' });
        }
        const lesson = (epDir && fs.existsSync(epDir)) ? (safeReadJson(path.join(epDir, 'lesson.json')) || {}) : {};
        const teacherOnlyFiles = Array.isArray(lesson.teacherOnlyFiles) ? lesson.teacherOnlyFiles : [];

        // 服务端强隔离：学生视图访问任何教师路径一律返回 403
        if (view !== 'teacher' && isTeacherOnlyPath(relPath, teacherOnlyFiles)) {
          return sendJson(res, 403, { error: 'Forbidden: teacher-only resource cannot be accessed in student view' });
        }

        let targetDiskPath = null;
        if (relPath.startsWith('ag14-pkg/')) {
          const sub = relPath.slice('ag14-pkg/'.length);
          if (view !== 'teacher' && (sub.startsWith('teacher/') || isTeacherOnlyPath(sub, teacherOnlyFiles))) {
            return sendJson(res, 403, { error: 'Forbidden: teacher package cannot be accessed in student view' });
          }
          targetDiskPath = ag14PkgDir ? safeResolveUnder(ag14PkgDir, sub) : null;
        } else if(epId==='E24' && view==='teacher' && resolveTeacherFilePath(relPath)){
          targetDiskPath=resolveTeacherFilePath(relPath);
        } else if(epId==='E24' && HANDOUT_KEYS.has(relPath)){
          targetDiskPath=resolveHandoutPath(relPath);
        } else if(epId==='E24' && view==='student' && !/^e24-public\/(?:实验记录\.html|lab\/0[0-7]-[^/\\]+\.sql)$/.test(relPath)){
          return sendJson(res,403,{error:'请使用本课学生资料清单。'});
        } else if (relPath.startsWith('e24-public/')) {
          if (epId !== 'E24') {
            return sendJson(res, 404, { error: 'File not found' });
          }
          const sub = relPath.slice('e24-public/'.length);
          targetDiskPath = safeResolveUnder(PUBLIC_E24_ROOT, sub);
        } else if (relPath.startsWith('student-pkg/')) {
          const sub = relPath.slice('student-pkg/'.length);
          if(sub!==epId+'-student-package.zip')return sendJson(res,403,{});
          const ag14Zip = ag14PkgDir ? safeResolveUnder(ag14PkgDir, sub) : null;
          targetDiskPath = (ag14Zip && fs.existsSync(ag14Zip))
            ? ag14Zip
            : safeResolveUnder(path.join(AG10_ROOT, 'student-packages'), sub);
        } else if (epDir && fs.existsSync(epDir)) {
          targetDiskPath = safeResolveUnder(epDir, relPath);
        }

        if (!targetDiskPath || !fs.existsSync(targetDiskPath) || !fs.statSync(targetDiskPath).isFile()) {
          return sendJson(res, 404, { error: 'File not found' });
        }

        return serveStaticFile(res, targetDiskPath, { download, downloadName: path.basename(targetDiskPath) });
      }

      return sendJson(res, 404, { error: `Unknown course: ${courseId}` });
    }

    if (action === 'env-check') {
      // 安全只读检测：绝不触碰真实 SQL Server，绝不读取 API Key 原文
      const aiConfigured = Boolean(process.env.DASHSCOPE_API_KEY || process.env.AG11_AI_ENDPOINT);

      if (courseId === DUMMY_EXT_COURSE.id) {
        const ep = DUMMY_EXT_COURSE.episodes.find((e) => e.id === epId);
        const report = await dummyExtEnvAdapter.runEnvCheck({
          courseId,
          epId,
          episodeTitle: ep?.title || epId,
          localServiceOk: true,
          aiConfigured,
        });
        return sendJson(res, 200, report);
      }

      if (courseId === PYTHON_SAMPLE_COURSE.id) {
        const ep = PYTHON_SAMPLE_COURSE.episodes.find((e) => e.id === epId);
        const report = await pythonSampleAdapter.runEnvCheck({
          courseId,
          epId,
          episodeTitle: ep?.title || epId,
          localServiceOk: true,
          aiConfigured,
        });
        return sendJson(res, 200, report);
      }

      if (courseId === 'db-principles') {
        const ag14EpDir = safeResolveUnder(COURSES_ROOT, epId);
        const ag14Manifest = ag14EpDir ? safeReadJson(path.join(ag14EpDir, 'manifest.json')) : null;
        const epDir = safeResolveUnder(path.join(AG10_ROOT, 'courses'), epId);
        const lesson = (epDir && fs.existsSync(epDir)) ? safeReadJson(path.join(epDir, 'lesson.json')) : null;
        const assetPairs = [
          [path.join(PLATFORM_ASSETS_ROOT, 'office', 'scene', 'office.jpg'), path.join(PUBLIC_E24_ROOT, 'assets', 'office.jpg')],
          [path.join(PLATFORM_ASSETS_ROOT, 'portraits', 'portrait-chen.jpg'), path.join(PUBLIC_E24_ROOT, 'assets', 'portrait-chen.jpg')],
          [path.join(PLATFORM_ASSETS_ROOT, 'portraits', 'portrait-tang.jpg'), path.join(PUBLIC_E24_ROOT, 'assets', 'portrait-tang.jpg')],
        ];
        const missingAssets = assetPairs.filter(([p1, p2]) => !fs.existsSync(p1) && !fs.existsSync(p2));
        const platformVoiceDir = path.join(PLATFORM_ASSETS_ROOT, 'voice');
        const e24VoiceDir = path.join(PUBLIC_E24_ROOT, 'voice');
        const voiceDir = fs.existsSync(platformVoiceDir) ? platformVoiceDir : e24VoiceDir;
        const audioCount = fs.existsSync(voiceDir)
          ? fs.readdirSync(voiceDir).filter((f) => f.endsWith('.wav')).length
          : 0;

        const report = await dbEnvAdapter.runEnvCheck({
          courseId,
          epId,
          episodeTitle: ag14Manifest?.meta?.storyTitle || ag14Manifest?.meta?.title || lesson?.storyTitle || lesson?.title || epId,
          assetsOk: missingAssets.length === 0 && Boolean(ag14Manifest || (epDir && fs.existsSync(epDir))),
          missingAssetsCount: missingAssets.length,
          audioCount,
          localServiceOk: true,
          aiConfigured,
        });
        return sendJson(res, 200, report);
      }

      return sendJson(res, 404, { error: `Unknown course: ${courseId}` });
    }
  }

  return sendJson(res, 404, { error: `Unknown API route: ${pathname}` });
}

// ============================================================================
// AG14-B 实验环境管理中心服务端持久化与 REST API（回环本地 JSON，零实库触碰）
// ============================================================================

const ENV_CENTER_FORBIDDEN_RE = /(api[_-]?key|secret|access[_-]?token|password|passwd|credential|student[_-]?id|student[_-]?name|id[_-]?card|phone|mobile|score|grade)/i;

function stripSensitiveFields(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => stripSensitiveFields(item, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (ENV_CENTER_FORBIDDEN_RE.test(k)) continue;
    out[k] = stripSensitiveFields(v, depth + 1);
  }
  return out;
}

function resolveDefaultDataDir(explicitDir) {
  if (explicitDir && typeof explicitDir === 'string' && explicitDir.trim()) {
    return path.resolve(explicitDir.trim());
  }
  if (process.env.XINGHUO_DATA_DIR && process.env.XINGHUO_DATA_DIR.trim()) {
    return path.resolve(process.env.XINGHUO_DATA_DIR.trim());
  }
  const base = process.env.LOCALAPPDATA || os.homedir();
  return path.join(base, 'XinghuoPlatform');
}

function getCourseEnvAdapter(courseId) {
  if (courseId === 'db-principles') return dbEnvAdapter;
  if (courseId === PYTHON_SAMPLE_COURSE.id) return pythonSampleAdapter;
  return null;
}

function envScopeKey(courseId, episodeId) {
  return `${String(courseId || 'default')}::${String(episodeId || 'default')}`;
}

function parseJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('请求体过大。'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolve({});
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(new Error('请求体必须为 JSON 对象。'));
        }
        resolve(parsed);
      } catch (_) {
        reject(new Error('JSON 格式错误。'));
      }
    });
    req.on('error', reject);
  });
}

function createEnvCenterStore(dataDir) {
  const resolvedDir = resolveDefaultDataDir(dataDir);
  const storePath = path.join(resolvedDir, 'env-center-store.json');

  const data = {
    schemaVersion: 1,
    experiments: [],
    activeByScope: {},
    preferences: { ...DEFAULT_ENV_PREFERENCES, realResourceDeletionEnabled: false },
    updatedAt: null,
  };

  function load() {
    try {
      if (!fs.existsSync(storePath)) return;
      const raw = fs.readFileSync(storePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.experiments)) data.experiments = parsed.experiments;
        if (parsed.activeByScope && typeof parsed.activeByScope === 'object') data.activeByScope = parsed.activeByScope;
        if (parsed.preferences && typeof parsed.preferences === 'object') {
          data.preferences = {
            ...DEFAULT_ENV_PREFERENCES,
            ...parsed.preferences,
            realResourceDeletionEnabled: false,
          };
        }
        data.updatedAt = parsed.updatedAt || null;
      }
    } catch (_) {
      // 损坏或不可读时保留默认空状态，不阻塞启动
    }
  }

  function save() {
    data.updatedAt = new Date().toISOString();
    data.preferences.realResourceDeletionEnabled = false;
    fs.mkdirSync(resolvedDir, { recursive: true });
    const tmpPath = `${storePath}.tmp.${process.pid}.${Date.now()}`;
    const payload = JSON.stringify(stripSensitiveFields(data), null, 2);
    fs.writeFileSync(tmpPath, payload, 'utf8');
    fs.renameSync(tmpPath, storePath);
  }

  load();

  return {
    dataDir: resolvedDir,
    storePath,
    data,
    save,
  };
}

async function handleEnvCenterApi(req, res, urlObj, store) {
  const pathname = decodeURIComponent(urlObj.pathname);
  const method = req.method.toUpperCase();

  // 1. GET /api/env-center/capabilities
  if (pathname === '/api/env-center/capabilities' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      version: '1.0.0',
      realDeleteEnabled: REAL_DELETE_ENABLED,
      persistence: {
        kind: 'local-json',
        restoresAcrossRestart: true,
      },
      schoolReservation: {
        deploymentMode: 'local-loopback-only',
        schoolServerDeployed: false,
        fields: ['teacherId', 'classId', 'courseId', 'experimentOwner', 'tenantScope'],
        honestNotice: '当前运行于教师机本机回环模式；学校内网服务器、多教师多班级与统一身份接口已预留，暂未接入校内服务端。',
      },
    });
  }

  // 2. GET /api/env-center/preferences
  if (pathname === '/api/env-center/preferences' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      preferences: { ...store.data.preferences, realResourceDeletionEnabled: false },
    });
  }

  // 3. PATCH / PUT /api/env-center/preferences
  if (pathname === '/api/env-center/preferences' && (method === 'PATCH' || method === 'PUT')) {
    const body = stripSensitiveFields(await parseJsonBody(req));
    store.data.preferences = {
      ...DEFAULT_ENV_PREFERENCES,
      ...store.data.preferences,
      ...body,
      realResourceDeletionEnabled: false,
      updatedAt: new Date().toISOString(),
    };
    store.save();
    return sendJson(res, 200, {
      ok: true,
      preferences: store.data.preferences,
    });
  }

  // 4. GET /api/env-center/experiments
  if (pathname === '/api/env-center/experiments' && method === 'GET') {
    const courseId = urlObj.searchParams.get('courseId') || '';
    const episodeId = urlObj.searchParams.get('episodeId') || '';
    const includeArchived = urlObj.searchParams.get('includeArchived') === '1';
    const includeHidden = urlObj.searchParams.get('includeHidden') === '1';

    const list = store.data.experiments.filter((exp) => {
      if (courseId && exp.courseId !== courseId) return false;
      if (episodeId && exp.episodeId !== episodeId) return false;
      if (!includeArchived && exp.archived) return false;
      if (!includeHidden && exp.hidden) return false;
      return true;
    });

    const scope = courseId && episodeId ? envScopeKey(courseId, episodeId) : null;
    const activeExperimentId = scope ? (store.data.activeByScope[scope] || null) : null;

    return sendJson(res, 200, {
      ok: true,
      activeExperimentId,
      activeByScope: store.data.activeByScope,
      experiments: list,
      preferences: { ...store.data.preferences, realResourceDeletionEnabled: false },
      realDeleteEnabled: REAL_DELETE_ENABLED,
    });
  }

  // 5. POST /api/env-center/experiments
  if (pathname === '/api/env-center/experiments' && method === 'POST') {
    const body = stripSensitiveFields(await parseJsonBody(req));
    const nowIso = new Date().toISOString();
    const courseId = String(body.courseId || 'default-course');
    const episodeId = String(body.episodeId || 'default-episode');
    const scope = envScopeKey(courseId, episodeId);
    const adapter = getCourseEnvAdapter(courseId);
    const mode = String(body.mode || store.data.preferences.defaultEnvMode || adapter?.defaultRunMode || 'simulation');

    const expId = typeof body.id === 'string' && body.id.trim()
      ? body.id.trim()
      : mode === 'real' ? crypto.randomUUID()
        : `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    if (store.data.experiments.some(e => e.id === expId)) {
      return sendJson(res, 409, {ok:false, message:'实验编号已存在，请选择继续授课或新建独立实验。'});
    }
    if (!belongsToExperiment({id:expId, courseId, episodeId, mode}, body.simSnapshot)) {
      return sendJson(res, 409, {ok:false, message:'快照与实验环境不匹配。'});
    }
    let previousExperiment = null;
    const prevId = store.data.activeByScope[scope];
    if (body.autoSaveCurrent !== false && prevId) {
      const prev = store.data.experiments.find((e) => e.id === prevId);
      if (prev) {
        if (prev.status === EXP_STATUS.ACTIVE) prev.status = EXP_STATUS.PRESERVED;
        prev.updatedAt = nowIso;
        previousExperiment = { ...prev };
      }
    }

    const existingSpaces = store.data.experiments
      .filter((e) => e.courseId === courseId && e.workspace?.spaceId)
      .map((e) => e.workspace.spaceId);

    const workspace = body.workspace && typeof body.workspace === 'object'
      ? body.workspace
      : (adapter && typeof adapter.createWorkspaceDescriptor === 'function'
        ? adapter.createWorkspaceDescriptor({ mode, courseId, episodeId, experimentId: expId, existingSpaces })
        : {
            spaceId: `${mode}_${expId}`,
            displayLabel: mode === 'real' ? '真实环境' : '教学模拟',
            ownership: mode === 'simulation' ? 'simulation' : 'platform_created',
            readOnly: false,
            protected: false,
            protectionReason: '',
            resources: [],
            technicalDetails: { mode },
          });

    const record = {
      id: expId,
      courseId,
      episodeId,
      courseTitle: body.courseTitle || adapter?.getUiMeta?.().courseDisplayName || courseId,
      episodeTitle: body.episodeTitle || episodeId,
      name: String(body.name || `${nowIso.slice(0, 16).replace('T', ' ')} · ${body.episodeTitle || episodeId}`).trim(),
      autoNamed: Boolean(body.autoNamed),
      mode,
      modeLabel: body.modeLabel || adapter?.getUiMeta?.().modeLabels?.[mode] || (mode === 'real' ? '真实环境' : '教学模拟'),
      status: EXP_STATUS.ACTIVE,
      important: Boolean(body.important),
      archived: false,
      hidden: false,
      createdAt: body.createdAt || nowIso,
      updatedAt: nowIso,
      lastAccessedAt: nowIso,
      progress: {
        actIndex: 0,
        actTitle: '',
        percent: 0,
        completedSteps: [],
        elapsedSeconds: 0,
        ...(body.progress && typeof body.progress === 'object' ? body.progress : {}),
      },
      workspace,
      simSnapshot: mode === 'simulation' ? (body.simSnapshot ?? null) : null,
      reservation: createSchoolReservationFields({
        ...(body.reservation && typeof body.reservation === 'object' ? body.reservation : {}),
        courseId,
      }),
    };

    store.data.experiments.unshift(record);
    store.data.activeByScope[scope] = record.id;
    store.save();

    return sendJson(res, 201, {
      ok: true,
      experiment: record,
      previousExperiment,
    });
  }

  // 6. POST /api/env-center/cleanup-plan
  if (pathname === '/api/env-center/cleanup-plan' && method === 'POST') {
    const body = await parseJsonBody(req);
    const targetIds = Array.isArray(body.experimentIds) && body.experimentIds.length > 0
      ? new Set(body.experimentIds.map(String))
      : null;

    const scoped = store.data.experiments.filter((exp) => {
      if (targetIds && !targetIds.has(exp.id)) return false;
      if (body.courseId && exp.courseId !== body.courseId) return false;
      if (body.episodeId && exp.episodeId !== body.episodeId) return false;
      return true;
    });

    const activeIds = Object.values(store.data.activeByScope).filter(Boolean);
    const courseId = body.courseId || scoped[0]?.courseId || 'db-principles';
    const adapter = getCourseEnvAdapter(courseId);
    const plan = adapter && typeof adapter.evaluateCleanupPlan === 'function'
      ? adapter.evaluateCleanupPlan(scoped, { allExperiments: store.data.experiments, activeExperimentIds: activeIds })
      : evaluateDefaultCleanupPlan(scoped, { allExperiments: store.data.experiments, activeExperimentIds: activeIds });

    plan.realDeleteEnabled = REAL_DELETE_ENABLED;
    if (plan.categories?.real) {
      plan.categories.real.executable = false;
      plan.categories.real.locked = true;
    }

    return sendJson(res, 200, { ok: true, plan });
  }

  // 7. POST /api/env-center/cleanup-execute
  if (pathname === '/api/env-center/cleanup-execute' && method === 'POST') {
    const body = await parseJsonBody(req);
    const action = String(body.action || '');
    const experimentIds = Array.isArray(body.experimentIds) ? body.experimentIds.map(String) : [];

    // 硬红线：真实资源删除永久锁定关闭，任何绕过尝试均返回 403
    if (action !== 'clear_sim_data' && action !== 'hide_history') {
      return sendJson(res, 403, {
        ok: false,
        errorCode: 'REAL_DELETE_LOCKED',
        message: '真实实验资源删除功能默认已关闭，仅支持清理教学模拟数据或隐藏历史显示记录。',
        affectedIds: [],
      });
    }

    if (!body.confirmed) {
      return sendJson(res, 400, {
        ok: false,
        errorCode: 'CONFIRMATION_REQUIRED',
        message: '请先确认清理操作后再执行。',
        affectedIds: [],
      });
    }

    const activeSet = new Set(Object.values(store.data.activeByScope).filter(Boolean));
    const affectedIds = [];
    const skipped = [];
    const nowIso = new Date().toISOString();

    for (const id of experimentIds) {
      const exp = store.data.experiments.find((e) => e.id === id);
      if (!exp) continue;
      if (activeSet.has(exp.id) || exp.status === EXP_STATUS.ACTIVE) {
        skipped.push({ id: exp.id, reason: '当前正在使用该实验，已跳过。' });
        continue;
      }
      if (action === 'clear_sim_data') {
        if (exp.mode !== 'simulation') {
          skipped.push({ id: exp.id, reason: '非教学模拟实验，禁止在此清理。' });
          continue;
        }
        exp.simSnapshot = null;
        exp.updatedAt = nowIso;
        affectedIds.push(exp.id);
      } else if (action === 'hide_history') {
        if (exp.important) {
          skipped.push({ id: exp.id, reason: '已标记为重要实验，取消重要标记后才可隐藏。' });
          continue;
        }
        exp.hidden = true;
        exp.updatedAt = nowIso;
        affectedIds.push(exp.id);
      }
    }

    store.save();
    return sendJson(res, 200, {
      ok: true,
      action,
      affectedIds,
      skipped,
      message: action === 'clear_sim_data'
        ? `已清除 ${affectedIds.length} 条教学模拟数据（未触碰任何真实资源）。`
        : `已隐藏 ${affectedIds.length} 条历史显示记录（真实数据完整保留）。`,
    });
  }

  // 8. /api/env-center/experiments/:id(/(continue|restart))?
  const itemMatch = pathname.match(/^\/api\/env-center\/experiments\/([^/]+)(?:\/(continue|restart))?$/);
  if (itemMatch) {
    const expId = decodeURIComponent(itemMatch[1]);
    const subAction = itemMatch[2] || null;
    const target = store.data.experiments.find((e) => e.id === expId);

    if (!target) {
      return sendJson(res, 404, { ok: false, error: '未找到指定的实验记录。' });
    }

    if (!subAction && method === 'GET') {
      return sendJson(res, 200, { ok: true, experiment: target });
    }

    if (!subAction && method === 'PATCH') {
      const body = stripSensitiveFields(await parseJsonBody(req));
      if ((body.mode !== undefined && body.mode !== target.mode) || !belongsToExperiment(target, body.simSnapshot)) {
        return sendJson(res, 409, {ok:false, message:'实验模式或快照归属不匹配，请新建独立实验。'});
      }
      const allowedFields = [
        'name', 'autoNamed', 'modeLabel', 'status',
        'important', 'archived', 'hidden', 'lastAccessedAt',
        'progress', 'workspace', 'simSnapshot', 'reservation',
      ];
      for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(body, field)) {
          if (field === 'progress' && body.progress && typeof body.progress === 'object') {
            target.progress = { ...(target.progress || {}), ...body.progress };
          } else if (field === 'workspace' && body.workspace && typeof body.workspace === 'object') {
            target.workspace = { ...(target.workspace || {}), ...body.workspace };
          } else {
            target[field] = body[field];
          }
        }
      }
      target.updatedAt = new Date().toISOString();
      store.save();
      return sendJson(res, 200, { ok: true, experiment: target });
    }

    if (subAction === 'continue' && method === 'POST') {
      const body = await parseJsonBody(req);
      const nowIso = new Date().toISOString();
      const scope = envScopeKey(target.courseId, target.episodeId);
      const prevId = store.data.activeByScope[scope];
      let previousExperiment = null;

      if (body.autoSaveCurrent !== false && prevId && prevId !== target.id) {
        const prev = store.data.experiments.find((e) => e.id === prevId);
        if (prev) {
          if (prev.status === EXP_STATUS.ACTIVE) prev.status = EXP_STATUS.PRESERVED;
          prev.updatedAt = nowIso;
          previousExperiment = { ...prev };
        }
      }

      target.status = EXP_STATUS.ACTIVE;
      target.archived = false;
      target.hidden = false;
      target.lastAccessedAt = nowIso;
      target.updatedAt = nowIso;
      store.data.activeByScope[scope] = target.id;
      store.save();

      return sendJson(res, 200, {
        ok: true,
        experiment: target,
        previousExperiment,
      });
    }

    if (subAction === 'restart' && method === 'POST') {
      const body = await parseJsonBody(req);
      const kind = String(body.kind || 'story-only');
      const nowIso = new Date().toISOString();

      if (kind === 'story-only') {
        target.progress = {
          ...(target.progress || {}),
          actIndex: 0,
          actTitle: '',
          percent: 0,
        };
        target.updatedAt = nowIso;
        store.save();
        return sendJson(res, 200, {
          ok: true,
          kind,
          preservesLabData: true,
          experiment: target,
        });
      }

      return sendJson(res, 400, { ok: false, error: `不支持的重开类型：${kind}` });
    }
  }

  return sendJson(res, 404, { ok: false, error: `Unknown env-center route: ${pathname}` });
}

export function createAg11Server(options = {}) {
  const lesson = createAppServer({qa:options.qa || process.argv.includes('--qa'),fixture:options.fixture,sql:options.sql});
  const envStore = createEnvCenterStore(options.dataDir);
  const saveStore = createSaveStore(envStore.dataDir);
  const serverCtx = {
    dbAdapter: options.dbAdapter || null,
    dbAdapterOptions: options.dbAdapterOptions || null,
    liveExecutor: options.liveExecutor || null,
    _customDbAdapterPromise: null,
  };
  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host;
      if(!['127.0.0.1:'+req.socket.localPort, 'localhost:'+req.socket.localPort].includes(host)) return sendJson(res,403,{});
      const origin='http://'+host;
      const urlObj=new URL(req.url,origin);
      if(urlObj.origin!==origin || (req.headers.origin && req.headers.origin!==origin))return sendJson(res,403,{});
      res.setHeader('X-Frame-Options','SAMEORIGIN');
      if(urlObj.pathname.startsWith('/runtime/e24/api/')){
        req.url=urlObj.pathname.slice('/runtime/e24'.length)+urlObj.search;
        lesson.server.emit('request',req,res);
        return;
      }
      const pathname = decodeURIComponent(urlObj.pathname);
      if (pathname === '/api/classroom-saves') return saveStore.handle(req, res, parseJsonBody, sendJson);

      // AG14-B 实验环境管理中心 API（允许 GET/HEAD/POST/PATCH/PUT，严禁 DELETE）
      if (pathname.startsWith('/api/env-center/')) {
        if (!['GET', 'HEAD', 'POST', 'PATCH', 'PUT'].includes(req.method)) {
          return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
        }
        await handleEnvCenterApi(req, res, urlObj, envStore);
        return;
      }

      const allowedPostPaths = new Set([
        '/api/platform/ai/chat',
        '/api/platform/audio/tts',
        '/api/platform/db/check',
        '/api/platform/db/execute',
        '/api/platform/db/files',
      ]);
      if (req.method !== 'GET' && req.method !== 'HEAD' && !(req.method === 'POST' && allowedPostPaths.has(pathname))) {
        return sendJson(res, 405, { error: 'Method Not Allowed (controlled platform server)' });
      }

      if (pathname === '/favicon.ico') {
        const sparkIcon = path.join(PUBLIC_E24_ROOT, 'assets', 'spark.svg');
        if (fs.existsSync(sparkIcon)) {
          return serveStaticFile(res, sparkIcon);
        }
        res.writeHead(204);
        res.end();
        return;
      }

      if (pathname.startsWith('/api/')) {
        await handleApi(req, res, urlObj, serverCtx);
        return;
      }

      // /runtime/e24/* -> 只读映射 public/e24/*，HTML 动态注入 ag11-e24-injected.js
      if (pathname === '/runtime/e24' || pathname.startsWith('/runtime/e24/')) {
        const rel = pathname.replace(/^\/runtime\/e24\/?/, '') || 'index.html';
        if(!/^[\w.-]+\.(?:js|css|html)$/.test(rel) && !/^(?:assets|voice|opening|living|shoulder)\/[\w./-]+\.(?:js|png|jpg|webp|svg|wav|mp3|woff2)$/.test(rel))return sendJson(res,404,{});
        const target = safeResolveUnder(PUBLIC_E24_ROOT, rel);
        const isMainHtml = rel === 'index.html' || rel === '';
        return serveStaticFile(res, target, { injectE24Script: isMainHtml });
      }

      // /assets/e24/* -> 只读映射 public/e24/assets/ 与 public/e24/voice/
      if (pathname.startsWith('/assets/e24/')) {
        const sub = pathname.slice('/assets/e24/'.length);
        let target = null;
        if (sub.startsWith('voice/')) {
          target = safeResolveUnder(path.join(PUBLIC_E24_ROOT, 'voice'), sub.slice('voice/'.length));
        } else if (sub.startsWith('opening/')) {
          target = safeResolveUnder(path.join(PUBLIC_E24_ROOT, 'opening', 'assets'), sub.slice('opening/'.length));
        } else if (sub.startsWith('assets/')) {
          target = safeResolveUnder(path.join(PUBLIC_E24_ROOT, 'assets'), sub.slice('assets/'.length));
        } else {
          target = safeResolveUnder(path.join(PUBLIC_E24_ROOT, 'assets'), sub);
        }
        return serveStaticFile(res, target);
      }

      // /assets/ag10/* -> 优先匹配自包含平台资产 public/platform/assets/keyframes/，兼容回退 work/antigravity/ag10-swarm/art/generated/
      if (pathname.startsWith('/assets/ag10/')) {
        const sub = pathname.slice('/assets/ag10/'.length).replace(/^generated\//, '');
        let target = safeResolveUnder(path.join(PLATFORM_ASSETS_ROOT, 'keyframes'), sub);
        if (!target || !fs.existsSync(target)) {
          target = safeResolveUnder(path.join(AG10_ROOT, 'art', 'generated'), sub);
        }
        if (!target || !fs.existsSync(target)) {
          const fallback = safeResolveUnder(path.join(AG10_ROOT, 'art'), sub);
          if (fallback && /\.(png|jpe?g|webp|svg|gif)$/i.test(fallback) && fs.existsSync(fallback)) {
            target = fallback;
          }
        }
        return serveStaticFile(res, target);
      }

      // /shared/* -> public/platform/shared/
      if (pathname.startsWith('/shared/')) {
        const target = safeResolveUnder(SHARED_ROOT, pathname.slice('/shared/'.length));
        return serveStaticFile(res, target);
      }

      // /classroom/* -> public/platform/classroom/
      if (pathname.startsWith('/classroom/')) {
        const target = safeResolveUnder(CLASSROOM_ROOT, pathname.slice('/classroom/'.length));
        return serveStaticFile(res, target);
      }

      // /plugins/* -> public/platform/plugins/
      if (pathname.startsWith('/plugins/')) {
        const sub = pathname.slice('/plugins/'.length);
        if (/(?:^|\/)verify\.mjs$/i.test(sub)) return sendJson(res, 403, { error: 'Forbidden' });
        const target = safeResolveUnder(PLUGINS_ROOT, sub);
        return serveStaticFile(res, target);
      }

      // /courses/* -> public/platform/courses/（仅放行运行所需脚本/清单/静态资源，隔离测试脚本与教师文件）
      if (pathname.startsWith('/courses/')) {
        const sub = pathname.slice('/courses/'.length);
        if (/(?:^|\/)verify\.mjs$/i.test(sub) || isTeacherOnlyPath(sub)) {
          return sendJson(res, 403, { error: 'Forbidden' });
        }
        const target = safeResolveUnder(COURSES_ROOT, sub);
        return serveStaticFile(res, target);
      }

      // /assets/platform/* -> public/platform/assets/
      if (pathname.startsWith('/assets/platform/')) {
        const target = safeResolveUnder(PLATFORM_ASSETS_ROOT, pathname.slice('/assets/platform/'.length));
        return serveStaticFile(res, target);
      }

      // /assets/* -> 优先匹配 public/platform/assets/（如 /assets/office/*、/assets/shoulder/*、/assets/portraits/*、/assets/voice/*），再回退 public/platform/web/assets/
      if (pathname.startsWith('/assets/')) {
        const sub = pathname.slice('/assets/'.length);
        const platformAsset = safeResolveUnder(PLATFORM_ASSETS_ROOT, sub);
        if (platformAsset && fs.existsSync(platformAsset) && fs.statSync(platformAsset).isFile()) {
          return serveStaticFile(res, platformAsset);
        }
      }

      // /core/* -> ag11-platform/core/
      if (pathname.startsWith('/core/')) {
        const target = safeResolveUnder(CORE_ROOT, pathname.slice('/core/'.length));
        return serveStaticFile(res, target);
      }

      // /adapters/* -> ag11-platform/adapters/
      if (pathname.startsWith('/adapters/')) {
        const target = safeResolveUnder(ADAPTERS_ROOT, pathname.slice('/adapters/'.length));
        return serveStaticFile(res, target);
      }

      // /design/* -> ag11-platform/design/
      if (pathname.startsWith('/design/')) {
        const target = safeResolveUnder(DESIGN_ROOT, pathname.slice('/design/'.length));
        return serveStaticFile(res, target);
      }

      // 主界面托管：ag11-platform/web/
      const webRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const webTarget = safeResolveUnder(WEB_ROOT, webRel);
      if (webTarget && fs.existsSync(webTarget)) {
        return serveStaticFile(res, webTarget);
      }

      // SPA 路由回退（仅对无扩展名路径）
      if (!path.extname(webRel)) {
        const fallbackIndex = path.join(WEB_ROOT, 'index.html');
        if (fs.existsSync(fallbackIndex)) {
          return serveStaticFile(res, fallbackIndex);
        }
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    } catch (err) {
      sendJson(res, 500, { error: 'Internal Server Error', message: err?.message || String(err) });
    }
  });
  server.envStore = envStore;
  server.on('close', saveStore.close);
  return server;
}

function parseServerCli(argv) {
  let port = 4326;
  let dataDir = null;
  let fixture = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      port = Number(argv[++i]) || 4326;
    } else if (arg.startsWith('--port=')) {
      port = Number(arg.slice(7)) || 4326;
    } else if (arg === '--data-dir' && argv[i + 1]) {
      dataDir = argv[++i];
    } else if (arg.startsWith('--data-dir=')) {
      dataDir = arg.slice(11);
    } else if (arg === '--fixture' && argv[i + 1]) {
      fixture = argv[++i];
    } else if (arg.startsWith('--fixture=')) {
      fixture = arg.slice(10);
    }
  }
  return { port, dataDir, fixture };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const { port, dataDir, fixture } = parseServerCli(process.argv.slice(2));
  const server = createAg11Server({ dataDir, fixture });
  const url = 'http://127.0.0.1:'+port+'/';
  function launch(){
    console.log('星火数科 · 课程大厅 '+url);
    if(process.argv.includes('--open')){
      const child=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,detached:true,stdio:'ignore'});
      child.unref();
    }
  }
  server.on('error',async err=>{
    if(err.code==='EADDRINUSE'){
      const health=await fetch(url+'api/health',{redirect:'error',signal:AbortSignal.timeout(1500)}).then(r=>r.json()).catch(()=>null);
      if(health?.service==='ag11-platform' && health.mode==='teacher-local' && health.classroomSaveVersion===1)return launch();
    }
    console.error('课程大厅启动失败，请检查本机端口 '+port,err.code);
    process.exitCode=1;
  });
  server.listen(port,'127.0.0.1',launch);
}
