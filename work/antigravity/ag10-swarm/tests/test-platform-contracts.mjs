#!/usr/bin/env node
/**
 * 星火数科统一平台架构契约自动化测试（AG10 蜂群J）
 * 覆盖：11 大子系统契约、F7/F8 严格分离、硬性倒计时拦截、多学科软件槽、
 *       师生隔离过滤、敏感隐私/密钥拦截、离线语音降级、切课零污染与 course-loader 磁盘测试。
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PLATFORM_VERSION,
  ARCHIVE_SCHEMA_VERSION,
  EXECUTION_CATEGORIES,
  DEFAULT_SOFTWARE_SLOTS,
  assertNoSensitiveData,
  assertNoHardCountdown,
  createPlatformHost,
} from '../platform/platform-contracts.mjs';

import {
  isTeacherOnlyPath,
  filterBundleForView,
  discoverCourses,
} from '../platform/course-loader.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SWARM_ROOT = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

async function runCase(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}\n    -> ${err?.stack || err}`);
  }
}

console.log(`=== AG10 统一平台架构契约测试 (${PLATFORM_VERSION}) ===`);

await runCase('1. 通用专业软件扩展槽不硬编码数据库，预置 5 学科槽位并支持动态注册', () => {
  const host = createPlatformHost();
  const ids = host.software.list().map((s) => s.slotId);
  for (const required of ['ssms', 'python-ide', 'java-ide', 'net-sim', 'os-lab']) {
    assert.ok(ids.includes(required), `缺少预置扩展槽: ${required}`);
  }
  assert.equal(DEFAULT_SOFTWARE_SLOTS.length, 5);

  host.software.register({
    id: 'python-ide',
    domain: 'python',
    displayName: 'Python 教学工作台',
    accepts: ['.py', '.ipynb'],
    mount: () => ({ destroy() {} }),
  });
  const resolved = host.software.resolveByFileName('lab01_clean.PY');
  assert.equal(resolved?.id, 'python-ide');
});

await runCase('2. F7 安静模式与 F8 完全暂停严格分离，互不干扰', () => {
  const host = createPlatformHost();
  let openingPaused = false;
  let openingQuiet = false;
  host.animation.attachOpeningPlayer({
    pause() { openingPaused = true; },
    resume() { openingPaused = false; },
    setQuiet(v) { openingQuiet = v; },
    destroy() {},
  });

  // 开启 F7 安静：静音，但不暂停
  host.teacherControl.setQuiet(true);
  assert.equal(host.teacherControl.getState().quietMode, true);
  assert.equal(host.teacherControl.getState().paused, false);
  assert.equal(openingQuiet, true);
  assert.equal(openingPaused, false);

  // F7 安静下剧情队列仍可正常消费，语音自动转为静默字幕
  host.story.enqueueEvent({ id: 'ev1', type: 'im', text: '测试消息' });
  const c1 = host.story.consumeNext();
  assert.equal(c1.blocked, false);
  assert.equal(c1.event.id, 'ev1');
  const lineRes = host.audio.playLine({ lineId: 'L1', speaker: '许岚', text: '先核对数据' });
  assert.equal(lineRes.mode, 'subtitle-quiet-f7');

  // 开启 F8 暂停：冻结动画与队列，但不篡改 F7 安静开关
  host.teacherControl.setPaused(true);
  assert.equal(host.teacherControl.getState().paused, true);
  assert.equal(host.teacherControl.getState().quietMode, true);
  assert.equal(openingPaused, true);
  host.story.enqueueEvent({ id: 'ev2', type: 'im', text: '暂停中消息' });
  const c2 = host.story.consumeNext();
  assert.equal(c2.blocked, true);
  assert.equal(c2.reason, 'paused-by-f8');

  // 恢复 F8：动画恢复，F7 仍保持安静
  host.teacherControl.setPaused(false);
  assert.equal(openingPaused, false);
  assert.equal(host.teacherControl.getState().quietMode, true);
});

await runCase('3. 永久禁止每幕硬性倒计时（PRD v1.3 / D-003）', () => {
  assert.throws(() => assertNoHardCountdown({ hardCountdown: true }), /硬性倒计时/);
  assert.throws(() => assertNoHardCountdown({ autoAdvanceOnTimeout: true }), /硬性倒计时/);
  const host = createPlatformHost();
  assert.equal(host.teacherControl.getState().hardCountdownEnabled, false);
  assert.throws(() => host.teacherControl.configure({ hardCountdown: true }), /硬性倒计时/);
});

await runCase('4. 切课生命周期彻底清理上一课定时器/插件/队列，零跨课污染', () => {
  const host = createPlatformHost();
  let disposedCount = 0;
  let episodeEventHits = 0;
  host.courses.registerPackage({
    courseId: 'db-2026',
    title: '数据库原理与应用',
    episodes: [{ id: 'E13', title: '1NF' }, { id: 'E14', title: '2NF/3NF' }],
  });

  host.courses.activateEpisode('db-2026', 'E13');
  host.courses.registerEpisodeDisposer(() => { disposedCount += 1; });
  host.bus.on('custom:tick', () => { episodeEventHits += 1; }, 'episode');
  host.story.enqueueEvent({ id: 'e13-msg', type: 'im' });
  assert.equal(host.story.pendingCount(), 1);

  // 切换到 E14
  host.courses.activateEpisode('db-2026', 'E14');
  assert.equal(disposedCount, 1);
  assert.equal(host.story.pendingCount(), 0);
  host.bus.emit('custom:tick', {});
  assert.equal(episodeEventHits, 0, '上一课作用域监听未清理');
  assert.equal(host.courses.getActive().episodeId, 'E14');
});

await runCase('5. 角色在岗约束（E24 陆工休假不在办公室）与双主角视角切换', () => {
  const host = createPlatformHost();
  host.roles.registerRole({ id: 'lu', name: '陆沉', title: '高级工程师' });
  host.roles.setEpisodeAbsentRoles('E24', ['lu']);
  assert.equal(host.roles.isRolePresentInOffice('E23', 'lu'), true);
  assert.equal(host.roles.isRolePresentInOffice('E24', 'lu'), false);

  assert.equal(host.roles.getHero(), 'chen');
  host.roles.setHero('tang');
  assert.equal(host.roles.getHero(), 'tang');
});

await runCase('6. 实验适配层禁止直连真实 SQL Server，诚实标注执行类别', () => {
  const host = createPlatformHost();
  assert.throws(
    () => host.labs.registerAdapter('sqlserver-prod', { mode: 'real-live-sqlserver', execute: () => {} }),
    /严禁直接连接真实 SQL Server/,
  );
  host.labs.registerAdapter('db-sandbox', {
    mode: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
    execute: (input) => ({ rows: input.value * 2 }),
  });
  const adapter = host.labs.getAdapter('db-sandbox');
  assert.equal(adapter.execute({ value: 5 }).rows, 10);
});

await runCase('7. 学生实验记录 schema:5 与隐私/密钥安全拦截', () => {
  const host = createPlatformHost();
  const snap = host.records.createSnapshot({
    courseId: 'db-2026',
    episodeId: 'E17',
    storyState: { act: 2 },
    practiceState: { avgDenominator: 0 },
    viewState: { fontScale: 'projector' },
  });
  assert.equal(snap.schema, ARCHIVE_SCHEMA_VERSION);
  assert.equal(snap.scope.classId, null);
  host.records.save('run:E17', snap);
  assert.deepEqual(host.records.load('run:E17', 'db-2026', 'E17').practice, { avgDenominator: 0 });
  assert.equal(host.records.load('run:E17', 'db-2026', 'E18'), null, '跨课读取必须返回 null');

  assert.throws(() => assertNoSensitiveData({ studentName: '张三' }), /安全拦截/);
  assert.throws(() => assertNoSensitiveData({ realScore: 95 }), /安全拦截/);
  assert.throws(() => assertNoSensitiveData({ note: 'sk-1234567890abcdef123456' }), /疑似明文密钥/);
});

await runCase('8. 语音仅规范百炼 TTS，无本地推理，离线自动降级字幕', () => {
  const host = createPlatformHost();
  const st = host.audio.getStatus();
  assert.equal(st.provider, 'alibaba-bailian-tts-only');
  assert.equal(st.localInferenceAllowed, false);

  const fallback = host.audio.playLine({ lineId: 'E02-01', speaker: '陈一航', text: '台账对不上了' });
  assert.equal(fallback.mode, 'subtitle-offline-fallback');

  const wav = host.audio.playLine({
    lineId: 'E24-01',
    speaker: '许岚',
    text: '先看陆工留下的便签',
    pregeneratedWavUrl: '/data/audio/sample.wav',
  });
  assert.equal(wav.mode, 'pregenerated-wav');
});

await runCase('9. 师生视图资料隔离过滤（student 视图彻底剔除教师指南/脚本/答案）', () => {
  assert.equal(isTeacherOnlyPath('courses/E24/teacher-guide.md'), true);
  assert.equal(isTeacherOnlyPath('courses/E24/lab/08-权限与视图验证.sql'), true);
  assert.equal(isTeacherOnlyPath('courses/E24/lab/99-清理实验环境.sql'), true);
  assert.equal(isTeacherOnlyPath('courses/E24/student-handbook.md'), false);

  const mockBundle = {
    id: 'E24',
    data: {
      lesson: { id: 'E24', teacherOnlyFiles: ['lab/08-权限验证.sql'], teacherNotes: '内部提示' },
      acceptance: { checklist: ['核对四表'], teacherReferenceAnswer: '秘密答案' },
    },
    docs: {
      studentHandbook: { filename: 'student-handbook.md', isTeacherOnly: false, content: '安全内容' },
      teacherGuide: { filename: 'teacher-guide.md', isTeacherOnly: true, content: '教师走课' },
    },
    subdirs: {
      lab: [
        { name: '01-建库.sql', path: 'courses/E24/lab/01-建库.sql', isTeacherOnly: false },
        { name: '08-权限.sql', path: 'courses/E24/lab/08-权限.sql', isTeacherOnly: true },
      ],
    },
  };

  const studentView = filterBundleForView(mockBundle, 'student');
  assert.ok(studentView.docs.studentHandbook);
  assert.equal(studentView.docs.teacherGuide, undefined);
  assert.equal(studentView.subdirs.lab.length, 1);
  assert.equal(studentView.data.lesson.teacherOnlyFiles, undefined);
  assert.equal(studentView.data.acceptance.teacherReferenceAnswer, undefined);
});

await runCase('10. course-loader.mjs 磁盘扫描接口可正常执行并返回 24 课槽位', async () => {
  const index = await discoverCourses(SWARM_ROOT);
  assert.equal(index.ok, true);
  assert.equal(index.total, 24);
  assert.equal(index.courses.length, 24);
  assert.equal(index.courses[0].id, 'E01');
  assert.equal(index.courses[23].id, 'E24');
});

console.log(`\n契约测试完成：PASS=${passed}, FAIL=${failed}`);
if (failed > 0) process.exit(1);
