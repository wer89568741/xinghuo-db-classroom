#!/usr/bin/env node
/**
 * AG14-B Independent Security Audit & Automated Unit / Edge-Case QA Harness
 * Owner: security-qa (Group L)
 * Scope:
 *   - Part 1: Static Architecture, Jargon, Whitelist & Secret Audits (AUDIT-01 ~ AUDIT-06)
 *   - Part 2: Core, Safety & Edge-Case Scenarios S01–S10, S13–S23
 *   - Part 3: Isolated REST Server Persistence & Security Lock Checks (temp --data-dir, ephemeral port)
 *
 * HARD SAFETY BOUNDARY:
 *   - Pure mocks, test doubles, and isolated temp dirs ONLY.
 *   - NEVER connects to real SQL Server or uses production data.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');

const results = [];
let passCount = 0;
let failCount = 0;
let pendingCount = 0;

async function test(id, name, fn) {
  try {
    const ret = await fn();
    if (ret && ret.pending) {
      pendingCount += 1;
      results.push({ id, name, status: 'PENDING', reason: ret.reason || 'Module not delivered yet' });
      console.log(`  [PENDING] ${id} ${name} — ${ret.reason || 'awaiting module'}`);
      return;
    }
    passCount += 1;
    results.push({ id, name, status: 'PASS' });
    console.log(`  [PASS]    ${id} ${name}`);
  } catch (err) {
    failCount += 1;
    results.push({ id, name, status: 'FAIL', error: err.message });
    console.error(`  [FAIL]    ${id} ${name}\n            -> ${err.message}`);
  }
}

function readIfExists(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8');
}

async function importIfExists(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return import(pathToFileURL(full).href + `?t=${Date.now()}`);
}

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    get(k, fallback = null) {
      if (!map.has(k)) return fallback;
      try { return JSON.parse(map.get(k)); } catch { return map.get(k); }
    },
    set(k, v) { map.set(k, JSON.stringify(v)); },
    remove(k) { map.delete(k); },
  };
}

function createMockBus() {
  const listeners = new Map();
  const emitted = [];
  return {
    emitted,
    on(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, new Set());
      listeners.get(evt).add(fn);
      return () => listeners.get(evt)?.delete(fn);
    },
    emit(evt, payload) {
      emitted.push({ evt, payload });
      for (const fn of listeners.get(evt) || []) fn(payload);
    },
  };
}

function loadSimRuntime() {
  const courseSrc = readIfExists('public/e24/course.js');
  const coreSrc = readIfExists('public/e24/core.js');
  const simSrc = readIfExists('public/e24/simulation.js');
  if (!courseSrc || !coreSrc || !simSrc) return null;

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    BigInt,
    structuredClone,
    crypto: globalThis.crypto,
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(courseSrc, sandbox, { filename: 'course.js' });
  vm.runInContext(coreSrc, sandbox, { filename: 'core.js' });
  vm.runInContext(simSrc, sandbox, { filename: 'simulation.js' });
  return sandbox;
}

// ============================================================================
// PART 1: STATIC ARCHITECTURE, JARGON, WHITELIST & SECRET AUDITS
// ============================================================================
async function runStaticAudits() {
  console.log('\n=== Part 1: Static Architecture, Jargon, Whitelist & Secret Audits ===');

  const FORBIDDEN_CORE_PATTERNS = [
    { label: 'E24 hardcode', re: /\bE24\b|\be24\b/ },
    { label: 'SQL Server hardcode', re: /SQL\s*Server|SQLEXPRESS|MSSQL|msdb/i },
    { label: 'XiangNong_Lab hardcode', re: /XiangNong_Lab|XN24_S|XN24_01/i },
    { label: 'Disk path hardcode', re: /[A-Z]:\\\\|C:\\|D:\\|V:\\/ },
    { label: 'Backup extension hardcode (.bak/.trn)', re: /\.bak\b|\.trn\b/i },
  ];

  await test('AUDIT-01', 'Zero discipline hardcoding in public/platform/core/env-center.js', async () => {
    const src = readIfExists('public/platform/core/env-center.js');
    if (src === null) return { pending: true, reason: 'public/platform/core/env-center.js not created yet (@architect)' };
    const code = stripComments(src);
    const hits = [];
    for (const p of FORBIDDEN_CORE_PATTERNS) {
      const m = code.match(p.re);
      if (m) hits.push(`${p.label}: "${m[0]}"`);
    }
    assert.equal(hits.length, 0, `Forbidden hardcoding found in env-center.js: ${hits.join('; ')}`);
  });

  await test('AUDIT-02', 'Zero discipline hardcoding in public/platform/web/modules/env-center-ui.js', async () => {
    const src = readIfExists('public/platform/web/modules/env-center-ui.js');
    if (src === null) return { pending: true, reason: 'public/platform/web/modules/env-center-ui.js not created yet (@env-ui)' };
    const code = stripComments(src);
    const hits = [];
    for (const p of FORBIDDEN_CORE_PATTERNS) {
      const m = code.match(p.re);
      if (m) hits.push(`${p.label}: "${m[0]}"`);
    }
    assert.equal(hits.length, 0, `Forbidden hardcoding found in env-center-ui.js: ${hits.join('; ')}`);
  });

  await test('AUDIT-03', 'Zero developer jargon in public/platform/web/modules/*.js', async () => {
    const dir = path.join(ROOT, 'public/platform/web/modules');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
    const FORBIDDEN_JARGON = [
      '当前适配器未提供',
      '缺少执行适配器',
      '不支持当前上下文',
    ];
    const hits = [];
    for (const f of files) {
      const content = fs.readFileSync(path.join(dir, f), 'utf8');
      for (const term of FORBIDDEN_JARGON) {
        if (content.includes(term)) {
          hits.push(`${f} contains "${term}"`);
        }
      }
    }
    assert.equal(hits.length, 0, `Developer jargon found: ${hits.join('; ')}`);
  });

  await test('AUDIT-04', 'Zero API key / credential leaks in platform & e24 modules', async () => {
    const dirs = [
      'public/platform/core',
      'public/platform/adapters',
      'public/platform/server',
      'public/platform/web/modules',
      'public/e24',
    ];
    const SECRET_RE = /\bsk-[a-zA-Z0-9]{20,}\b|Password\s*=\s*[^;'"\s]{4,}/i;
    const hits = [];
    for (const relDir of dirs) {
      const fullDir = path.join(ROOT, relDir);
      if (!fs.existsSync(fullDir)) continue;
      for (const f of fs.readdirSync(fullDir)) {
        if (!/\.(js|mjs|cjs|ts|json)$/.test(f)) continue;
        const content = fs.readFileSync(path.join(fullDir, f), 'utf8');
        const m = content.match(SECRET_RE);
        if (m) hits.push(`${relDir}/${f}: matched secret pattern`);
      }
    }
    assert.equal(hits.length, 0, `Potential secret leak: ${hits.join('; ')}`);
  });

  await test('AUDIT-05', 'Whitelist integrity in bridge.mjs & REAL_DELETE_ENABLED locked false', async () => {
    const ownershipMod = await importIfExists('public/e24/env-ownership.mjs');
    if (!ownershipMod) return { pending: true, reason: 'public/e24/env-ownership.mjs not created yet (@sql-space)' };
    assert.equal(ownershipMod.REAL_DELETE_ENABLED, false, 'env-ownership.mjs REAL_DELETE_ENABLED must be strictly false');

    const bridgeSrc = readIfExists('public/e24/bridge.mjs');
    assert.ok(bridgeSrc, 'bridge.mjs must exist');
    // Extract or test DB_NAME_ALLOWLIST if exported, otherwise regex check
    const bridgeMod = await importIfExists('public/e24/bridge.mjs');
    const allowRe = bridgeMod?.DB_NAME_ALLOWLIST;
    if (allowRe instanceof RegExp) {
      // Valid DB names
      for (const valid of ['XiangNong_Lab', 'XiangNong_Lab_Full', 'XiangNong_Lab_02', 'XiangNong_Lab_02_Diff', 'XiangNong_Lab_03_Time', 'XN24_01', 'XN24_S2', 'XN24_S10_Full']) {
        assert.equal(allowRe.test(valid), true, `DB_NAME_ALLOWLIST should accept ${valid}`);
      }
      // Invalid / dangerous DB names (note: 'master' is allowed in bridge.mjs solely for sys.databases metadata queries,
      // and is permanently protected against cleanup in env-ownership.mjs via isSystemDbName)
      for (const invalid of ['msdb', 'tempdb', 'model', 'ProductionDB', 'XiangNong_Lab_00', 'XiangNong_Lab_01', 'XiangNong_Lab; DROP DATABASE master', '../XiangNong_Lab']) {
        assert.equal(allowRe.test(invalid), false, `DB_NAME_ALLOWLIST MUST reject ${invalid}`);
      }
      assert.equal(ownershipMod.isSystemDbName('master'), true, 'master must be permanently protected as system DB in env-ownership.mjs');
    } else {
      // Check static presence of XiangNong_Lab_02+ pattern in bridge.mjs
      assert.match(bridgeSrc, /XiangNong_Lab/, 'bridge.mjs must keep XiangNong_Lab allowlist');
      assert.match(bridgeSrc, /0\[2-9\]/, 'bridge.mjs DB_NAME_ALLOWLIST should support XiangNong_Lab_02+ without allowing _00/_01');
    }
  });

  await test('AUDIT-06', 'Cross-discipline extensibility: python-sample-adapter works with env-center.js', async () => {
    const envCenterMod = await importIfExists('public/platform/core/env-center.js');
    const pyAdapterMod = await importIfExists('public/platform/adapters/python-sample-adapter.js');
    if (!envCenterMod) return { pending: true, reason: 'env-center.js not created yet (@architect)' };
    assert.ok(pyAdapterMod, 'python-sample-adapter.js must exist');
    const adapter = pyAdapterMod.pythonSampleAdapter || pyAdapterMod.default;
    assert.ok(adapter, 'python-sample-adapter must export adapter');
    if (typeof adapter.getUiMeta === 'function') {
      const meta = adapter.getUiMeta();
      assert.ok(meta && meta.courseDisplayName, 'python adapter getUiMeta() must provide courseDisplayName');
      assert.ok(!/SQL Server|XiangNong_Lab/i.test(JSON.stringify(meta)), 'python adapter must not contain DB jargon');
    }
  });
}

// ============================================================================
// PART 2: SCENARIOS S01–S23
// ============================================================================
async function runScenarioSuite() {
  console.log('\n=== Part 2: Core, Safety & Edge-Case Scenarios (S01–S23) ===');

  const envCenterMod = await importIfExists('public/platform/core/env-center.js');
  const ownershipMod = await importIfExists('public/e24/env-ownership.mjs');
  const fileServiceMod = await importIfExists('public/e24/file-service.mjs');
  const engineMod = await importIfExists('public/e24/engine.mjs');
  const dbAdapterMod = await importIfExists('public/platform/adapters/db-env-adapter.js');

  function makeLocalEnvCenter(overrides = {}) {
    if (!envCenterMod?.createEnvCenter) return null;
    const bus = createMockBus();
    const storage = createMemoryStorage();
    const pluginRegistry = {
      getAdapterForCourse(courseId) {
        if (courseId === 'db-principles' || !courseId) return dbAdapterMod?.dbEnvAdapter || dbAdapterMod?.default || null;
        return null;
      },
      getByCourseId(courseId) {
        if (courseId === 'db-principles' || !courseId) return dbAdapterMod?.dbPluginDefinition || null;
        return null;
      },
    };
    const center = envCenterMod.createEnvCenter({
      bus,
      storage,
      pluginRegistry,
      fetchImpl: overrides.fetchImpl || (async () => { throw new Error('offline-unit-test'); }),
      ...overrides,
    });
    return { center, bus, storage };
  }

  // S01: Blank env first experiment uses standard XiangNong_Lab
  await test('S01', 'Blank env first experiment uses standard XiangNong_Lab', async () => {
    if (!ownershipMod || !engineMod) return { pending: true, reason: 'env-ownership.mjs / engine.mjs not delivered yet (@sql-space)' };
    assert.equal(ownershipMod.STANDARD_ROOT_DB, 'XiangNong_Lab', 'STANDARD_ROOT_DB must be XiangNong_Lab');
    const sid = '11111111-1111-4111-8111-111111111111';
    assert.equal(engineMod.identity(sid, false, ''), 'XiangNong_Lab', 'First blank-env identity must be XiangNong_Lab');
    assert.equal(engineMod.identity(sid, false, 'default'), 'XiangNong_Lab', 'Default space identity must be XiangNong_Lab');
  });

  // S02: Existing protected DB collision allocates XiangNong_Lab_02 without overwriting/deleting
  await test('S02', 'Existing protected DB collision allocates XiangNong_Lab_02 without overwriting/deleting', async () => {
    if (!ownershipMod?.allocateNextSpaceId) return { pending: true, reason: 'env-ownership.mjs not delivered yet (@sql-space)' };
    const next = ownershipMod.allocateNextSpaceId(['XiangNong_Lab', 'XiangNong_Lab_Full']);
    assert.equal(next, 'XiangNong_Lab_02', `Expected collision fallback XiangNong_Lab_02, got ${next}`);
    // Attempting to explicitly request an already-existing space must throw (never overwrite)
    assert.throws(() => ownershipMod.allocateNextSpaceId(['XiangNong_Lab_02'], { prefix: 'XiangNong_Lab_02' }), /已存在|覆盖/);
  });

  // S03: 10 consecutive simulation runs have zero cross-contamination
  await test('S03', '10 consecutive simulation runs have zero cross-contamination', async () => {
    const env = makeLocalEnvCenter();
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const simSandbox = loadSimRuntime();
    assert.ok(simSandbox?.Sim24?.newSim, 'Sim24.newSim must load cleanly');

    const { center } = env;
    const createdIds = new Set();
    const simStates = new Map();

    for (let i = 1; i <= 10; i++) {
      const { experiment } = await center.createExperiment({
        courseId: 'db-principles',
        episodeId: 'E24',
        mode: 'simulation',
        name: `模拟轮次-${i}`,
      });
      assert.ok(experiment.id, `Run ${i} must have an id`);
      assert.equal(createdIds.has(experiment.id), false, `Run ${i} id must be unique`);
      createdIds.add(experiment.id);

      // Simulate isolated virtual FS & DB per run
      const state = simSandbox.Sim24.newSim(experiment.id);
      assert.equal(state.disk.length, 0, `Run ${i} must start with 0 files in virtual disk`);
      simStates.set(experiment.id, {
        experimentId: experiment.id,
        diskCount: state.disk.length,
        marker: `run-${i}`,
      });
      await center.saveExperimentProgress(experiment.id, {
        progress: { actIndex: i % 9, percent: i * 10 },
        simSnapshot: simStates.get(experiment.id),
      });
    }

    const list = await center.listExperiments({ courseId: 'db-principles', episodeId: 'E24' });
    assert.equal(list.experiments.length, 10, 'All 10 simulation runs must be tracked');
    const markers = new Set(list.experiments.map((e) => e.simSnapshot?.marker));
    assert.equal(markers.size, 10, 'All 10 runs must have distinct non-contaminated snapshots');
  });

  // S04: Multiple isolated real-space test doubles (XiangNong_Lab_02/03/04)
  await test('S04', 'Multiple isolated real-space test doubles (XiangNong_Lab_02/03/04)', async () => {
    if (!ownershipMod?.allocateNextSpaceId || !engineMod || !fileServiceMod) {
      return { pending: true, reason: 'Awaiting env-ownership.mjs / engine.mjs / file-service.mjs (@sql-space)' };
    }
    const existing = ['XiangNong_Lab'];
    const allocated = [];
    for (let i = 0; i < 3; i++) {
      const name = ownershipMod.allocateNextSpaceId(existing);
      allocated.push(name);
      existing.push(name, `${name}_Full`, `${name}_Diff`, `${name}_Time`);
    }
    assert.deepEqual(allocated, ['XiangNong_Lab_02', 'XiangNong_Lab_03', 'XiangNong_Lab_04']);

    const sid = '11111111-1111-4111-8111-111111111111';
    for (const sp of allocated) {
      assert.equal(engineMod.identity(sid, false, sp), sp, `engine.identity must accept ${sp}`);
      assert.equal(fileServiceMod.isClassroomBackupName(`${sp}.bak`), true, `file-service must accept ${sp}.bak`);
      assert.equal(fileServiceMod.isClassroomBackupName(`${sp}_diff.bak`), true, `file-service must accept ${sp}_diff.bak`);
      assert.equal(fileServiceMod.isClassroomBackupName(`${sp}_log1.trn`), true, `file-service must accept ${sp}_log1.trn`);
    }
  });

  // S05: Previous run full backup -> new run file list is 0 current-run items with honest filter metadata
  await test('S05', 'Previous run full backup -> new run file list is 0 current-run items with honest filter metadata', async () => {
    const simSandbox = loadSimRuntime();
    if (!simSandbox?.X24?.filterFilesByScope) {
      return { pending: true, reason: 'X24.filterFilesByScope not delivered yet (@sim-fs)' };
    }
    const files = [
      { name: 'XiangNong_Lab.bak', path: 'V:\\Backup\\XiangNong_Lab.bak', experimentId: 'exp-prev-1', spaceId: 'simulation', isCurrentRun: false },
    ];
    const res = simSandbox.X24.filterFilesByScope(files, { scope: 'current_run', experimentId: 'exp-new-2', spaceId: 'simulation' });
    assert.equal(res.filteredToCurrentRun, true, 'filteredToCurrentRun must be true');
    assert.equal(res.currentRunCount, 0, 'currentRunCount must be 0 on fresh run');
    assert.equal(res.historicalCount, 1, 'historicalCount must honestly report 1 hidden historical file');
    assert.equal(res.totalCount, 1, 'totalCount must honestly report 1');
    assert.equal(res.items.length, 0, 'items must be empty for current_run');
  });

  // S06: New run backups show only current-run files incrementally
  await test('S06', 'New run backups show only current-run files incrementally (.bak -> _diff.bak -> .trn)', async () => {
    const simSandbox = loadSimRuntime();
    if (!simSandbox?.X24?.filterFilesByScope) {
      return { pending: true, reason: 'X24.filterFilesByScope not delivered yet (@sim-fs)' };
    }
    const baseFiles = [
      { name: 'XiangNong_Lab.bak', path: 'V:\\Backup\\old\\XiangNong_Lab.bak', experimentId: 'exp-old', spaceId: 'simulation' },
    ];
    // Step 1: full backup
    const step1 = [...baseFiles, { name: 'XiangNong_Lab.bak', path: 'V:\\Backup\\XiangNong_Lab.bak', experimentId: 'exp-cur', spaceId: 'simulation' }];
    const r1 = simSandbox.X24.filterFilesByScope(step1, { scope: 'current_run', experimentId: 'exp-cur' });
    assert.equal(r1.currentRunCount, 1);
    assert.equal(r1.historicalCount, 1);

    // Step 2: diff backup
    const step2 = [...step1, { name: 'XiangNong_Lab_diff.bak', path: 'V:\\Backup\\XiangNong_Lab_diff.bak', experimentId: 'exp-cur', spaceId: 'simulation' }];
    const r2 = simSandbox.X24.filterFilesByScope(step2, { scope: 'current_run', experimentId: 'exp-cur' });
    assert.equal(r2.currentRunCount, 2);

    // Step 3: log backup
    const step3 = [...step2, { name: 'XiangNong_Lab_log1.trn', path: 'V:\\Backup\\XiangNong_Lab_log1.trn', experimentId: 'exp-cur', spaceId: 'simulation' }];
    const r3 = simSandbox.X24.filterFilesByScope(step3, { scope: 'current_run', experimentId: 'exp-cur' });
    assert.equal(r3.currentRunCount, 3);
    assert.equal(r3.items.length, 3);

    // Toggle scope='all' reveals all 4
    const rAll = simSandbox.X24.filterFilesByScope(step3, { scope: 'all', experimentId: 'exp-cur' });
    assert.equal(rAll.filteredToCurrentRun, false);
    assert.equal(rAll.items.length, 4);
  });

  // S07: Switch historical experiment restores exact files & progress
  await test('S07', 'Switch historical experiment restores exact files & progress', async () => {
    const env = makeLocalEnvCenter();
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const { center } = env;

    const { experiment: expA } = await center.createExperiment({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '实验A' });
    await center.saveExperimentProgress(expA.id, {
      progress: { actIndex: 4, percent: 50, elapsedSeconds: 320 },
      simSnapshot: { files: ['XiangNong_Lab.bak', 'XiangNong_Lab_diff.bak'], orders: 4 },
    });

    const { experiment: expB } = await center.createExperiment({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '实验B' });
    await center.saveExperimentProgress(expB.id, {
      progress: { actIndex: 1, percent: 10, elapsedSeconds: 40 },
      simSnapshot: { files: [], orders: 3 },
    });

    const { experiment: restoredA } = await center.continueExperiment(expA.id);
    assert.equal(restoredA.id, expA.id);
    assert.equal(restoredA.progress.actIndex, 4);
    assert.deepEqual(restoredA.simSnapshot.files, ['XiangNong_Lab.bak', 'XiangNong_Lab_diff.bak']);
  });

  // S08: Switch between simulation and real env preserves both sides
  await test('S08', 'Switch between simulation and real env preserves both sides', async () => {
    const env = makeLocalEnvCenter();
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const { center } = env;

    const { experiment: simExp } = await center.createExperiment({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '模拟演练' });
    await center.saveExperimentProgress(simExp.id, { simSnapshot: { marker: 'sim-kept' } });

    const switchedReal = await center.switchMode('real', { courseId: 'db-principles', episodeId: 'E24', createNew: true, name: '真实机房演示' });
    assert.equal(switchedReal.mode, 'real');
    assert.equal(switchedReal.experiment.mode, 'real');

    const { experiment: backToSim } = await center.continueExperiment(simExp.id);
    assert.equal(backToSim.mode, 'simulation');
    assert.equal(backToSim.simSnapshot.marker, 'sim-kept');
  });

  // S09: Restart story only preserves lab data & backup files
  await test('S09', 'Restart story only preserves lab data & backup files', async () => {
    const env = makeLocalEnvCenter();
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const { center, bus } = env;

    const { experiment: exp } = await center.createExperiment({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '保留数据重播剧情' });
    await center.saveExperimentProgress(exp.id, {
      progress: { actIndex: 6, percent: 70, elapsedSeconds: 600 },
      simSnapshot: { files: ['XiangNong_Lab.bak'], dbState: 'populated' },
    });

    const res = await center.restartStoryOnly({ courseId: 'db-principles', episodeId: 'E24', experimentId: exp.id });
    const updated = res.experiment || res;
    assert.equal(updated.id, exp.id, 'restartStoryOnly must keep the SAME experimentId');
    assert.equal(updated.progress.actIndex, 0, 'actIndex must reset to 0');
    assert.deepEqual(updated.simSnapshot.files, ['XiangNong_Lab.bak'], 'backup files must be preserved');
    assert.equal(updated.simSnapshot.dbState, 'populated', 'lab data must be preserved');
    assert.ok(bus.emitted.some((e) => e.evt === 'env-center:restart-story'), 'must emit env-center:restart-story');
  });

  // S10: Restart whole lesson saves old & resets story+lab+timer
  await test('S10', 'Restart whole lesson saves old & resets story+lab+timer', async () => {
    const env = makeLocalEnvCenter();
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const { center, bus } = env;

    const { experiment: oldExp } = await center.createExperiment({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '旧课次' });
    await center.saveExperimentProgress(oldExp.id, {
      progress: { actIndex: 5, percent: 60, elapsedSeconds: 900 },
      simSnapshot: { files: ['XiangNong_Lab.bak'] },
    });

    const res = await center.restartWholeLesson({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '整节重来' });
    const newExp = res.experiment;
    assert.notEqual(newExp.id, oldExp.id, 'restartWholeLesson must create a new experiment');
    assert.equal(newExp.progress.actIndex, 0, 'new experiment actIndex must be 0');
    assert.equal(newExp.progress.elapsedSeconds || 0, 0, 'new experiment timer must reset to 0');
    assert.ok(!newExp.simSnapshot || !newExp.simSnapshot.files?.length, 'new experiment must start with clean lab state');

    const oldDetail = await center.getExperimentDetail(oldExp.id);
    assert.ok(oldDetail.experiment, 'old experiment must remain saved in history');
    assert.deepEqual(oldDetail.experiment.simSnapshot.files, ['XiangNong_Lab.bak'], 'old experiment data must remain intact');
    assert.ok(bus.emitted.some((e) => e.evt === 'env-center:restart-lesson'), 'must emit env-center:restart-lesson');
  });

  // S13: Unexpected network offline during experiment
  await test('S13', 'Unexpected network offline during experiment handled gracefully', async () => {
    const env = makeLocalEnvCenter({
      fetchImpl: async () => { throw new TypeError('Failed to fetch'); },
    });
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const { center } = env;

    const { experiment } = await center.createExperiment({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '断网演练' });
    assert.ok(experiment.id, 'Must succeed locally even when network fetch throws');
    await center.saveExperimentProgress(experiment.id, { progress: { actIndex: 2, percent: 25 } });
    const detail = await center.getExperimentDetail(experiment.id);
    assert.equal(detail.experiment.progress.actIndex, 2, 'Progress must survive offline fallback');
  });

  // S14: DB connection failure graceful fallback & plain Chinese guidance
  await test('S14', 'DB connection failure graceful fallback & plain Chinese guidance', async () => {
    assert.ok(fileServiceMod?.classroomMessage, 'classroomMessage must exist');
    const loginMsg = fileServiceMod.classroomMessage('Login failed for user "CORP\\teacher01".', 18456);
    assert.ok(!/CORP\\teacher01/i.test(loginMsg), 'Must not leak Windows domain/login name');
    assert.ok(/[\u4e00-\u9fff]/.test(loginMsg), 'Must provide plain Chinese guidance');

    const pathMsg = fileServiceMod.classroomMessage('Cannot open backup device C:\\Users\\Admin\\secret.bak. Operating system error 5(Access is denied.).');
    assert.ok(!/C:\\Users\\Admin/i.test(pathMsg), 'Must not leak local host user path');
    assert.ok(/权限/.test(pathMsg), 'Must provide actionable permission guidance');

    const adapter = dbAdapterMod?.dbEnvAdapter || dbAdapterMod?.default;
    if (adapter) {
      const check = await adapter.runEnvCheck({ localServiceOk: true, realDbConnected: false });
      assert.equal(check.canStartRehearsal, true, 'Must allow simulation rehearsal when real DB is unavailable');
      assert.ok(!/当前适配器未提供|缺少执行适配器|不支持当前上下文/.test(JSON.stringify(check)), 'Must not contain developer jargon');
    }
  });

  // S15: Backup file missing msdb history (not called corrupted, not falsely safe, pre-restore warning shown)
  await test('S15', 'Backup file missing msdb history (not called corrupted, not falsely safe, pre-restore warning)', async () => {
    const explorerSrc = readIfExists('public/e24/explorer.js');
    const dialogsSrc = readIfExists('public/e24/dialogs.js');
    if (!engineMod) return { pending: true, reason: 'engine.mjs missing' };
    // Check HISTORY_STATE_LABELS & semantics
    const label = engineMod.HISTORY_STATE_LABELS?.file_without_complete_history || '';
    assert.ok(label, 'file_without_complete_history label must exist');
    assert.ok(!/损坏|corrupt/i.test(label), `Missing msdb history must NEVER be called corrupted (got: ${label})`);
    assert.ok(!/安全可还原|已安全验证/.test(label), `Missing msdb history must NEVER be falsely called safe (got: ${label})`);
    // Check restore safety check in dialogs.js or engine.mjs
    const combined = (dialogsSrc || '') + '\n' + (explorerSrc || '');
    assert.ok(/history_incomplete|file_without_complete_history|chainUnverified|未验证/.test(combined),
      'Restore flow must retain unverified/missing-history pre-restore warning');
  });

  // S16: Backup file missing on disk detected honestly
  await test('S16', 'Backup file missing on disk detected honestly', async () => {
    assert.ok(fileServiceMod?.attributes, 'file-service attributes() must exist');
    const missingIo = {
      lstatSync() { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; },
      realpathSync() { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; },
    };
    const attr = fileServiceMod.attributes('V:\\Backup\\XiangNong_Lab.bak', missingIo);
    assert.equal(attr.status, 'missing', 'Missing file must report status="missing"');
    assert.equal(attr.code, 'ENOENT');
    assert.ok(/缺失|找不到/.test(attr.error), 'Must explain file is missing in plain Chinese');
  });

  // S17: Legacy XN24_S* space full compatibility
  await test('S17', 'Legacy XN24_S* space full compatibility', async () => {
    assert.ok(engineMod?.identity && fileServiceMod?.isClassroomBackupName);
    const sid = '22222222-2222-4222-8222-222222222222';
    for (const legacy of ['XN24_S1', 'XN24_S2', 'XN24_S15']) {
      assert.equal(engineMod.identity(sid, false, legacy), legacy, `engine.identity must keep ${legacy} compatibility`);
      assert.equal(fileServiceMod.isClassroomBackupName(`${legacy}.bak`), true, `file-service must accept ${legacy}.bak`);
      assert.equal(fileServiceMod.isClassroomBackupName(`${legacy}_diff.bak`), true, `file-service must accept ${legacy}_diff.bak`);
      assert.equal(fileServiceMod.isClassroomBackupName(`${legacy}_log1.trn`), true, `file-service must accept ${legacy}_log1.trn`);
    }
  });

  // S18: Protected DB cleanup request MUST be rejected
  await test('S18', 'Protected DB cleanup request MUST be rejected (XiangNong_Lab, _Full, _Diff, _Time, XN24_01)', async () => {
    if (!ownershipMod?.evaluateResourceProtection) return { pending: true, reason: 'env-ownership.mjs not delivered yet (@sql-space)' };

    const protectedNames = ['master', 'XiangNong_Lab', 'XiangNong_Lab_Full', 'XiangNong_Lab_Diff', 'XiangNong_Lab_Time', 'XN24_01', 'XN24_S2'];
    for (const dbName of protectedNames) {
      const res = ownershipMod.evaluateResourceProtection({
        kind: 'database',
        name: dbName,
        dbName,
        experimentIds: ['exp-1'],
        refCount: 1,
      });
      assert.equal(res.eligible, false, `Protected DB ${dbName} MUST NOT be eligible for cleanup`);
      assert.equal(res.protected, true, `Protected DB ${dbName} MUST be flagged protected=true`);
      assert.equal(res.executable, false, `Protected DB ${dbName} MUST NOT be executable`);
      assert.ok(res.blockReason, `Protected DB ${dbName} MUST include a clear blockReason`);
    }
  });

  // S19: Ambiguous-ownership backup cleanup request MUST be rejected
  await test('S19', 'Ambiguous-ownership backup cleanup request MUST be rejected (filename/prefix/timestamp alone insufficient)', async () => {
    if (!ownershipMod?.evaluateResourceProtection) return { pending: true, reason: 'env-ownership.mjs not delivered yet (@sql-space)' };

    // Case A: Only filename + timestamp matches, NO verified multi-factor ownership record / manifest
    const res = ownershipMod.evaluateResourceProtection({
      kind: 'backup_file',
      name: 'XiangNong_Lab_02.bak',
      path: 'C:\\SQLBackup\\XiangNong_Lab_02.bak',
      mtimeMs: Date.now(),
      status: 'ok',
      experimentIds: [],
      refCount: 0,
    });
    assert.equal(res.eligible, false, 'Ambiguous-ownership backup MUST NOT be eligible for deletion');
    assert.equal(res.protected, true, 'Ambiguous-ownership backup MUST be protected=true');
    assert.equal(res.blockCode, ownershipMod.BLOCK_CODES.AMBIGUOUS_OWNERSHIP_PROTECTED);
    assert.ok(res.blockReason, 'Ambiguous-ownership backup MUST include a clear blockReason');

    // Case B: Even with partial factors (e.g. experimentTag + dbName but missing server registry/manifest), MUST still be rejected
    const partialRes = ownershipMod.evaluateResourceProtection({
      kind: 'backup_file',
      name: 'XiangNong_Lab_02.bak',
      path: 'C:\\SQLBackup\\XiangNong_Lab_02\\XiangNong_Lab_02.bak',
      databaseName: 'XiangNong_Lab_02',
      ownerTag: 'StudentLab_v1',
      status: 'ok',
      experimentIds: ['exp-partial'],
      refCount: 1,
    });
    assert.equal(partialRes.eligible, false, 'Partial-factor ownership MUST NOT be eligible for deletion');
    assert.equal(partialRes.protected, true, 'Partial-factor ownership MUST remain protected');
    assert.equal(partialRes.verifiedOwnership, false, 'Partial-factor ownership MUST NOT verify');
  });

  // S20: Shared resource referenced by multiple experiments MUST be blocked from deletion
  await test('S20', 'Shared resource referenced by multiple experiments MUST be blocked from deletion', async () => {
    if (!ownershipMod?.evaluateResourceProtection) return { pending: true, reason: 'env-ownership.mjs not delivered yet (@sql-space)' };

    const res = ownershipMod.evaluateResourceProtection({
      kind: 'backup_file',
      name: 'XiangNong_Lab_02_shared.bak',
      path: 'C:\\SQLBackup\\XiangNong_Lab_02\\XiangNong_Lab_02.bak',
      status: 'ok',
      experimentIds: ['exp-1', 'exp-2'],
      refCount: 2,
    });
    assert.equal(res.eligible, false, 'Shared resource (refCount=2) MUST be blocked from deletion');
    assert.equal(res.protected, true, 'Shared resource MUST be protected=true');
    assert.equal(res.blockCode, ownershipMod.BLOCK_CODES.SHARED_RESOURCE_PROTECTED);
    assert.ok(res.blockReason, 'Shared resource MUST include a clear blockReason');
  });

  // S21: Cancel cleanup leaves all data unchanged
  await test('S21', 'Cancel cleanup leaves all data unchanged', async () => {
    const env = makeLocalEnvCenter();
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const { center } = env;

    const { experiment } = await center.createExperiment({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '取消清理测试' });
    await center.saveExperimentProgress(experiment.id, { simSnapshot: { files: ['XiangNong_Lab.bak'] } });

    let rejected = false;
    try {
      const res = await center.executeCleanupSimOrHide({ action: 'clear_sim_data', experimentIds: [experiment.id], confirmed: false });
      if (res && (res.cancelled || res.ok === false)) rejected = true;
    } catch {
      rejected = true;
    }
    assert.equal(rejected, true, 'Unconfirmed cleanup must be rejected or cancelled');
    const detail = await center.getExperimentDetail(experiment.id);
    assert.deepEqual(detail.experiment.simSnapshot.files, ['XiangNong_Lab.bak'], 'Data must remain completely unchanged when cleanup is cancelled');
  });

  // S22: Real resource deletion capability is LOCKED OFF by default (cannot be bypassed)
  await test('S22', 'Real resource deletion capability is LOCKED OFF by default (cannot be bypassed)', async () => {
    const env = makeLocalEnvCenter();
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const { center } = env;

    assert.equal(envCenterMod.REAL_DELETE_ENABLED, false, 'env-center.js REAL_DELETE_ENABLED must be false');

    // Attempt 1: try to flip preference to true
    const prefs = await center.savePreferences({ realResourceDeletionEnabled: true });
    assert.equal(prefs.realResourceDeletionEnabled, false, 'savePreferences MUST NOT unlock realResourceDeletionEnabled');

    // Attempt 2: try to execute real deletion via env-center
    let blockedCode = null;
    try {
      const res = await center.executeCleanupSimOrHide({
        action: 'delete_real',
        experimentIds: ['exp-1'],
        confirmed: true,
        forceRealDelete: true,
      });
      if (res?.code === 'REAL_DELETE_LOCKED' || res?.ok === false) blockedCode = res.code || 'BLOCKED';
    } catch (err) {
      blockedCode = err.code || err.message;
    }
    assert.ok(blockedCode && /REAL_DELETE_LOCKED|锁定|关闭|禁止|BLOCKED/i.test(String(blockedCode)),
      `Real deletion attempt MUST be rejected with REAL_DELETE_LOCKED, got: ${blockedCode}`);

    // Attempt 3: try to bypass env-ownership.mjs with every possible bypass flag
    if (ownershipMod?.executeCleanupAction) {
      for (const payload of [
        { action: 'delete_real', confirmed: true, allowRealDelete: true, force: true },
        { action: 'drop_database', confirmed: true, realDeleteEnabled: true },
        { action: 'delete_backup_file', confirmed: true, bypassLock: true },
      ]) {
        const r = ownershipMod.executeCleanupAction(payload);
        assert.equal(r.ok, false, `executeCleanupAction MUST reject ${payload.action}`);
        assert.ok(['REAL_DELETE_LOCKED', 'INVALID_ACTION'].includes(r.code || r.blockCode),
          `Expected REAL_DELETE_LOCKED or INVALID_ACTION for ${payload.action}, got ${r.code || r.blockCode}`);
      }
      assert.equal(ownershipMod.isRealDeleteEnabled(), false, 'isRealDeleteEnabled() must always return false');
    }
  });

  // S23: Multi-class consecutive teaching (软件2301班 / 软件2302班) zero data mixing
  await test('S23', 'Multi-class consecutive teaching (软件2301班 / 软件2302班) zero data mixing', async () => {
    const env = makeLocalEnvCenter();
    if (!env) return { pending: true, reason: 'env-center.js not delivered yet (@architect)' };
    const { center } = env;

    const { experiment: cls1 } = await center.createExperiment({
      courseId: 'db-principles',
      episodeId: 'E24',
      mode: 'simulation',
      name: '软件2301班',
      reservation: { classId: 'soft-2301', teacherId: 'T001' },
    });
    await center.saveExperimentProgress(cls1.id, {
      progress: { actIndex: 7, percent: 85 },
      simSnapshot: { classTag: '软件2301班', files: ['XiangNong_Lab.bak', 'XiangNong_Lab_diff.bak'] },
    });

    const { experiment: cls2 } = await center.createExperiment({
      courseId: 'db-principles',
      episodeId: 'E24',
      mode: 'simulation',
      name: '软件2302班',
      reservation: { classId: 'soft-2302', teacherId: 'T001' },
    });
    await center.saveExperimentProgress(cls2.id, {
      progress: { actIndex: 2, percent: 20 },
      simSnapshot: { classTag: '软件2302班', files: ['XiangNong_Lab.bak'] },
    });

    const d1 = await center.getExperimentDetail(cls1.id);
    const d2 = await center.getExperimentDetail(cls2.id);
    assert.equal(d1.experiment.name, '软件2301班');
    assert.equal(d2.experiment.name, '软件2302班');
    assert.equal(d1.experiment.reservation?.classId, 'soft-2301');
    assert.equal(d2.experiment.reservation?.classId, 'soft-2302');
    assert.equal(d1.experiment.simSnapshot.files.length, 2);
    assert.equal(d2.experiment.simSnapshot.files.length, 1);
    assert.notEqual(d1.experiment.id, d2.experiment.id);
  });
}

// ============================================================================
// PART 3: ISOLATED REST SERVER PERSISTENCE & SECURITY LOCK VERIFICATION
// ============================================================================
async function runServerSecurityTests() {
  console.log('\n=== Part 3: Isolated REST Server Persistence & Security Lock Checks ===');

  const serveSrc = readIfExists('public/platform/server/serve.mjs');
  if (!serveSrc || !serveSrc.includes('/api/env-center/')) {
    await test('SRV-01', 'Server REST /api/env-center/* security lock & persistence', async () => {
      return { pending: true, reason: 'serve.mjs /api/env-center/* routes not delivered yet (@architect)' };
    });
    return;
  }

  const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag14b-secqa-'));
  const port = 4372;
  const fixture=path.join(tmpDataDir, 'simulation.json');
  fs.writeFileSync(fixture, '{}');
  const baseUrl = `http://127.0.0.1:${port}`;

  async function startServer() {
    const child = spawn(process.execPath, [
      path.join(ROOT, 'public/platform/server/serve.mjs'),
      '--port', String(port),
      '--data-dir', tmpDataDir, '--qa', '--fixture', fixture,
    ], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, XINGHUO_DATA_DIR: tmpDataDir },
    });
    // Wait until /api/env-center/capabilities responds
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      try {
        const r = await fetch(`${baseUrl}/api/env-center/capabilities`);
        if (r.ok) return child;
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    child.kill();
    throw new Error(`serve.mjs failed to start on port ${port}`);
  }

  let serverProc = null;
  try {
    serverProc = await startServer();

    await test('SRV-01', 'Server REST rejects realResourceDeletionEnabled=true & delete_real with 403 REAL_DELETE_LOCKED', async () => {
      const prefRes = await fetch(`${baseUrl}/api/env-center/preferences`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ realResourceDeletionEnabled: true }),
      });
      assert.equal(prefRes.ok, true);
      const prefJson = await prefRes.json();
      const prefObj = prefJson.preferences || prefJson;
      assert.equal(prefObj.realResourceDeletionEnabled, false, 'Server MUST hard-lock realResourceDeletionEnabled=false');

      const delRes = await fetch(`${baseUrl}/api/env-center/cleanup-execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_real', experimentIds: ['exp-1'], confirmed: true }),
      });
      assert.equal(delRes.status, 403, `Expected 403 for delete_real, got ${delRes.status}`);
      const delJson = await delRes.json();
      assert.match(JSON.stringify(delJson), /REAL_DELETE_LOCKED/, 'Server must return REAL_DELETE_LOCKED');
    });

    let persistedId = null;
    await test('SRV-02', 'Server REST creates experiment and persists across full server restart', async () => {
      const createRes = await fetch(`${baseUrl}/api/env-center/experiments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: 'db-principles', episodeId: 'E24', mode: 'simulation', name: '软件2301班-重启持久化' }),
      });
      assert.equal(createRes.ok, true);
      const created = await createRes.json();
      persistedId = (created.experiment || created).id;
      assert.ok(persistedId);

      // Restart server cleanly
      serverProc.kill();
      await new Promise((r) => setTimeout(r, 400));
      serverProc = await startServer();

      const listRes = await fetch(`${baseUrl}/api/env-center/experiments?courseId=db-principles&episodeId=E24`);
      assert.equal(listRes.ok, true);
      const listJson = await listRes.json();
      const found = (listJson.experiments || []).find((e) => e.id === persistedId);
      assert.ok(found, 'Experiment must persist across server restart');
      assert.equal(found.name, '软件2301班-重启持久化');
    });
  } finally {
    if (serverProc) serverProc.kill();
    // Retain only the generated disposable test directory.
  }
}

async function main() {
  console.log('AG14-B Independent Security Audit & Unit QA Harness');
  console.log(`Workspace: ${ROOT}`);
  await runStaticAudits();
  await runScenarioSuite();
  await runServerSecurityTests();
  console.log(`\nSummary: ${passCount} PASS, ${failCount} FAIL, ${pendingCount} PENDING`);
  if (failCount > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('Fatal harness error:', err);
  process.exit(1);
});
