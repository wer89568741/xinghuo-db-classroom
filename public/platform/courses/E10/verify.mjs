import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateLessonManifest, scanSensitive } from '../../../../work/antigravity/ag14-swarm/contracts/validate-manifest.mjs';
import { DATABASE_PLUGIN } from '../../plugins/database/index.js';
import { createLessonRuntime } from '../../shared/engine/lesson-runtime.js';
import { createLessonLabLogic } from './lab-logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(__dirname, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

let passedChecks = 0;
function check(name, fn) {
  fn();
  passedChecks++;
  console.log(`  [PASS] ${name}`);
}

async function checkAsync(name, fn) {
  await fn();
  passedChecks++;
  console.log(`  [PASS] ${name}`);
}

console.log('=== AG14 E10 单课契约与真实动态计算自测 ===');

// 1. 通用契约校验器
check('1. manifest.json 通过 AG14 validateLessonManifest 完整契约校验', () => {
  const res = validateLessonManifest(manifest);
  assert.equal(res.valid, true, `契约校验失败: ${res.errors.join('; ')}`);
  assert.equal(manifest.contractVersion, 'ag14.lesson.v1');
  assert.equal(manifest.meta.episodeId, 'E10');
  assert.equal(manifest.meta.pacing.hardCountdown, false);
  assert.equal(manifest.meta.pacing.firstHalfMinutes + manifest.meta.pacing.secondHalfMinutes, 90);
  assert.ok(manifest.meta.knowledgePoints.includes('K172'));
});

// 2. 真实 SQL 适用性与安全前缀校验
check('2. realSql 适用性标注为 applicable_pending_live 且无受保护库前缀', () => {
  assert.equal(manifest.realSql.applicability, 'applicable_pending_live');
  assert.equal(manifest.realSql.sandboxLabel, '沙盒实算');
  assert.ok(manifest.realSql.rationale.includes('隔离实库'));
  assert.equal(manifest.realSql.liveAdapterConfig.lessonPrefix, 'XH24_T_E10_');
  assert.equal(manifest.realSql.liveAdapterConfig.allowWriteOps, true);
});

// 3. 双主角（陈一航/唐悦）与占位符替换检验
check('3. 双主角 chen/tang 与 {{hero.name}}/{{partner.name}} 占位符渲染正确', () => {
  const chen = manifest.cast.heroes.find((h) => h.id === 'chen');
  const tang = manifest.cast.heroes.find((h) => h.id === 'tang');
  assert.ok(chen && tang, '必须声明陈一航与唐悦双主角');
  assert.equal(chen.partnerId, 'tang');
  assert.equal(tang.partnerId, 'chen');

  const rawText = manifest.acts[0].dialogue[0].text;
  assert.ok(rawText.includes('{{hero.name}}') && rawText.includes('{{partner.name}}'));
  const render = (tpl, hero, partner) =>
    tpl
      .replaceAll('{{hero.name}}', hero.name)
      .replaceAll('{{hero.shortName}}', hero.shortName)
      .replaceAll('{{hero.seat}}', hero.seat)
      .replaceAll('{{partner.name}}', partner.name)
      .replaceAll('{{partner.shortName}}', partner.shortName)
      .replaceAll('{{partner.seat}}', partner.seat);

  const rChen = render(rawText, chen, tang);
  const rTang = render(rawText, tang, chen);
  assert.ok(rChen.includes('陈一航') && rChen.includes('唐悦'));
  assert.ok(rTang.includes('唐悦') && rTang.includes('陈一航'));
  assert.notEqual(rChen, rTang);
});

// 4. 五步闭环与跳幕安全红线
check('4. 五步教学闭环 evidenceKey 唯一非空，全部幕次禁止实库自动补跑', () => {
  const keys = Object.values(manifest.fiveStepLoop).map((s) => s.evidenceKey);
  assert.equal(keys.length, 5);
  assert.equal(new Set(keys).size, 5);
  for (const act of manifest.acts) {
    assert.equal(act.jumpInPatch.allowAutoReplayInRealEnv, false);
  }
});

// 5. lab-logic.js 真实 SQL 沙盒动态计算与正反例全闭环
const logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'sandbox' });
let state = logic.getInitialState();

check('5A. 初始环境严格为空白双独立库，安全守卫拦截受保护库与 DROP TABLE', () => {
  assert.equal(Object.keys(state.envs.primary.tables).length, 0);
  assert.equal(Object.keys(state.envs.peer.tables).length, 0);
  assert.notEqual(state.envs.primary.dbName, state.envs.peer.dbName);

  const badDb = logic.compute('run_sql', { env: 'primary', sql: 'USE XiangNong_Lab;' }, state);
  assert.equal(badDb.ok, false);
  assert.equal(badDb.errors[0].code, 'SQL_GUARD_PROTECTED_DB');

  const badDrop = logic.compute('run_sql', { env: 'primary', sql: 'DROP TABLE Product;' }, state);
  assert.equal(badDrop.ok, false);
  assert.equal(badDrop.errors[0].code, 'SQL_DESTRUCTIVE_DROP_FORBIDDEN');
});

check('5B. 第一步预测与空白主环境建三表 + AG10-P1-004 只读校验绝不伪造加列', () => {
  const pred = logic.compute('predict_order', { choiceId: 'pred-correct-parent-first' }, state);
  assert.equal(pred.ok, true);
  assert.ok(pred.evidencePatch.e10_prediction_order);
  state = pred.nextState;

  // 仅建三表与 1/2/4 合法样本（尚未 ALTER TABLE 加 Origin）
  const createRes = logic.compute(
    'run_sql',
    {
      env: 'primary',
      sql: manifest.lab.config.presets[0].sql,
    },
    state
  );
  assert.equal(createRes.ok, true);
  state = createRes.nextState;
  assert.equal(createRes.outputs.summary.counts.Product, 1);
  assert.equal(createRes.outputs.summary.counts.Customer, 2);
  assert.equal(createRes.outputs.summary.counts.Orders, 4);
  assert.equal(createRes.outputs.summary.hasOriginColumn, false);
  assert.equal(createRes.evidencePatch.e10_core_ddl_build, undefined, '未加 Origin 前不得提前标核心操作完成');

  // AG10-P1-004：只读核查三表绝不能把 hasOriginColumn 变成 true
  const inspectBefore = logic.compute('inspect_schema', { env: 'primary' }, state);
  assert.equal(inspectBefore.ok, true);
  assert.equal(inspectBefore.outputs.mutatesSchema, false);
  assert.equal(inspectBefore.outputs.summary.hasOriginColumn, false);
  assert.ok(inspectBefore.outputs.originStatus.includes('缺列'));

  // 在未加 Origin 前直接 SELECT Origin 应真实报 SQL_207_INVALID_COLUMN
  const selectMissingCol = logic.compute('run_sql', { env: 'primary', sql: 'SELECT Origin FROM Product;' }, state);
  assert.equal(selectMissingCol.ok, false);
  assert.equal(selectMissingCol.errors[0].code, 'SQL_207_INVALID_COLUMN');
});

check('5C. 改变输入真实重算：负库存 -5 与陌生客户 C999 被拦，0/8 合法写入生效', () => {
  const negStock = logic.compute('run_sql', { env: 'primary', sql: "UPDATE Product SET Stock = -5 WHERE ProductID = 'P1';" }, state);
  assert.equal(negStock.ok, false);
  assert.equal(negStock.errors[0].code, 'SQL_547_CHECK');
  assert.equal(negStock.outputs.summary.p1Snapshot.Stock, 5);

  const badCustomer = logic.compute('run_sql', { env: 'primary', sql: "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999');" }, state);
  assert.equal(badCustomer.ok, false);
  assert.equal(badCustomer.errors[0].code, 'SQL_547_FK');
  assert.equal(badCustomer.outputs.summary.counts.Orders, 4);

  // 改变输入为合法 0 和 8，结果真实变化，再恢复为 5
  const zeroStock = logic.compute('run_sql', { env: 'primary', sql: "UPDATE Product SET Stock = 0 WHERE ProductID = 'P1';" }, state);
  assert.equal(zeroStock.ok, true);
  assert.equal(zeroStock.outputs.summary.p1Snapshot.Stock, 0);

  const eightStock = logic.compute('run_sql', { env: 'primary', sql: "UPDATE Product SET Stock = 8 WHERE ProductID = 'P1';" }, zeroStock.nextState);
  assert.equal(eightStock.ok, true);
  assert.equal(eightStock.outputs.summary.p1Snapshot.Stock, 8);
});

check('5D. 无损 ALTER TABLE 加 Origin 列（老行 NULL）→ 定向 UPDATE 回填黔阳', () => {
  const alterOnly = logic.compute('run_sql', { env: 'primary', sql: 'ALTER TABLE Product ADD Origin NVARCHAR(20) NULL;' }, state);
  assert.equal(alterOnly.ok, true);
  assert.equal(alterOnly.outputs.summary.hasOriginColumn, true);
  assert.equal(alterOnly.outputs.summary.p1Snapshot.Origin, null, '刚加列尚未回填时老行 Origin 必须为 NULL');
  assert.equal(alterOnly.outputs.summary.p1Snapshot.Stock, 5);

  const backfill = logic.compute(
    'run_sql',
    { env: 'primary', sql: "UPDATE Product SET Origin = '黔阳' WHERE ProductID = 'P1' AND Origin IS NULL;" },
    alterOnly.nextState
  );
  assert.equal(backfill.ok, true);
  assert.equal(backfill.outputs.summary.p1Snapshot.Origin, '黔阳');
  assert.equal(backfill.outputs.summary.counts.Orders, 4);
  assert.ok(backfill.evidencePatch.e10_core_ddl_build, '完成建表+加列+回填后产出核心操作证据');
  state = backfill.nextState;
});

check('5E. 跨环境复跑反例复现：顺序倒置(1767) / 漏Origin比对差异 / 无守卫同库重跑(2714)', () => {
  // 反例1：外键顺序倒置（Orders 在 Customer 前）
  const errOrder = logic.compute('replay_in_peer_env', manifest.fiveStepLoop.reproducibleErrorAndFix.errorInput, state);
  assert.equal(errOrder.ok, false);
  assert.equal(errOrder.errors[0].code, 'SQL_1767_FK_TARGET_MISSING');
  state = errOrder.nextState;

  // 反例2：漏写 ALTER TABLE ADD Origin 导致两环境比对不一致
  const errMissingOrigin = logic.compute(
    'replay_in_peer_env',
    { mode: 'clean_peer', sql: manifest.lab.config.presets[0].sql },
    state
  );
  assert.equal(errMissingOrigin.ok, false);
  assert.equal(errMissingOrigin.errors[0].code, 'PEER_DIFF_MISMATCH');

  // 反例3：含 Origin 但无存在性守卫，异库首跑成功但同库二次执行报 2714
  const nonIdempotentSql = `${manifest.lab.config.presets[0].sql}\nALTER TABLE Product ADD Origin NVARCHAR(20) NULL;\nUPDATE Product SET Origin = '黔阳' WHERE ProductID = 'P1' AND Origin IS NULL;`;
  const errRerun = logic.compute(
    'replay_in_peer_env',
    { mode: 'clean_peer_and_idempotent', sql: nonIdempotentSql },
    state
  );
  assert.equal(errRerun.ok, false);
  assert.equal(errRerun.errors[0].code, 'SQL_2714_OBJECT_EXISTS');
});

check('5F. 修正为 v2.0 幂等脚本导出并在空白第二环境干净首跑 + 同库再跑零差异', () => {
  const fixedSql = manifest.fiveStepLoop.reproducibleErrorAndFix.fixedInput.sql;
  const exp = logic.compute('export_script', { version: 'v2.0', sql: fixedSql }, state);
  assert.equal(exp.ok, true);
  assert.equal(exp.outputs.exportedScript.hasIdempotentGuards, true);
  state = exp.nextState;

  const fixedReplay = logic.compute('replay_in_peer_env', { mode: 'clean_peer_and_idempotent' }, state);
  assert.equal(fixedReplay.ok, true);
  assert.equal(fixedReplay.outputs.diff.identical, true);
  assert.equal(fixedReplay.outputs.idempotentCheck.passed, true);
  assert.ok(fixedReplay.evidencePatch.e10_error_fix_peer_replay);
  state = fixedReplay.nextState;
});

check('5G. OrderItem 个人迁移：反例(>=0放行0箱)失败，正例(>0+双外键)三组测试全通过', () => {
  const badOrderItem = logic.compute(
    'verify_orderitem_migration',
    {
      ddlSql:
        'CREATE TABLE OrderItem (OrderID INT REFERENCES Orders(OrderID), ProductID VARCHAR(10) REFERENCES Product(ProductID), Quantity INT NOT NULL CHECK (Quantity >= 0), PRIMARY KEY (OrderID, ProductID));',
    },
    state
  );
  assert.equal(badOrderItem.ok, false);
  assert.equal(badOrderItem.errors[0].code, 'ORDERITEM_ZERO_NOT_BLOCKED');

  const goodOrderItem = logic.compute(
    'verify_orderitem_migration',
    {
      ddlSql:
        'CREATE TABLE OrderItem (OrderID INT REFERENCES Orders(OrderID), ProductID VARCHAR(10) REFERENCES Product(ProductID), Quantity INT NOT NULL CHECK (Quantity > 0), PRIMARY KEY (OrderID, ProductID));',
    },
    state
  );
  assert.equal(goodOrderItem.ok, true);
  assert.equal(goodOrderItem.outputs.orderItemMigration.zeroQtyErrorCode, 'SQL_547_CHECK');
  assert.equal(goodOrderItem.outputs.orderItemMigration.missingProductErrorCode, 'SQL_547_FK');
});

check('5H. 业务影响解释与交接单提交闭环', () => {
  const badImpact = logic.compute('submit_business_impact', { choiceId: 'impact-shallow' }, state);
  assert.equal(badImpact.ok, false);

  const goodImpact = logic.compute('submit_business_impact', { choiceId: 'impact-complete' }, state);
  assert.equal(goodImpact.ok, true);
  assert.ok(goodImpact.evidencePatch.e10_business_impact_deploy);
  state = goodImpact.nextState;

  const handoff = logic.compute('submit_handoff', {}, state);
  assert.equal(handoff.ok, true);
  assert.ok(handoff.evidencePatch.e10_handoff_script_diff);
  assert.equal(handoff.outputs.handoff.diffIdentical, true);
  state = handoff.nextState;

  for (const step of Object.values(manifest.fiveStepLoop)) {
    const v = logic.validateEvidence(step.id, state);
    assert.equal(v.passed, true, `步骤 ${step.id} 证据校验未通过`);
  }
});

// 6. 跳幕模拟补齐与 destroy 清理
check('6. 教师跳幕模拟状态补齐与 destroy() 销毁防护生效', () => {
  const jumped = logic.getJumpInLabState('act-5', logic.getInitialState());
  assert.equal(jumped.envs.primary.tables.product.rows[0].Origin, '黔阳');
  assert.equal(jumped.envs.peer.tables.orders.rows.length, 4);
  assert.equal(jumped.peerReplayReport.passed, true);

  logic.destroy();
  const afterDestroy = logic.compute('inspect_schema', { env: 'primary' }, state);
  assert.equal(afterDestroy.ok, false);
  assert.equal(afterDestroy.errors[0].code, 'LOGIC_DESTROYED');
});

// 7. 零敏感信息检查
check('7. manifest.json 与 lab-logic.js 零明文密钥与零隐私字段', () => {
  const sensitiveIssues = scanSensitive(manifest, 'manifest', []);
  assert.equal(sensitiveIssues.length, 0, sensitiveIssues.join('; '));
  const logicText = fs.readFileSync(path.join(__dirname, 'lab-logic.js'), 'utf8');
  assert.equal(/sk-[a-zA-Z0-9]{16,}/.test(logicText), false);
});

// 8. AG14-R2 真实正式插件链全流程实测（mountTool -> createLessonRuntime -> labLogic -> submitDeliverable -> handoff 导出）
await checkAsync('8A. 正式 mountTool(db.ssms) -> createLessonRuntime.applyLabResult -> submitDeliverable 全闭环', async () => {
  const r2Logic = createLessonLabLogic({ manifest, heroId: 'chen', runMode: 'simulation' });
  const runtime = createLessonRuntime({
    manifest,
    labLogic: r2Logic,
    heroId: 'chen',
    runMode: 'simulation',
    mode: 'formal',
  });
  const ssms = DATABASE_PLUGIN.mountTool(null, 'db.ssms', {
    episodeId: 'E10',
    heroId: 'chen',
    runMode: 'simulation',
    config: manifest.lab.config,
    onResult: (evt) => {
      runtime.applyLabResult('db.ssms', evt.action || 'execute', evt);
    },
  });

  try {
    // 1. 首条只读查询确认空白库（0 张用户表，严禁预先替学生建表）
    const initCheck = await ssms.runAction('execute', { sql: 'SELECT DB_NAME() AS CurrentDB;' });
    assert.equal(initCheck.ok, true);
    const catalog0 = ssms.getState().catalog;
    const primaryDbInfo0 = catalog0.databases.find((d) => d.name === 'XN_E10_ENV_A');
    assert.ok(primaryDbInfo0, '正式 SSMS 必须默认初始化为 XN_E10_ENV_A');
    assert.equal(primaryDbInfo0.tables.length, 0, 'E10 空白建库课初始表数必须严格为 0');

    // 2. 预测完成
    const predRes = runtime.recordPrediction('pred-correct-parent-first');
    assert.equal(predRes.ok, true);

    // 3. 无关 SELECT 120+35 绝不能蒙混过关
    const dummyRes = await ssms.runAction('execute', { sql: 'SELECT 120 + 35 AS Ans;' });
    assert.equal(dummyRes.ok, true);
    assert.equal(runtime.getState().evidence.e10_core_ddl_build, undefined, '无关 SELECT 严禁写入核心证据');

    // 缺失核心证据时交接必须被拒绝
    const earlySubmit = runtime.submitDeliverable('未完成建库即尝试提交');
    assert.equal(earlySubmit.ok, false, '缺失核心建表与复跑证据时 runtime.submitDeliverable 必须拒绝');

    // 4. 在正式 SSMS 执行建三表与 1/2/4 合法样本（尚未加 Origin）
    const buildRes = await ssms.runAction('execute', { sql: manifest.lab.config.scripts[1].sql });
    assert.equal(buildRes.ok, true, `正式 SSMS 建三表失败: ${JSON.stringify(buildRes.errors)}`);
    assert.equal(runtime.getState().evidence.e10_core_ddl_build, undefined, '未加 Origin 列前不得标记核心操作完成');

    // 5. 正式 SSMS 触发反例：负库存 -5 与无主客户 C999 均被真实 SQL 沙盒拦截，仅错例仍拒绝交接
    const negRes = await ssms.runAction('execute', { sql: "UPDATE Product SET Stock = -5 WHERE ProductID = 'P1';" });
    assert.equal(negRes.ok, false, '正式 SSMS 必须拦截负库存 -5');
    const c999Res = await ssms.runAction('execute', { sql: "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999');" });
    assert.equal(c999Res.ok, false, '正式 SSMS 必须拦截无主客户 C999');
    assert.equal(runtime.submitDeliverable('仅错例提交').ok, false);

    // 6. 正式 SSMS 执行 ALTER TABLE 加 Origin 列并回填黔阳 + 回查 → 经 runtime.applyLabResult 自动写入 e10_core_ddl_build
    const alterRes = await ssms.runAction('execute', { sql: manifest.lab.config.scripts[2].sql });
    assert.equal(alterRes.ok, true, `正式 SSMS 加列回填失败: ${JSON.stringify(alterRes.errors)}`);
    assert.ok(runtime.getState().evidence.e10_core_ddl_build, '完成三表+Origin回填与回查后 runtime 必须已收录 e10_core_ddl_build');

    // 7. 正式 SSMS 导出脚本并在第二独立空白库复跑比对
    const exported = await ssms.runAction('export_script', { db: 'XN_E10_ENV_A' });
    assert.equal(exported.ok, true);
    assert.ok(exported.script.includes('CREATE TABLE') && exported.script.includes('Origin'));

    // 7a. 先用缺 Origin 列的残缺脚本复跑 → 必须真实失败被拒，且不写入修复证据
    const brokenReplay = await ssms.runAction('replay_fresh_db', {
      sourceDb: 'XN_E10_ENV_A',
      targetDb: 'XN_E10_ENV_B_BROKEN',
      script: manifest.lab.config.scripts[1].sql,
    });
    assert.equal(brokenReplay.ok, false, '残缺脚本在独立库复跑必须检出结构差异');
    assert.equal(runtime.getState().evidence.e10_error_fix_peer_replay, undefined);

    // 7b. 用本轮正式导出脚本在第二空白独立库 XN_E10_ENV_B 干净复跑比对 → 零差异通过并自动写入 e10_error_fix_peer_replay
    const cleanReplay = await ssms.runAction('replay_fresh_db', {
      sourceDb: 'XN_E10_ENV_A',
      targetDb: 'XN_E10_ENV_B',
      script: exported.script,
    });
    assert.equal(cleanReplay.ok, true, `独立空白库复跑失败: ${cleanReplay.summary}`);
    assert.equal(cleanReplay.diffs.length, 0);
    assert.equal(cleanReplay.tableCount, 3);
    assert.ok(runtime.getState().evidence.e10_error_fix_peer_replay, '独立空白库零差异复跑后 runtime 必须已收录 e10_error_fix_peer_replay');

    // 7c. 改变数据交叉验证：往主库新增商品 P2，用旧脚本复跑报行数差异(2 vs 1)，重新导出在新库复跑通过
    const addP2 = await ssms.runAction('execute', {
      sql: "INSERT INTO Product (ProductID, ProductName, Stock, Origin) VALUES ('P2', '麻阳冰糖柚', 12, '麻阳');",
    });
    assert.equal(addP2.ok, true);
    const staleReplay = await ssms.runAction('replay_fresh_db', {
      sourceDb: 'XN_E10_ENV_A',
      targetDb: 'XN_E10_ENV_B_STALE',
      script: exported.script,
    });
    assert.equal(staleReplay.ok, false, '主库新增 P2 后使用旧导出脚本复跑必须真实检出行数差异');
    assert.ok(staleReplay.diffs.some((d) => d.table.toLowerCase() === 'product' && d.sourceRows === 2 && d.targetRows === 1));

    const exportedV2 = await ssms.runAction('export_script', { db: 'XN_E10_ENV_A' });
    const freshReplayV2 = await ssms.runAction('replay_fresh_db', {
      sourceDb: 'XN_E10_ENV_A',
      targetDb: 'XN_E10_ENV_C',
      script: exportedV2.script,
    });
    assert.equal(freshReplayV2.ok, true);
    assert.equal(freshReplayV2.diffs.length, 0);

    // 8. 业务影响与最终交接提交全部闭环
    const impactOk = runtime.recordBusinessImpact(
      '可重复部署脚本把建表父子顺序、无损 ALTER TABLE 改表和幂等守卫固化为单一事实源，防止环境漂移并保护存量业务数据。'
    );
    assert.equal(impactOk.ok, true);

    const finalSubmit = runtime.submitDeliverable('E10 空白独立环境建库建表脚本与跨环境复跑比对交接单');
    assert.equal(finalSubmit.ok, true, `最终交接提交失败: ${finalSubmit.message}`);
    assert.ok(finalSubmit.handoff, '最终交接必须返回包含真实本轮证据的 handoff 对象');
    const handoffText = JSON.stringify(finalSubmit.handoff);
    assert.ok(handoffText.includes('e10_core_ddl_build') && handoffText.includes('e10_error_fix_peer_replay'));
    assert.ok(handoffText.includes('XN_E10_ENV_A') && handoffText.includes('XN_E10_ENV_C'));
  } finally {
    ssms.destroy();
    runtime.destroy();
    r2Logic.destroy();
  }
});

console.log(`=== E10 自测全部通过 (${passedChecks}/${passedChecks} PASS) ===`);
