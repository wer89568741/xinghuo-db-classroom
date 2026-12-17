import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonManifest } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { DATABASE_PLUGIN } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// 1. 契约校验
const validation = validateLessonManifest(manifest);
assert.equal(validation.valid, true, `E05 manifest 校验失败: ${validation.errors.join('; ')}`);
assert.equal(manifest.meta.episodeId, 'E05');
assert.equal(manifest.meta.pacing.hardCountdown, false);
assert.equal(manifest.realSql.applicability, 'not_applicable');

// 2. 双主角与占位符校验
assert.deepEqual(manifest.cast.heroes.map((h) => h.id).sort(), ['chen', 'tang']);
const rawText = JSON.stringify(manifest.acts) + JSON.stringify(manifest.apps);
assert.ok(rawText.includes('{{hero.name}}') || rawText.includes('{{hero.shortName}}'));
assert.ok(rawText.includes('{{partner.name}}'));

// 3. 跳幕铁律检查
for (const act of manifest.acts) {
  assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
}

// 4. 动态边界数据压力测试（5 类反例：超长字符 / 小数截断 / 非法日期 / 负库存 / NULL）
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox-compute' });
let state = logic.getInitialState();
const initialBytes = state.totalEstimatedRowBytes;

// 反例 A：超长中文商品名写入 NVARCHAR(6) → 截断/拒绝
const errLong = logic.compute('test_boundary_value', { fieldName: 'ProductName', value: '湘西怀化黔阳生态冰糖橙特级礼盒装' }, state);
assert.equal(errLong.ok, false);
assert.equal(errLong.errors[0].code, 'E05_STRING_TRUNCATION');
assert.equal(errLong.outputs.result.lostChars, 10);

// 反例 B：58.75 写入 INT → 小数精度截断（百箱差 75 元）
const errDec = logic.compute('test_boundary_value', { fieldName: 'UnitPrice', value: 58.75 }, errLong.nextState);
assert.equal(errDec.ok, false);
assert.equal(errDec.errors[0].code, 'E05_DECIMAL_PRECISION_LOSS');
assert.equal(errDec.outputs.result.storedValue, 58);
assert.equal(errDec.outputs.result.impactPer100UnitsYuan, 75);

// 反例 C：非法历法日期 2026-02-30 → 拒绝
const errDate = logic.compute('test_boundary_value', { fieldName: 'OrderDate', value: '2026-02-30' }, errDec.nextState);
assert.equal(errDate.ok, false);
assert.equal(errDate.errors[0].code, 'E05_INVALID_DATE_VALUE');

// 反例 D：缺 CHECK 约束时 -5 负库存触发高危脏数据写入告警
const errStockUnsafe = logic.compute('test_boundary_value', { fieldName: 'Stock', value: -5 }, errDate.nextState);
assert.equal(errStockUnsafe.ok, false);
assert.equal(errStockUnsafe.errors[0].code, 'E05_UNSAFE_NEGATIVE_STORED');

// 反例 E：NOT NULL 字段写入 NULL → 拒绝
const errNull = logic.compute('test_boundary_value', { fieldName: 'ProductName', value: null }, errStockUnsafe.nextState);
assert.equal(errNull.ok, false);
assert.equal(errNull.errors[0].code, 'E05_NULL_CONSTRAINT_VIOLATION');

// 反例 F：将 UnitPrice 设为 FLOAT → 触发浮点财务风险
const setFloat = logic.compute('configure_field', { fieldName: 'UnitPrice', spec: { dataType: 'FLOAT' } }, errNull.nextState);
const errFloat = logic.compute('test_boundary_value', { fieldName: 'UnitPrice', value: 58.75 }, setFloat.nextState);
assert.equal(errFloat.ok, false);
assert.equal(errFloat.errors[0].code, 'E05_FLOAT_CURRENCY_RISK');

// 反例 G：在未修复字段定义且 OrderDate 仍为 HASH 时交付数据字典必须失败
const badDeliver = logic.compute('deliver_data_dictionary', manifest.fiveStepLoop.coreAction.sampleValidInput, errFloat.nextState);
assert.equal(badDeliver.ok, false);
assert.ok(badDeliver.errors.some((e) => e.code === 'E05_DICT_PRODUCTNAME_UNSAFE'));
assert.ok(badDeliver.errors.some((e) => e.code === 'E05_DICT_UNITPRICE_UNSAFE'));
assert.ok(badDeliver.errors.some((e) => e.code === 'E05_DICT_STOCK_UNSAFE'));
assert.ok(badDeliver.errors.some((e) => e.code === 'E05_DICT_ORDERDATE_INDEX_WRONG'));

// 5. 修复字段类型、长度、精度、约束与物理索引（并断言存储字节动态变化）
let cur = errFloat.nextState;
cur = logic.compute('configure_field', { fieldName: 'ProductName', spec: { dataType: 'NVARCHAR', length: 50, nullable: false } }, cur).nextState;
cur = logic.compute('configure_field', { fieldName: 'UnitPrice', spec: { dataType: 'DECIMAL', precision: 10, scale: 2, nullable: false, checkRule: '> 0' } }, cur).nextState;
cur = logic.compute('configure_field', { fieldName: 'Stock', spec: { dataType: 'INT', nullable: false, checkRule: '>= 0' } }, cur).nextState;
cur = logic.compute('configure_field', { fieldName: 'OrderDate', spec: { dataType: 'DATE', nullable: false, indexType: 'BTREE_NONCLUSTERED' } }, cur).nextState;
assert.notEqual(cur.totalEstimatedRowBytes, initialBytes, '修改字段类型与长度后估算行字节数必须动态重算变化');

// 修复后复测：16 字商品名精确存储、58.75 精确存储、2026-09-08 合法日期通过、-5 被 CHECK 精准拦截、0 库存通过
const okLong = logic.compute('test_boundary_value', { fieldName: 'ProductName', value: '湘西怀化黔阳生态冰糖橙特级礼盒装' }, cur);
assert.equal(okLong.ok, true);
assert.equal(okLong.outputs.result.storedBytes, 34);

const okDec = logic.compute('test_boundary_value', { fieldName: 'UnitPrice', value: 58.75 }, okLong.nextState);
assert.equal(okDec.ok, true);
assert.equal(okDec.outputs.result.storedValue, '58.75');
assert.equal(okDec.outputs.result.storedBytes, 9);

const okDate = logic.compute('test_boundary_value', { fieldName: 'OrderDate', value: '2026-09-08' }, okDec.nextState);
assert.equal(okDate.ok, true);
assert.equal(okDate.outputs.result.storedBytes, 3);

const blockedNeg = logic.compute('test_boundary_value', { fieldName: 'Stock', value: -5 }, okDate.nextState);
assert.equal(blockedNeg.ok, false);
assert.equal(blockedNeg.errors[0].code, 'E05_CHECK_CONSTRAINT_VIOLATION');

const okZero = logic.compute('test_boundary_value', { fieldName: 'Stock', value: 0 }, blockedNeg.nextState);
assert.equal(okZero.ok, true);

// 6. 交付完整数据字典通过
const goodDeliver = logic.compute('deliver_data_dictionary', manifest.fiveStepLoop.coreAction.sampleValidInput, okZero.nextState);
assert.equal(goodDeliver.ok, true);
assert.equal(goodDeliver.outputs.dataDictionary.length, 5);
assert.equal(goodDeliver.outputs.ord1001OriginalTotal, 240);
assert.equal(goodDeliver.outputs.ord1001DistortedIfChg02, 275);
assert.equal(goodDeliver.outputs.coopGapSummary.reasonKnownAtE05, false);
assert.ok(goodDeliver.evidencePatch.e05_core_action);
assert.equal(logic.validateEvidence('e05_core_action', goodDeliver.nextState, goodDeliver.evidencePatch).passed, true);

logic.destroy();

// 7. E05-LOGIC-01：UnitPrice 报精度错后未修复该字段、仅测试 OrderDate 不得误发 e05_error_fix
const isoLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox-compute' });
const s1 = isoLogic.compute('test_boundary_value', { fieldName: 'UnitPrice', value: 58.75 });
const s2 = isoLogic.compute('test_boundary_value', { fieldName: 'OrderDate', value: '2026-09-10' }, s1.nextState);
assert.equal(Boolean(s2.evidencePatch.e05_error_fix), false, '未修报错字段不得串字段误发 e05_error_fix');
isoLogic.destroy();

// 8. R2 正式插件挂载链闭环测试（mountTool -> runtime -> labLogic -> submitDeliverable）
const rtLogic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
const runtime = createLessonRuntime({ manifest, labLogic: rtLogic, mode: 'official', runMode: 'simulation', initialHeroId: 'chen' });
const tool = DATABASE_PLUGIN.mountTool(null, manifest.lab.primaryToolId, {
  manifest,
  episodeId: 'E05',
  heroId: 'chen',
  runtime,
  config: manifest.lab.config,
  labLogic: rtLogic,
  onResult: (res) => runtime.applyLabResult(manifest.lab.primaryToolId, 'plugin_compute', res),
});
assert.equal(runtime.submitDeliverable('未操作交接').ok, false);
runtime.recordPrediction(manifest.fiveStepLoop.prediction.choices[0].id);
const truncErr = await tool.runAction('update_spec', {
  column: { name: 'ProductName', type: 'NVARCHAR', length: 6, nullable: false },
  testValue: '湘农鲜达黔阳冰糖橙特级礼盒装',
});
assert.equal(truncErr.ok, false);
const negErr = await tool.runAction('update_spec', {
  column: { name: 'UnitPrice', type: 'DECIMAL', precision: 6, scale: 2, nullable: false, checkMin: 0 },
  testValue: '-12.50',
});
assert.equal(negErr.ok, false);
runtime.recordBusinessImpact('长度不足导致中文截断、INT/FLOAT 导致金额精度损失或漂移，应区分逻辑与物理设计并交付完整数据字典。');
assert.equal(runtime.submitDeliverable('错例未修交接').ok, false);
const fixedPrice = await tool.runAction('update_spec', {
  column: { name: 'UnitPrice', type: 'DECIMAL', precision: 10, scale: 2, nullable: false, checkMin: 0 },
  testValue: '58.75',
});
assert.equal(fixedPrice.ok, true);
const dictRes = await tool.runAction('generate_dict', {
  tableName: 'Product',
  columns: [
    { name: 'ProductID', type: 'VARCHAR', length: 16, nullable: false, pk: true, note: '商品编号' },
    { name: 'ProductName', type: 'NVARCHAR', length: 50, nullable: false, note: '商品名称' },
    { name: 'UnitPrice', type: 'DECIMAL', precision: 10, scale: 2, nullable: false, checkMin: 0, note: '历史成交单价' },
    { name: 'Stock', type: 'INT', nullable: false, checkMin: 0, note: '库存箱数' },
  ],
});
assert.ok(/CREATE TABLE\s+(dbo\.)?Product/i.test(String(dictRes.ddl || '')));
const finalSubmit = runtime.submitDeliverable('已完成边界修复并交付含主外键/约束/DDL 的实际数据字典。');
assert.equal(finalSubmit.ok, true, `正式链交接失败: ${finalSubmit.message}`);
tool.destroy();
runtime.destroy();

console.log('[PASS] E05 verify.mjs 全部契约、边界重算与正式插件挂载链断言通过！');
