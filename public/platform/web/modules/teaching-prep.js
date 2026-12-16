/**
 * AG11 全平台公共《教学准备》模块
 * 四个一级入口：教学资料 / 学生资料 / 实验环境管理 / 课堂预演
 * 全量数据由服务端接口、实验环境管理中心（env-center）与课程插件配置驱动，不含任何学科硬编码。
 */

import { envCenter } from '/core/env-center.js';
import { mountEnvCenterUI } from './env-center-ui.js';

const VALID_TABS = ['materials', 'student', 'env', 'rehearsal'];

const TAB_META = [
  { id: 'materials', label: '教学资料', icon: '📘' },
  { id: 'student', label: '学生资料', icon: '🎒' },
  { id: 'env', label: '实验环境管理', icon: '🧪' },
  { id: 'rehearsal', label: '课堂预演', icon: '🎬' },
];

/** 转义 HTML，防止 XSS */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 清洗技术堆栈、本地路径与晦涩报错，保证教师侧只看到通俗自然语言 */
function sanitizeTeacherText(raw, fallback = '') {
  if (raw == null) return fallback;
  let text = String(raw).trim();
  if (!text) return fallback;

  // 剔除堆栈跟踪行
  text = text
    .split(/\r?\n/)
    .filter((line) => !/^\s*at\s+.+\(.+\)/.test(line) && !/^\s*Error:\s*/i.test(line))
    .join(' ')
    .trim();

  // 替换本地绝对路径（Windows / POSIX）
  text = text
    .replace(/[A-Za-z]:\\[^\s"'`<>|]+/g, '本机资料目录')
    .replace(/\/(?:Users|home|var|etc|opt|usr)\/[^\s"'`<>|]+/g, '本机资料目录')
    .replace(/\b(?:ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EACCES|ENOENT|ERR_[A-Z0-9_]+)\b/g, '连接或读取未就绪');

  return text || fallback;
}

/** 轻量安全的行内 Markdown 渲染 */
function renderInlineMarkdown(text) {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return html;
}

/** 轻量安全 Markdown 转 HTML（支持标题、列表、表格、代码块、引用） */
function renderMarkdown(mdText) {
  const lines = String(mdText ?? '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inCode = false;
  let codeLines = [];
  let inUl = false;
  let inOl = false;
  let tableBuffer = [];

  const flushLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const flushTable = () => {
    if (tableBuffer.length === 0) return;
    const rows = tableBuffer
      .map((line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()));
    if (rows.length >= 2 && rows[1].every((c) => /^:?-{2,}:?$/.test(c))) {
      const head = rows[0].map((c) => `<th>${renderInlineMarkdown(c)}</th>`).join('');
      const body = rows
        .slice(2)
        .map((r) => `<tr>${r.map((c) => `<td>${renderInlineMarkdown(c)}</td>`).join('')}</tr>`)
        .join('');
      out.push(`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
    } else {
      rows.forEach((r) => out.push(`<p>${renderInlineMarkdown(r.join(' | '))}</p>`));
    }
    tableBuffer = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (/^\s*```/.test(line)) {
      flushLists();
      flushTable();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
        codeLines = [];
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (/^\s*\|.+\|\s*$/.test(line)) {
      flushLists();
      tableBuffer.push(line);
      continue;
    }
    flushTable();

    const trimmed = line.trim();
    if (!trimmed) {
      flushLists();
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushLists();
      const level = heading[1].length;
      out.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      flushLists();
      out.push(`<blockquote>${renderInlineMarkdown(trimmed.replace(/^>\s?/, ''))}</blockquote>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul>');
        inUl = true;
      }
      out.push(`<li>${renderInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol>');
        inOl = true;
      }
      out.push(`<li>${renderInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    flushLists();
    out.push(`<p>${renderInlineMarkdown(trimmed)}</p>`);
  }

  if (inCode) {
    out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  flushLists();
  flushTable();

  return out.join('\n');
}

/** 将 Markdown 文档拆分为分节结构，避免一次性铺开整屏长文 */
function splitMarkdownIntoSections(mdText, fallbackTitle = '资料正文') {
  const normalized = String(mdText ?? '').replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [{ id: 'sec-0', title: fallbackTitle, content: '当前资料暂无文本内容。' }];
  }

  const lines = normalized.split('\n');
  const sections = [];
  let current = null;
  let inCode = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
    }
    const match = !inCode ? line.match(/^#{1,2}\s+(.+)$/) : null;
    if (match) {
      if (current && (current.lines.length > 0 || current.title)) {
        sections.push({
          id: `sec-${sections.length}`,
          title: current.title,
          content: current.lines.join('\n').trim(),
        });
      }
      current = { title: match[1].trim(), lines: [] };
    } else {
      if (!current) {
        current = { title: '概览与导读', lines: [] };
      }
      current.lines.push(line);
    }
  }

  if (current) {
    const content = current.lines.join('\n').trim();
    if (content || sections.length === 0) {
      sections.push({
        id: `sec-${sections.length}`,
        title: current.title || fallbackTitle,
        content: content || '本节暂无补充说明。',
      });
    }
  }

  return sections.filter((s) => s.title || s.content);
}

/** 将结构化 JSON 文档转换为易读的 Markdown 文本 */
function formatStructuredContent(rawText, doc) {
  const trimmed = String(rawText ?? '').trim();
  const isJson =
    (doc.format && String(doc.format).toLowerCase() === 'json') ||
    (doc.path && /\.json$/i.test(doc.path)) ||
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'));

  if (!isJson) return rawText;

  try {
    const parsed = JSON.parse(trimmed);
    const lines = [];
    const pushObj = (obj, depth = 2) => {
      if (Array.isArray(obj)) {
        obj.forEach((item, idx) => {
          if (item && typeof item === 'object') {
            const heading = item.title || item.name || item.label || `条目 ${idx + 1}`;
            lines.push(`${'#'.repeat(Math.min(depth, 3))} ${heading}`);
            Object.entries(item).forEach(([k, v]) => {
              if (k === 'title' || k === 'name' || k === 'label') return;
              if (Array.isArray(v)) {
                lines.push(`- **${k}**：${v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join('；')}`);
              } else if (v != null && typeof v !== 'object') {
                lines.push(`- **${k}**：${String(v)}`);
              }
            });
          } else {
            lines.push(`- ${String(item)}`);
          }
        });
      } else if (obj && typeof obj === 'object') {
        Object.entries(obj).forEach(([k, v]) => {
          if (v == null) return;
          if (Array.isArray(v)) {
            lines.push(`${'#'.repeat(Math.min(depth, 3))} ${k}`);
            pushObj(v, depth + 1);
          } else if (typeof v === 'object') {
            lines.push(`${'#'.repeat(Math.min(depth, 3))} ${k}`);
            pushObj(v, depth + 1);
          } else {
            lines.push(`- **${k}**：${String(v)}`);
          }
        });
      }
    };
    pushObj(parsed, 2);
    return lines.join('\n') || rawText;
  } catch {
    return rawText;
  }
}

const GROUP_LABELS = {
  'teacher-docs': '教师教案与讲义',
  'teacher-lab': '教师实验指导',
  'student-docs': '学生手册与记录',
  'student-lab': '学生练习脚本',
  'lab': '实验材料',
  'overview': '课次概览',
};

/** 格式化文件体积 */
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** 格式化 ISO 时间或本地时间 */
function formatCheckedTime(rawTime) {
  if (!rawTime) return new Date().toLocaleTimeString('zh-CN', { hour12: false });
  const d = new Date(rawTime);
  if (Number.isNaN(d.getTime())) return String(rawTime);
  return d.toLocaleTimeString('zh-CN', { hour12: false });
}

/** 根据 teacher bundle 里的结构化元数据生成本课目标与剧情对应摘要 */
function buildSyntheticOverviewDoc(bundle) {
  if (!bundle || typeof bundle !== 'object') return null;
  const lines = [];
  const lesson = bundle.lesson || {};
  const objectives = bundle.objectives;
  const acts = Array.isArray(bundle.story?.acts) ? bundle.story.acts : [];
  const kps = Array.isArray(lesson.knowledgePoints) ? lesson.knowledgePoints : [];

  if (lesson.title || lesson.storyTitle) {
    lines.push(`# ${lesson.storyTitle || lesson.title}`);
    if (lesson.subtitle) lines.push(`> ${lesson.subtitle}`);
    if (lesson.durationMinutes) lines.push(`- **建议课时**：${lesson.durationMinutes} 分钟`);
  }

  if (objectives) {
    lines.push('## 教学目标');
    if (Array.isArray(objectives)) {
      objectives.forEach((item) => {
        lines.push(`- ${typeof item === 'string' ? item : item.text || item.title || item.description || JSON.stringify(item)}`);
      });
    } else if (typeof objectives === 'object') {
      const list = objectives.objectives || objectives.goals || objectives.items || [];
      if (Array.isArray(list) && list.length > 0) {
        list.forEach((item) => {
          lines.push(`- ${typeof item === 'string' ? item : item.text || item.title || item.description || ''}`);
        });
      } else {
        Object.entries(objectives).forEach(([k, v]) => {
          if (typeof v === 'string') lines.push(`- **${k}**：${v}`);
          else if (Array.isArray(v)) lines.push(`- **${k}**：${v.map((x) => (typeof x === 'string' ? x : x?.title || x?.text || '')).filter(Boolean).join('；')}`);
        });
      }
    }
  }

  if (kps.length > 0) {
    lines.push('## 核心知识点');
    kps.forEach((kp) => {
      lines.push(`- ${typeof kp === 'string' ? kp : kp.name || kp.title || ''}`);
    });
  }

  if (acts.length > 0) {
    lines.push('## 剧情与知识点对应关系');
    acts.forEach((act, idx) => {
      const title = act.title || act.name || `阶段 ${idx + 1}`;
      const summary = act.summary || act.goal || act.description || '';
      lines.push(`- **阶段 ${idx + 1} · ${title}**${summary ? `：${summary}` : ''}`);
    });
  }

  if (lines.length === 0) return null;
  return {
    id: '__synthetic_overview__',
    title: '教学目标与剧情对应总览',
    category: '课次概览',
    summary: '汇总本课教学目标、核心知识点与剧情阶段对应关系',
    path: '',
    downloadUrl: '',
    previewUrl: '',
    content: lines.join('\n\n'),
    format: '.md',
    size: 0,
    isCode: false,
    isHtml: false,
    isBinary: false,
    synthetic: true,
  };
}

/** 从 bundle 响应中标准化资料列表 */
function normalizeBundleItems(bundle, view) {
  if (!bundle || typeof bundle !== 'object') return [];
  const rawList =
    bundle.files ||
    bundle.items ||
    bundle.documents ||
    bundle.materials ||
    bundle.resources ||
    (view === 'student' ? bundle.studentFiles : bundle.teacherFiles) ||
    [];

  if (!Array.isArray(rawList)) return [];

  const STUDENT_BLOCKED_NAME_RE =
    /(?:script-map|reference\.json|counterexamples|teacher[-_]|teaching[-_]plan|runbook|handoff|internal[-_]|audit[-_]|answer[-_]key)/i;

  const docs = rawList
    .filter((item) => {
      if (!item || typeof item !== 'object') return false;
      // 学生视图前端防御性二次过滤，绝不展示教师专属或内部研发/复核文档
      if (view === 'student') {
        if (item.teacherOnly === true || item.internalOnly === true) return false;
        if (item.visibility === 'teacher' || item.role === 'teacher' || item.scope === 'teacher') {
          return false;
        }
        if (item.group === 'teacher-docs' || item.group === 'teacher-lab') {
          return false;
        }
        const checkTarget = `${item.path || ''} ${item.relPath || ''} ${item.name || ''} ${item.title || ''}`;
        if (STUDENT_BLOCKED_NAME_RE.test(checkTarget)) {
          return false;
        }
      }
      return true;
    })
    .map((item, index) => {
      const filePath = item.path || item.relPath || item.filePath || '';
      const ext = String(item.ext || item.format || '').toLowerCase();
      const groupKey = item.group || '';
      const isHtml = ext === '.html' || ext === '.htm' || /\.html?$/i.test(filePath);
      const isCode =
        !isHtml &&
        Boolean(item.isCode || /\.(sql|py|js|mjs|ts|sh|ps1|json|xml|yaml|yml|css)$/i.test(filePath || ext));
      const isBinary = Boolean(
        item.isBinary || /\.(pdf|zip|png|jpg|jpeg|webp|docx|xlsx|pptx)$/i.test(filePath || ext)
      );

      return {
        id: item.id || filePath || `doc-${index}`,
        title: item.title || item.label || item.name || `资料 ${index + 1}`,
        groupKey,
        category:
          item.category ||
          GROUP_LABELS[groupKey] ||
          item.typeLabel ||
          (view === 'student' ? '学生资料' : '教学资料'),
        summary: item.summary || item.description || '',
        path: filePath,
        downloadUrl: item.downloadUrl || '',
        previewUrl: item.previewUrl || '',
        content: typeof item.content === 'string' ? item.content : null,
        format: ext,
        size: item.size,
        isCode,
        isHtml,
        isBinary,
        synthetic: false,
      };
    });

  if (view === 'student') {
    // 学生资料区优先展示操作手册与任务文档，再展示练习脚本与附件
    docs.sort((a, b) => {
      const rank = (d) => (d.groupKey === 'student-docs' ? 0 : d.groupKey === 'student-lab' ? 1 : 2);
      return rank(a) - rank(b);
    });
  }

  if (view === 'teacher') {
    const overview = buildSyntheticOverviewDoc(bundle);
    if (overview) {
      docs.unshift(overview);
    }
  }

  return docs;
}

/** 标准化环境检测结果，确保教师侧通俗自然语言表达 */
function normalizeEnvResult(raw, course) {
  const fallbackRealLabel = course?.envLabels?.real || '真实实验环境';
  const fallbackSimLabel = course?.envLabels?.simulation || '模拟实验环境';

  if (!raw || typeof raw !== 'object') {
    return {
      status: 'warn',
      issueCount: 1,
      headline: '尚未完成环境检测',
      summary: '点击“重新检测”即可检查本课教学资源、动画语音与实验环境状态。',
      activeMode: 'simulation',
      realConnected: false,
      realLabel: fallbackRealLabel,
      simulationLabel: fallbackSimLabel,
      realBadge: '尚未连接',
      simulationBadge: '已就绪',
      realHint: `当前尚未连接${fallbackRealLabel}，可使用${fallbackSimLabel}完成教学与预演。`,
      simulationHint: `${fallbackSimLabel}已内置就绪，不依赖外部服务器，可随时安全授课与预演。`,
      checks: [],
      checkedAt: '',
    };
  }

  const runModes = Array.isArray(raw.runModes) ? raw.runModes : [];
  const simModeObj = runModes.find((m) => m.isSimulation) || null;
  const realModeObj = runModes.find((m) => !m.isSimulation) || null;

  const rawChecks = Array.isArray(raw.checks) ? raw.checks : Array.isArray(raw.items) ? raw.items : [];
  const checks = rawChecks.map((item, idx) => {
    const rawStatus = String(item.status || item.level || 'ready').toLowerCase();
    const status =
      rawStatus === 'ok' || rawStatus === 'pass' || rawStatus === 'ready'
        ? 'ok'
        : rawStatus === 'error' || rawStatus === 'fail' || rawStatus === 'blocked'
          ? 'error'
          : 'warn';

    const impactText =
      typeof item.affectsTeaching === 'boolean'
        ? item.affectsTeaching
          ? '可能影响部分环节，建议按下方方案处理或使用模拟环境'
          : '不影响正常授课'
        : sanitizeTeacherText(
            item.impact || item.affectsTeaching || (status === 'ok' ? '不影响正常授课' : '可切换模拟环境继续授课'),
            '不影响基本教学流程'
          );

    const solutionText = sanitizeTeacherText(
      item.actionHint || item.solution || item.suggestion || item.action || (status === 'ok' ? '无需额外操作' : '建议先使用模拟环境完成课堂演示'),
      '保持当前配置或使用模拟环境'
    );

    const canRehearseBool =
      typeof item.canContinueRehearsal === 'boolean'
        ? item.canContinueRehearsal
        : typeof item.canRehearse === 'boolean'
          ? item.canRehearse
          : true;

    const canRehearseText =
      canRehearseBool ? '可以继续课堂预演' : '建议先处理此项再预演';

    const detailParts = [item.summary, item.detail, item.message, item.description]
      .filter((p) => typeof p === 'string' && p.trim())
      .map((p) => sanitizeTeacherText(p));
    const uniqueParts = [...new Set(detailParts)];

    return {
      id: item.id || `check-${idx}`,
      name: sanitizeTeacherText(item.title || item.name || item.label, `检查项 ${idx + 1}`),
      status,
      statusLabel:
        status === 'ok' ? '已就绪' : status === 'error' ? '需处理' : '需留意',
      problem: uniqueParts.join(' ') || (status === 'ok' ? '当前状态正常。' : '当前项暂未连接外部环境。'),
      impact: impactText,
      solution: solutionText,
      canRehearse: canRehearseText,
    };
  });

  const issueCount =
    typeof raw.issueCount === 'number'
      ? raw.issueCount
      : checks.filter((c) => c.status !== 'ok').length;

  const realLabel = sanitizeTeacherText(
    realModeObj?.label || raw.modes?.real?.label || raw.envLabels?.real || fallbackRealLabel,
    fallbackRealLabel
  );
  const simulationLabel = sanitizeTeacherText(
    simModeObj?.label || raw.modes?.simulation?.label || raw.envLabels?.simulation || fallbackSimLabel,
    fallbackSimLabel
  );

  // 绝不伪造真实环境已连接
  const realConnected = Boolean(
    realModeObj?.available === true ||
      raw.realConnected === true ||
      raw.modes?.real?.connected === true
  );
  const activeMode = realConnected && (raw.activeMode === 'real' || raw.defaultRunMode === 'real') ? 'real' : 'simulation';

  const realHint = sanitizeTeacherText(
    realModeObj?.description || raw.modes?.real?.summary || raw.realHint,
    realConnected
      ? `${realLabel}已连接，可用于课堂实操演示。`
      : `当前尚未连接${realLabel}，可使用${simulationLabel}完成教学与预演。`
  );
  const simulationHint = sanitizeTeacherText(
    simModeObj?.description || raw.modes?.simulation?.summary || raw.simulationHint,
    `${simulationLabel}已就绪，完全隔离真实数据，适合课堂讲解与课前预演。`
  );

  const headline = sanitizeTeacherText(
    raw.statusBannerText || raw.headline || (issueCount === 0 ? '教学环境已就绪' : `有 ${issueCount} 项需要处理`),
    issueCount === 0 ? '教学环境已就绪' : `有 ${issueCount} 项需要处理`
  );

  const summary = sanitizeTeacherText(
    raw.honestNotice ||
      raw.summary ||
      (issueCount === 0
        ? '本课教学资源、动画语音与运行环境均已就绪，可直接开始授课或预演。'
        : `未连接外部环境时，可直接使用${simulationLabel}完成全部教学与预演，不会影响课堂节奏。`),
    ''
  );

  return {
    status: issueCount === 0 ? 'ok' : 'warn',
    issueCount,
    headline,
    summary,
    activeMode,
    realConnected,
    realLabel,
    simulationLabel,
    realBadge: sanitizeTeacherText(realModeObj?.badgeText, realConnected ? '已连接' : '尚未连接'),
    simulationBadge: sanitizeTeacherText(simModeObj?.badgeText, '已就绪'),
    realHint,
    simulationHint,
    checks,
    checkedAt: formatCheckedTime(raw.checkedAt),
  };
}

/** 提取本课可供预演的阶段/幕次列表 */
function resolveRehearsalStages(episode, teacherBundle) {
  const candidates =
    teacherBundle?.story?.acts ||
    episode?.story?.acts ||
    episode?.acts ||
    episode?.stages ||
    episode?.scenes ||
    teacherBundle?.acts ||
    teacherBundle?.stages ||
    teacherBundle?.timeline ||
    [];

  if (Array.isArray(candidates) && candidates.length > 0) {
    return candidates.map((stage, idx) => {
      if (typeof stage === 'string') {
        return {
          actIndex: idx,
          stageId: `stage-${idx}`,
          code: `阶段 ${idx + 1}`,
          title: stage,
          summary: '点击即可从此阶段直接进入模拟预演，预览对应动画与互动。',
          highlights: [],
        };
      }
      const actNum = typeof stage.actNo === 'number' ? stage.actNo : idx + 1;
      return {
        actIndex: idx,
        stageId: stage.id || stage.stageId || `stage-${idx}`,
        code: stage.code || stage.label || `第 ${actNum} 阶段`,
        title: stage.title || stage.name || `教学环节 ${actNum}`,
        summary: stage.summary || stage.description || stage.goal || stage.scene || '进入此阶段独立排练课堂流程与关键互动。',
        highlights: Array.isArray(stage.highlights)
          ? stage.highlights
          : Array.isArray(stage.interactions)
            ? stage.interactions
            : Array.isArray(stage.knowledgePoints)
              ? stage.knowledgePoints
              : [],
      };
    });
  }

  return [
    {
      actIndex: 0,
      stageId: 'opening',
      code: '阶段 1',
      title: '正式开场与情境导入',
      summary: '预览开场动态画面、故事背景切入与本课学习任务引出。',
      highlights: ['开场动画预览', '情境导入'],
    },
    {
      actIndex: 1,
      stageId: 'main-scene',
      code: '阶段 2',
      title: '核心剧情与课堂互动演示',
      summary: '直接进入本课主场景，演练对话推进、知识点讲解与模拟实验操作。',
      highlights: ['主场景互动', '模拟实验'],
    },
  ];
}

/**
 * 挂载全平台公共《教学准备》模块
 * @param {HTMLElement} container
 * @param {object} ctx
 * @returns {{ destroy: () => void, setTab: (tab: string) => void }}
 */
export function mountTeachingPrep(container, ctx = {}) {
  if (!container) {
    throw new Error('mountTeachingPrep 需要有效的容器节点');
  }

  const apiBase = String(ctx.apiBase || '').replace(/\/$/, '');
  const course = ctx.course || {};
  const episode = ctx.episode || {};
  const courseId = course.id || ctx.courseId || 'default';
  const epId = episode.id || episode.code || ctx.epId || 'E01';

  const initialTab = VALID_TABS.includes(ctx.initialTab) ? ctx.initialTab : 'materials';

  const state = {
    activeTab: initialTab,
    destroyed: false,
    // 教学资料
    teacherLoading: false,
    teacherLoaded: false,
    teacherError: '',
    teacherBundle: null,
    teacherDocs: [],
    selectedTeacherId: null,
    teacherExpandAll: false,
    teacherFullView: false,
    // 学生资料
    studentLoading: false,
    studentLoaded: false,
    studentError: '',
    studentDocs: [],
    selectedStudentId: null,
    // 文件内容缓存（按 view + path 隔离，严禁串用）
    fileCache: new Map(),
    fileLoadingKey: '',
    // 环境检测
    envLoading: false,
    envLoaded: Boolean(ctx.envCheckResult),
    envResult: ctx.envCheckResult ? normalizeEnvResult(ctx.envCheckResult, course) : null,
    selectedEnvMode: ctx.envMode || 'simulation',
    // 独立阅读器弹窗
    modalDoc: null,
    // Toast
    toastText: '',
  };

  const abortController = new AbortController();
  let toastTimer = null;
  let envCenterUiInstance = null;

  const cleanupEnvCenterUi = () => {
    if (envCenterUiInstance) {
      try {
        envCenterUiInstance.destroy?.();
      } catch {
        // ignore
      }
      envCenterUiInstance = null;
    }
  };

  const playSfx = (type) => {
    try {
      ctx.playSfx?.(type);
    } catch {
      // 忽略音效异常
    }
  };

  const showToast = (msg) => {
    state.toastText = msg;
    renderToast();
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      state.toastText = '';
      renderToast();
    }, 2600);
  };

  const buildFileUrl = (view, doc, download = false) => {
    if (download && doc.downloadUrl) return doc.downloadUrl;
    if (!download && doc.previewUrl) return doc.previewUrl;
    const params = new URLSearchParams({
      view,
      path: doc.path || doc.id,
    });
    if (download) params.set('download', '1');
    return `${apiBase}/api/courses/${encodeURIComponent(courseId)}/episodes/${encodeURIComponent(epId)}/file?${params.toString()}`;
  };

  const fetchJson = async (url) => {
    const res = await fetch(url, {
      signal: abortController.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }
    return res.json();
  };

  const loadTeacherBundle = async () => {
    if (state.teacherLoading || state.teacherLoaded) return;
    state.teacherLoading = true;
    state.teacherError = '';
    renderMain();

    try {
      const url = `${apiBase}/api/courses/${encodeURIComponent(courseId)}/episodes/${encodeURIComponent(epId)}/bundle?view=teacher`;
      const data = await fetchJson(url);
      if (state.destroyed) return;
      state.teacherBundle = data;
      state.teacherDocs = normalizeBundleItems(data, 'teacher');
      state.teacherLoaded = true;
      if (state.teacherDocs.length > 0) {
        state.selectedTeacherId = state.teacherDocs[0].id;
        await ensureFileContent('teacher', state.teacherDocs[0]);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || state.destroyed) return;
      state.teacherError = '暂未获取到本课教学资料，请稍后重试或检查本机服务状态。';
    } finally {
      state.teacherLoading = false;
      if (!state.destroyed) renderMain();
    }
  };

  const loadStudentBundle = async () => {
    if (state.studentLoading || state.studentLoaded) return;
    state.studentLoading = true;
    state.studentError = '';
    renderMain();

    try {
      const url = `${apiBase}/api/courses/${encodeURIComponent(courseId)}/episodes/${encodeURIComponent(epId)}/bundle?view=student`;
      const data = await fetchJson(url);
      if (state.destroyed) return;
      state.studentDocs = normalizeBundleItems(data, 'student');
      state.studentLoaded = true;
      if (state.studentDocs.length > 0) {
        state.selectedStudentId = state.studentDocs[0].id;
        await ensureFileContent('student', state.studentDocs[0]);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || state.destroyed) return;
      state.studentError = '暂未获取到本课学生资料，请稍后重试。';
    } finally {
      state.studentLoading = false;
      if (!state.destroyed) renderMain();
    }
  };

  const ensureFileContent = async (view, doc) => {
    if (!doc) return;
    const cacheKey = `${view}:${doc.id}`;
    if (state.fileCache.has(cacheKey)) return;

    if (typeof doc.content === 'string') {
      state.fileCache.set(cacheKey, { ok: true, text: doc.content });
      return;
    }

    if (doc.isBinary || !doc.path) {
      state.fileCache.set(cacheKey, { ok: true, binary: true, text: '' });
      return;
    }

    state.fileLoadingKey = cacheKey;
    renderMain();

    try {
      const url = buildFileUrl(view, doc, false);
      const res = await fetch(url, { signal: abortController.signal });
      if (!res.ok) {
        state.fileCache.set(cacheKey, {
          ok: false,
          text: res.status === 403 ? '该文件受权限隔离保护，当前视图不可访问。' : '暂无法在线预览该文件，您可以尝试直接下载查看。',
        });
      } else {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json') && !/\.json$/i.test(doc.path)) {
          const payload = await res.json();
          state.fileCache.set(cacheKey, {
            ok: true,
            text: typeof payload.content === 'string' ? payload.content : JSON.stringify(payload, null, 2),
          });
        } else {
          const text = await res.text();
          state.fileCache.set(cacheKey, { ok: true, text });
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' || state.destroyed) return;
      state.fileCache.set(cacheKey, {
        ok: false,
        text: '加载资料正文时连接中断，请点击重试或直接下载查看。',
      });
    } finally {
      if (state.fileLoadingKey === cacheKey) state.fileLoadingKey = '';
      if (!state.destroyed) renderMain();
    }
  };

  const runEnvCheck = async (force = false) => {
    if (state.envLoading) return;
    if (state.envLoaded && !force && state.envResult) return;

    state.envLoading = true;
    renderHeader();
    renderMain();

    try {
      let raw;
      if (typeof ctx.runEnvCheck === 'function') {
        raw = await ctx.runEnvCheck({ courseId, epId, force });
      } else {
        const url = `${apiBase}/api/courses/${encodeURIComponent(courseId)}/episodes/${encodeURIComponent(epId)}/env-check`;
        raw = await fetchJson(url);
      }
      if (state.destroyed) return;
      state.envResult = normalizeEnvResult(raw, course);
      state.envLoaded = true;
      if (!state.envResult.realConnected) {
        state.selectedEnvMode = 'simulation';
      }
    } catch (err) {
      if (err?.name === 'AbortError' || state.destroyed) return;
      state.envResult = normalizeEnvResult(null, course);
      if(ctx.hasLocalSql){state.selectedEnvMode='simulation';ctx.onSelectEnvMode?.('simulation');}
      state.envResult.headline = '环境检测暂未响应';
      state.envResult.summary = '当前无法连接到本机检测服务，您仍可先浏览离线资料或重试检测。';
    } finally {
      state.envLoading = false;
      if (!state.destroyed) {
        renderHeader();
        renderMain();
      }
    }
  };

  const triggerDownload = (view, doc) => {
    playSfx('click');
    if (doc.synthetic && typeof doc.content === 'string') {
      const blob = new Blob([doc.content], { type: 'text/markdown;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${doc.title || 'overview'}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      showToast(`已导出：${doc.title}`);
      return;
    }
    const url = buildFileUrl(view, doc, true);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.title || 'download';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(`已开始下载：${doc.title}`);
  };

  const getRehearsalSave = () => {
    try {
      if (typeof ctx.getRehearsalSave === 'function') {
        return ctx.getRehearsalSave(courseId, epId);
      }
      return ctx.rehearsalSave || null;
    } catch {
      return null;
    }
  };

  // 构建基础 DOM 骨架
  container.innerHTML = '';
  const root = document.createElement('section');
  root.className = 'tp-root';
  root.setAttribute('aria-label', '教学准备');

  const headerEl = document.createElement('header');
  headerEl.className = 'tp-header';

  const mainEl = document.createElement('main');
  mainEl.className = 'tp-main';

  const modalHost = document.createElement('div');
  const toastHost = document.createElement('div');

  root.append(headerEl, mainEl, modalHost, toastHost);
  container.appendChild(root);

  const renderToast = () => {
    if (!state.toastText) {
      toastHost.innerHTML = '';
      return;
    }
    toastHost.innerHTML = `<div class="tp-toast" role="status">${escapeHtml(state.toastText)}</div>`;
  };

  const renderHeader = () => {
    const issueCount = state.envResult?.issueCount || 0;
    const courseTitle = course.title || '星火数科课程平台';
    const epBadge = episode.code ? `${episode.code} · ` : '';
    const epTitle = episode.title || '当前课次';

    headerEl.innerHTML = `
      <div class="tp-header-left">
        <button type="button" class="tp-back-btn" data-action="back" aria-label="返回启动页">
          <span aria-hidden="true">←</span>
          <span>返回启动页</span>
        </button>
        <div class="tp-title-group">
          <div class="tp-kicker">
            <span>教学准备</span>
            <span aria-hidden="true">·</span>
            <span>${escapeHtml(courseTitle)}</span>
          </div>
          <h1 class="tp-title">${escapeHtml(epBadge + epTitle)}</h1>
        </div>
      </div>
      <nav class="tp-nav" role="tablist" aria-label="教学准备入口">
        ${TAB_META.map((tab) => {
          const active = state.activeTab === tab.id;
          const badgeHtml =
            tab.id === 'env' && issueCount > 0
              ? `<span class="tp-nav-badge" aria-label="${issueCount} 项需要留意">${issueCount}</span>`
              : '';
          return `
            <button
              type="button"
              role="tab"
              aria-selected="${active ? 'true' : 'false'}"
              class="tp-nav-btn ${active ? 'is-active' : ''}"
              data-tab="${tab.id}"
            >
              <span aria-hidden="true">${tab.icon}</span>
              <span>${tab.label}</span>
              ${badgeHtml}
            </button>
          `;
        }).join('')}
      </nav>
    `;
  };

  const renderMaterialsPanel = () => {
    if (state.teacherLoading) {
      return `<div class="tp-panel"><div class="tp-empty">正在加载本课教学资料…</div></div>`;
    }
    if (state.teacherError) {
      return `
        <div class="tp-panel">
          <div class="tp-empty">
            <div>${escapeHtml(state.teacherError)}</div>
            <button type="button" class="tp-btn tp-btn-primary" data-action="retry-teacher">重新加载</button>
          </div>
        </div>
      `;
    }
    if (state.teacherDocs.length === 0) {
      return `<div class="tp-panel"><div class="tp-empty">当前课次暂无可展示的教师教学资料。</div></div>`;
    }

    const currentDoc =
      state.teacherDocs.find((d) => d.id === state.selectedTeacherId) || state.teacherDocs[0];
    const cacheKey = `teacher:${currentDoc.id}`;
    const cached = state.fileCache.get(cacheKey);
    const isLoadingFile = state.fileLoadingKey === cacheKey;

    let sections = [];
    let bodyHtml = '';

    if (isLoadingFile || !cached) {
      bodyHtml = `<div class="tp-empty">正在读取资料内容…</div>`;
    } else if (!cached.ok) {
      bodyHtml = `<div class="tp-empty">${escapeHtml(cached.text)}</div>`;
    } else if (cached.binary) {
      bodyHtml = `
        <div class="tp-empty">
          <div>该资料为附件格式，建议直接下载或使用本地应用打开查看。</div>
          <button type="button" class="tp-btn tp-btn-primary" data-action="download-current-teacher">按需下载</button>
        </div>
      `;
    } else {
      const formattedText = formatStructuredContent(cached.text, currentDoc);
      sections = splitMarkdownIntoSections(formattedText, currentDoc.title);

      if (state.teacherFullView) {
        bodyHtml = `<article class="tp-prose">${renderMarkdown(formattedText)}</article>`;
      } else {
        bodyHtml = `
          <div class="tp-sections">
            ${sections
              .map((sec, idx) => {
                const openAttr = state.teacherExpandAll || idx === 0 ? 'open' : '';
                return `
                  <details class="tp-section-card" id="tp-sec-${idx}" ${openAttr}>
                    <summary class="tp-section-summary">
                      <span>${escapeHtml(sec.title)}</span>
                      <span class="tp-section-chevron" aria-hidden="true">▸</span>
                    </summary>
                    <div class="tp-section-content tp-prose">
                      ${renderMarkdown(sec.content)}
                    </div>
                  </details>
                `;
              })
              .join('')}
          </div>
        `;
      }
    }

    const tocHtml =
      sections.length > 1
        ? `
          <div class="tp-toc-box">
            <div class="tp-toc-label">本篇章节目录</div>
            <div class="tp-toc-list">
              ${sections
                .map(
                  (sec, idx) => `
                    <button type="button" class="tp-toc-link" data-jump-sec="${idx}" title="${escapeHtml(sec.title)}">
                      ${idx + 1}. ${escapeHtml(sec.title)}
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    return `
      <div class="tp-panel" data-panel="materials">
        <div class="tp-split">
          <aside class="tp-sidebar" aria-label="教学资料目录">
            <div class="tp-sidebar-head">
              <span class="tp-sidebar-title">本课教学资料</span>
              <span class="tp-sidebar-count">共 ${state.teacherDocs.length} 份</span>
            </div>
            <div class="tp-doc-list">
              ${state.teacherDocs
                .map((doc) => {
                  const selected = doc.id === currentDoc.id;
                  const sizeLabel = formatBytes(doc.size);
                  return `
                    <button
                      type="button"
                      class="tp-doc-item ${selected ? 'is-selected' : ''}"
                      data-select-teacher="${escapeHtml(doc.id)}"
                    >
                      <span class="tp-doc-item-title">${escapeHtml(doc.title)}</span>
                      <span class="tp-doc-item-meta">
                        <span class="tp-tag ${selected ? 'is-accent' : ''}">${escapeHtml(doc.category)}</span>
                        ${sizeLabel ? `<span>${escapeHtml(sizeLabel)}</span>` : ''}
                      </span>
                    </button>
                  `;
                })
                .join('')}
            </div>
            ${tocHtml}
          </aside>

          <section class="tp-reader" aria-label="资料阅读区">
            <div class="tp-reader-toolbar">
              <div class="tp-reader-title-wrap">
                <h2 class="tp-reader-title">${escapeHtml(currentDoc.title)}</h2>
                ${currentDoc.summary ? `<div class="tp-reader-sub">${escapeHtml(currentDoc.summary)}</div>` : ''}
              </div>
              <div class="tp-reader-actions">
                ${
                  !state.teacherFullView && sections.length > 1
                    ? `<button type="button" class="tp-btn tp-btn-sm" data-action="toggle-expand-all">
                        ${state.teacherExpandAll ? '仅展开首节' : '展开全部小节'}
                      </button>`
                    : ''
                }
                <button type="button" class="tp-btn tp-btn-sm" data-action="toggle-full-view">
                  ${state.teacherFullView ? '返回分节折叠' : '查看全文'}
                </button>
                <button type="button" class="tp-btn tp-btn-sm" data-action="open-standalone-reader">
                  独立阅读
                </button>
                <button type="button" class="tp-btn tp-btn-sm tp-btn-primary" data-action="download-current-teacher">
                  下载资料
                </button>
              </div>
            </div>
            <div class="tp-reader-body" id="tp-teacher-reader-body">
              ${bodyHtml}
            </div>
          </section>
        </div>
      </div>
    `;
  };

  const renderStudentPanel = () => {
    const isolationBanner = `
      <div class="tp-banner is-student" role="note">
        <div class="tp-banner-text">
          <div class="tp-banner-title">
            <span aria-hidden="true">🛡️</span>
            <span>学生发放区（已隔离教师参考解与权限清理脚本）</span>
          </div>
          <div class="tp-banner-desc">
            此区域仅展示面向学生公开的操作手册、练习脚本与实验记录材料，可放心在线预览或发放下载。
          </div>
        </div>
        <span class="tp-tag is-ok">师生视图已严格隔离</span>
      </div>
    `;

    if (state.studentLoading) {
      return `<div class="tp-panel" data-panel="student">${isolationBanner}<div class="tp-empty">正在加载学生可发放资料…</div></div>`;
    }
    if (state.studentError) {
      return `
        <div class="tp-panel" data-panel="student">
          ${isolationBanner}
          <div class="tp-empty">
            <div>${escapeHtml(state.studentError)}</div>
            <button type="button" class="tp-btn tp-btn-primary" data-action="retry-student">重新加载</button>
          </div>
        </div>
      `;
    }
    if (state.studentDocs.length === 0) {
      return `
        <div class="tp-panel" data-panel="student">
          ${isolationBanner}
          <div class="tp-empty">本课暂未配置学生发放资料。</div>
        </div>
      `;
    }

    const currentDoc =
      state.studentDocs.find((d) => d.id === state.selectedStudentId) || state.studentDocs[0];
    const cacheKey = `student:${currentDoc.id}`;
    const cached = state.fileCache.get(cacheKey);
    const isLoadingFile = state.fileLoadingKey === cacheKey;

    let previewHtml = '';
    if (isLoadingFile || !cached) {
      previewHtml = `<div class="tp-empty">正在加载在线预览…</div>`;
    } else if (!cached.ok) {
      previewHtml = `<div class="tp-empty">${escapeHtml(cached.text)}</div>`;
    } else if (cached.binary) {
      previewHtml = `
        <div class="tp-empty">
          <div>当前文件为离线附件包或文档格式，请点击下方按钮直接下载发放。</div>
          <button type="button" class="tp-btn tp-btn-primary" data-action="download-current-student">下载此文件</button>
        </div>
      `;
    } else if (currentDoc.isHtml) {
      const previewUrl = buildFileUrl('student', currentDoc, false);
      previewHtml = `
        <iframe
          class="tp-html-preview"
          src="${escapeHtml(previewUrl)}"
          title="${escapeHtml(currentDoc.title)}"
          sandbox="allow-same-origin"
          style="width:100%;height:100%;min-height:460px;border:1px solid var(--tp-border);border-radius:12px;background:#faf6ee;"
        ></iframe>
      `;
    } else if (currentDoc.isCode) {
      previewHtml = `<article class="tp-prose"><pre><code>${escapeHtml(cached.text)}</code></pre></article>`;
    } else {
      previewHtml = `<article class="tp-prose">${renderMarkdown(formatStructuredContent(cached.text, currentDoc))}</article>`;
    }

    return `
      <div class="tp-panel" data-panel="student">
        ${isolationBanner}
        <div class="tp-split">
          <aside class="tp-sidebar" aria-label="学生资料列表">
            <div class="tp-sidebar-head">
              <span class="tp-sidebar-title">可发放资料清单</span>
              <span class="tp-sidebar-count">共 ${state.studentDocs.length} 项</span>
            </div>
            <div class="tp-doc-list">
              ${state.studentDocs
                .map((doc) => {
                  const selected = doc.id === currentDoc.id;
                  const sizeLabel = formatBytes(doc.size);
                  return `
                    <button
                      type="button"
                      class="tp-doc-item ${selected ? 'is-selected' : ''}"
                      data-select-student="${escapeHtml(doc.id)}"
                    >
                      <span class="tp-doc-item-title">${escapeHtml(doc.title)}</span>
                      <span class="tp-doc-item-meta">
                        <span class="tp-tag ${selected ? 'is-ok' : ''}">${escapeHtml(doc.category)}</span>
                        ${sizeLabel ? `<span>${escapeHtml(sizeLabel)}</span>` : ''}
                      </span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </aside>

          <section class="tp-reader" aria-label="学生资料预览区">
            <div class="tp-reader-toolbar">
              <div class="tp-reader-title-wrap">
                <h2 class="tp-reader-title">${escapeHtml(currentDoc.title)}</h2>
                ${currentDoc.summary ? `<div class="tp-reader-sub">${escapeHtml(currentDoc.summary)}</div>` : ''}
              </div>
              <div class="tp-reader-actions">
                <button type="button" class="tp-btn tp-btn-sm" data-action="open-standalone-student">
                  独立阅读
                </button>
                <button type="button" class="tp-btn tp-btn-sm tp-btn-primary" data-action="download-current-student">
                  下载发放
                </button>
              </div>
            </div>
            <div class="tp-reader-body">
              ${previewHtml}
            </div>
          </section>
        </div>
      </div>
    `;
  };

  const renderEnvPanel = () => {
    const env = state.envResult || normalizeEnvResult(null, course);
    const isOk = env.issueCount === 0 && !state.envLoading;
    const bannerClass = isOk ? 'is-ok' : 'is-warn';

    return `
      <div class="tp-panel" data-panel="env">
        <div class="tp-banner ${bannerClass}">
          <div class="tp-banner-text">
            <div class="tp-banner-title">
              <span aria-hidden="true">${isOk ? '●' : '▲'}</span>
              <span>${state.envLoading ? '正在执行无破坏性环境检测…' : escapeHtml(env.headline)}</span>
              ${env.checkedAt && !state.envLoading ? `<span class="tp-tag">检测时间 ${escapeHtml(env.checkedAt)}</span>` : ''}
            </div>
            <div class="tp-banner-desc">${escapeHtml(env.summary)}</div>
          </div>
          <div class="tp-banner-actions">
            <button type="button" class="tp-btn" data-action="recheck-env" ${state.envLoading ? 'disabled' : ''}>
              ${state.envLoading ? '检测中…' : '重新检测本机环境'}
            </button>
          </div>
        </div>

        <div class="tp-scroll-area">
          <div class="tp-env-center-slot" data-slot="tp-env-center" data-testid="tp-env-center"></div>

          <details class="tp-section-card" style="margin-top: 16px;">
            <summary class="tp-section-summary">
              <span>本机环境分项检测详情（共 ${env.checks.length} 项）</span>
              <span class="tp-section-chevron" aria-hidden="true">▸</span>
            </summary>
            <div class="tp-section-content">
              <div class="tp-check-grid" aria-label="分项检测详情">
                ${
                  env.checks.length > 0
                    ? env.checks
                        .map(
                          (item) => `
                            <article class="tp-check-card is-${item.status}">
                              <div class="tp-check-head">
                                <span class="tp-check-name">${escapeHtml(item.name)}</span>
                                <span class="tp-tag ${item.status === 'ok' ? 'is-ok' : 'is-warn'}">
                                  ${escapeHtml(item.statusLabel)}
                                </span>
                              </div>
                              <p class="tp-check-summary">${escapeHtml(item.problem)}</p>
                              <div class="tp-check-facts">
                                <div class="tp-check-fact"><strong>是否影响授课：</strong><span>${escapeHtml(item.impact)}</span></div>
                                <div class="tp-check-fact"><strong>怎样解决：</strong><span>${escapeHtml(item.solution)}</span></div>
                                <div class="tp-check-fact"><strong>能否继续预演：</strong><span>${escapeHtml(item.canRehearse)}</span></div>
                              </div>
                            </article>
                          `
                        )
                        .join('')
                    : `<div class="tp-empty">暂无分项检测记录，点击上方【重新检测本机环境】即可自动核查。</div>`
                }
              </div>
            </div>
          </details>
        </div>
      </div>
    `;
  };

  const renderRehearsalPanel = () => {
    const stages = resolveRehearsalStages(episode, state.teacherBundle);
    const rehearsalSave = getRehearsalSave();
    const simLabel = state.envResult?.simulationLabel || course?.envLabels?.simulation || '模拟实验环境';

    return `
      <div class="tp-panel" data-panel="rehearsal">
        <div class="tp-banner is-rehearsal" role="note">
          <div class="tp-banner-text">
            <div class="tp-banner-title">
              <span aria-hidden="true">🎭</span>
              <span>独立课堂预演空间（强制使用${escapeHtml(simLabel)}）</span>
            </div>
            <div class="tp-banner-desc">
              预演进度与正式课堂完全隔离，绝不污染正式课堂存档，绝不修改任何真实实验数据；预演中可随时安全退出返回启动页。
            </div>
          </div>
          <span class="tp-tag is-info">安全隔离 · 不影响正式存档</span>
        </div>

        <div class="tp-scroll-area">
          <div class="tp-rehearsal-hero">
            <div class="tp-rehearsal-hero-info">
              <h2 class="tp-rehearsal-hero-title">课前快速排练</h2>
              <p class="tp-rehearsal-hero-desc">
                可从开场排练，也可选下方章节直接预演。支持章节存档的课程会同时准备好本幕实验。
              </p>
            </div>
            <div class="tp-banner-actions">
              ${
                rehearsalSave
                  ? `
                    <button type="button" class="tp-btn" data-action="clear-rehearsal-save">重置预演记录</button>
                    <button type="button" class="tp-btn" data-action="resume-rehearsal">继续上次预演</button>
                  `
                  : ''
              }
              <button type="button" class="tp-btn tp-btn-primary" data-action="start-rehearsal" data-act-index="0">
                从头开始预演本课
              </button>
            </div>
          </div>

          <div class="tp-stage-grid" aria-label="按阶段选择预演">
            ${stages
              .map(
                (stage) => `
                  <article class="tp-stage-card">
                    <div>
                      <div class="tp-stage-head">
                        <span class="tp-stage-num">${escapeHtml(stage.code)}</span>
                        <span class="tp-tag">模拟预演</span>
                      </div>
                      <h3 class="tp-stage-title">${escapeHtml(stage.title)}</h3>
                      <p class="tp-stage-desc">${escapeHtml(stage.summary)}</p>
                    </div>
                    <div class="tp-stage-foot">
                      <div class="tp-doc-item-meta">
                        ${stage.highlights
                          .slice(0, 2)
                          .map((tag) => `<span class="tp-tag">${escapeHtml(tag)}</span>`)
                          .join('')}
                      </div>
                      <button
                        type="button"
                        class="tp-btn tp-btn-sm tp-btn-primary"
                        data-action="start-rehearsal"
                        data-act-index="${stage.actIndex}"
                        data-stage-id="${escapeHtml(stage.stageId)}"
                      >
                        预演此阶段
                      </button>
                    </div>
                  </article>
                `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  };

  const openModalDoc = (doc, view, text) => {
    state.modalDoc = { doc, view, text };
    try {
      ctx.shortcutManager?.pushEscLayer?.('teaching-prep-reader', () => {
        closeModalDoc();
      });
    } catch {
      // 忽略外部快捷键管理器异常
    }
    renderModal();
  };

  const closeModalDoc = () => {
    if (!state.modalDoc) return;
    state.modalDoc = null;
    try {
      ctx.shortcutManager?.popEscLayer?.('teaching-prep-reader');
    } catch {
      // 忽略
    }
    renderModal();
  };

  const renderModal = () => {
    if (!state.modalDoc) {
      modalHost.innerHTML = '';
      return;
    }
    const { doc, view, text } = state.modalDoc;
    const bodyHtml = doc.isHtml
      ? `<iframe src="${escapeHtml(buildFileUrl(view, doc, false))}" title="${escapeHtml(doc.title)}" sandbox="allow-same-origin" style="width:100%;height:100%;min-height:540px;border:none;border-radius:10px;background:#faf6ee;"></iframe>`
      : doc.isCode
        ? `<article class="tp-prose"><pre><code>${escapeHtml(text)}</code></pre></article>`
        : `<article class="tp-prose">${renderMarkdown(formatStructuredContent(text, doc))}</article>`;

    modalHost.innerHTML = `
      <div class="tp-modal-backdrop" data-action="close-modal-backdrop" role="dialog" aria-modal="true" aria-label="${escapeHtml(doc.title)}">
        <div class="tp-modal">
          <div class="tp-modal-head">
            <div class="tp-reader-title-wrap">
              <h2 class="tp-reader-title">${escapeHtml(doc.title)}</h2>
              <div class="tp-reader-sub">${view === 'student' ? '学生发放区 · 独立阅读' : '教学资料 · 独立阅读'}</div>
            </div>
            <div class="tp-reader-actions">
              <button type="button" class="tp-btn tp-btn-sm tp-btn-primary" data-action="download-modal-doc">下载资料</button>
              <button type="button" class="tp-btn tp-btn-sm" data-action="close-modal">关闭（Esc）</button>
            </div>
          </div>
          <div class="tp-modal-body">${bodyHtml}</div>
        </div>
      </div>
    `;
  };

  const renderMain = () => {
    if (state.destroyed) return;
    cleanupEnvCenterUi();
    if (state.activeTab === 'materials') {
      mainEl.innerHTML = renderMaterialsPanel();
    } else if (state.activeTab === 'student') {
      mainEl.innerHTML = renderStudentPanel();
    } else if (state.activeTab === 'env') {
      mainEl.innerHTML = renderEnvPanel();
      const slot = mainEl.querySelector('[data-slot="tp-env-center"]');
      if (slot) {
        envCenterUiInstance = mountEnvCenterUI(slot, {
          envCenter,
          courseId,
          episodeId: epId,
          courseTitle: course.title || '',
          episodeTitle: episode.title || '',
          entry: 'teaching-prep',
          mode: 'full',
          isRehearsal: false,
          activeRunMode: state.selectedEnvMode,
          realConnected: Boolean(state.envResult?.realConnected),
          shortcutManager: ctx.shortcutManager,
          onExperimentActivated(exp, action) {
            if (exp?.mode) {
              state.selectedEnvMode = exp.mode;
              try {
                ctx.onSelectEnvMode?.(exp.mode);
              } catch {
                // ignore
              }
            }
            const label = exp?.name || '已选实验';
            showToast(
              action === 'create'
                ? `已创建新实验「${label}」，返回启动页点击「开始授课」即可进入。`
                : `已切换至实验「${label}」，返回启动页点击「继续授课」或「开始授课」即可继续。`
            );
          },
          onModeSwitched(mode) {
            state.selectedEnvMode = mode;
            try {
              ctx.onSelectEnvMode?.(mode);
            } catch {
              // ignore
            }
          },
          onToast: showToast,
          playSfx,
        });
      }
    } else {
      mainEl.innerHTML = renderRehearsalPanel();
    }
  };

  const ensureActiveTabData = () => {
    if (state.activeTab === 'materials') {
      loadTeacherBundle();
    } else if (state.activeTab === 'student') {
      loadStudentBundle();
    } else if (state.activeTab === 'env') {
      runEnvCheck(false);
    } else if (state.activeTab === 'rehearsal') {
      // 若 episode 自身未带阶段列表，后台补读一次教师包中的阶段元数据
      if (!episode?.acts?.length && !episode?.stages?.length && !state.teacherLoaded) {
        loadTeacherBundle();
      }
    }
  };

  const setTab = (tab) => {
    const next = VALID_TABS.includes(tab) ? tab : 'materials';
    if (state.activeTab === next && state.destroyed) return;
    state.activeTab = next;
    renderHeader();
    renderMain();
    ensureActiveTabData();
  };

  const handleClick = async (event) => {
    const target = event.target.closest('button, [data-action]');
    if (!target || !root.contains(target)) return;

    const tabId = target.getAttribute('data-tab');
    if (tabId && VALID_TABS.includes(tabId)) {
      playSfx('click');
      setTab(tabId);
      return;
    }

    const selectTeacherId = target.getAttribute('data-select-teacher');
    if (selectTeacherId) {
      playSfx('click');
      state.selectedTeacherId = selectTeacherId;
      state.teacherExpandAll = false;
      renderMain();
      const doc = state.teacherDocs.find((d) => d.id === selectTeacherId);
      if (doc) await ensureFileContent('teacher', doc);
      return;
    }

    const selectStudentId = target.getAttribute('data-select-student');
    if (selectStudentId) {
      playSfx('click');
      state.selectedStudentId = selectStudentId;
      renderMain();
      const doc = state.studentDocs.find((d) => d.id === selectStudentId);
      if (doc) await ensureFileContent('student', doc);
      return;
    }

    const jumpSec = target.getAttribute('data-jump-sec');
    if (jumpSec !== null) {
      playSfx('click');
      const secEl = root.querySelector(`#tp-sec-${jumpSec}`);
      if (secEl) {
        secEl.open = true;
        secEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    const action = target.getAttribute('data-action');
    if (!action) return;

    switch (action) {
      case 'back':
        playSfx('click');
        if (typeof ctx.onBack === 'function') ctx.onBack();
        else if (typeof ctx.onClose === 'function') ctx.onClose();
        break;

      case 'retry-teacher':
        playSfx('click');
        state.teacherLoaded = false;
        loadTeacherBundle();
        break;

      case 'retry-student':
        playSfx('click');
        state.studentLoaded = false;
        loadStudentBundle();
        break;

      case 'toggle-expand-all':
        playSfx('click');
        state.teacherExpandAll = !state.teacherExpandAll;
        renderMain();
        break;

      case 'toggle-full-view':
        playSfx('click');
        state.teacherFullView = !state.teacherFullView;
        renderMain();
        break;

      case 'open-standalone-reader': {
        playSfx('panel');
        const doc = state.teacherDocs.find((d) => d.id === state.selectedTeacherId) || state.teacherDocs[0];
        if (!doc) break;
        const cached = state.fileCache.get(`teacher:${doc.id}`);
        if (cached?.ok && !cached.binary) {
          openModalDoc(doc, 'teacher', cached.text);
        } else {
          showToast('当前资料暂不支持独立阅读，可直接下载查看。');
        }
        break;
      }

      case 'open-standalone-student': {
        playSfx('panel');
        const doc = state.studentDocs.find((d) => d.id === state.selectedStudentId) || state.studentDocs[0];
        if (!doc) break;
        const cached = state.fileCache.get(`student:${doc.id}`);
        if (cached?.ok && !cached.binary) {
          openModalDoc(doc, 'student', cached.text);
        } else {
          showToast('当前文件为离线附件，请点击【下载发放】获取。');
        }
        break;
      }

      case 'download-current-teacher': {
        const doc = state.teacherDocs.find((d) => d.id === state.selectedTeacherId) || state.teacherDocs[0];
        if (doc) triggerDownload('teacher', doc);
        break;
      }

      case 'download-current-student': {
        const doc = state.studentDocs.find((d) => d.id === state.selectedStudentId) || state.studentDocs[0];
        if (doc) triggerDownload('student', doc);
        break;
      }

      case 'download-modal-doc':
        if (state.modalDoc) {
          triggerDownload(state.modalDoc.view, state.modalDoc.doc);
        }
        break;

      case 'close-modal':
        playSfx('click');
        closeModalDoc();
        break;

      case 'close-modal-backdrop':
        if (event.target === target) {
          playSfx('click');
          closeModalDoc();
        }
        break;

      case 'recheck-env':
        playSfx('click');
        runEnvCheck(true);
        break;

      case 'use-real':
        if(ctx.hasLocalSql && state.envResult?.realConnected && !state.envLoading){
          state.selectedEnvMode='real';
          ctx.onSelectEnvMode?.('real');
          renderMain();
        }
        break;
      case 'use-simulation': {
        playSfx('click');
        state.selectedEnvMode = 'simulation';
        try {
          ctx.onSelectEnvMode?.('simulation');
        } catch {
          // 忽略外部回调异常
        }
        const simName = state.envResult?.simulationLabel || course?.envLabels?.simulation || '模拟实验环境';
        showToast(`已切换为${simName}，可安全开展授课与预演`);
        renderMain();
        break;
      }

      case 'start-rehearsal': {
        playSfx('click');
        const actIndex = Number.parseInt(target.getAttribute('data-act-index') || '0', 10) || 0;
        const stageId = target.getAttribute('data-stage-id') || '';
        if (typeof ctx.startRehearsal === 'function') {
          ctx.startRehearsal({
            actIndex,
            fromStart: !stageId,
            stageId,
            mode: 'rehearsal',
            envMode: 'simulation',
          });
        } else {
          showToast('当前预览模式尚未接入课堂预演运行器。');
        }
        break;
      }

      case 'resume-rehearsal': {
        playSfx('click');
        const save = getRehearsalSave();
        const actIndex = typeof save?.actIndex === 'number' ? save.actIndex : 0;
        if (typeof ctx.startRehearsal === 'function') {
          ctx.startRehearsal({
            actIndex,
            resume: true,
            mode: 'rehearsal',
            envMode: 'simulation',
          });
        }
        break;
      }

      case 'clear-rehearsal-save':
        playSfx('click');
        try {
          ctx.clearRehearsalSave?.(courseId, epId);
          showToast('已清空本课预演记录（正式课堂存档不受影响）');
        } catch {
          showToast('清空预演记录失败');
        }
        renderMain();
        break;

      default:
        break;
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape' && state.modalDoc) {
      event.preventDefault();
      event.stopPropagation();
      closeModalDoc();
    }
  };

  root.addEventListener('click', handleClick);
  window.addEventListener('keydown', handleKeyDown, true);

  // 首次渲染与数据加载
  renderHeader();
  renderMain();
  ensureActiveTabData();

  // 如果启动页没有预先带入检测结果，后台静默跑一次以便环境检测红点准确
  if (!state.envLoaded && state.activeTab !== 'env') {
    runEnvCheck(false);
  }

  return {
    setTab,
    destroy() {
      state.destroyed = true;
      cleanupEnvCenterUi();
      closeModalDoc();
      abortController.abort();
      if (toastTimer) clearTimeout(toastTimer);
      root.removeEventListener('click', handleClick);
      window.removeEventListener('keydown', handleKeyDown, true);
      container.innerHTML = '';
    },
  };
}
