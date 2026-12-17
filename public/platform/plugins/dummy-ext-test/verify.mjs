import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// 1. 契约校验
const check = validateLessonManifest(manifest);
assert.equal(check.valid, true, `manifest 契约失败: ${check.errors.join('; ')}`);

// 2. 零数据库关键词校验（证明平台层与扩展插件无数据库硬编码）
const raw = JSON.stringify(manifest);
assert.equal(/XiangNong_Lab|XN24_01|SQL Server/i.test(raw), false, '非数据库扩展插件不应包含数据库专用词');

// 3. 动态重算正反例验证
const logic = createLessonLabLogic();
let state = logic.getInitialState();

// 反例：OR + AND 必触发 (1,1) 误触发冲突
const bad = logic.compute('evaluate_truth_table', { sumGate: 'OR', carryGate: 'AND' }, state);
assert.equal(bad.ok, false);
assert.equal(bad.executionCategory, 'sandbox-compute');
assert.equal(bad.errors[0].code, 'GATE_TRUTH_MISMATCH');
state = bad.nextState;

// 改输入重算：NAND 错在 (0,0) 而非 (1,1)，AND 错 3 组，证明真按布尔规则重算
const diffNand = logic.compute('evaluate_truth_table', { sumGate: 'NAND', carryGate: 'AND' }, state);
assert.equal(diffNand.ok, false);
assert.notEqual(diffNand.errors[0].message, bad.errors[0].message);
const diffAnd = logic.compute('evaluate_truth_table', { sumGate: 'AND', carryGate: 'AND' }, state);
assert.equal(diffAnd.ok, false);
assert.equal(diffAnd.outputs.mismatchCount, 3);
assert.notEqual(diffAnd.outputs.mismatchCount, bad.outputs.mismatchCount);

// 修复后重试：XOR + AND 全通过且记录 error_fix 证据
const fixed = logic.compute('evaluate_truth_table', { sumGate: 'XOR', carryGate: 'AND' }, state);
assert.equal(fixed.ok, true);
assert.equal(fixed.outputs.mismatchCount, 0);
assert.ok(fixed.evidencePatch.d01_core_action);
assert.ok(fixed.evidencePatch.d01_error_fix);

logic.destroy();
console.log('PASS dummy-ext-test: contract valid, zero DB hardcoding, dynamic circuit recompute verified');
