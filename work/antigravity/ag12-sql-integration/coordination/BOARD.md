# AG12 SQL Integration Coordination Board

> 工作根目录：`work/antigravity/ag12-sql-integration/`
> 基线来源：`public/e24/`（356 files，已校验详见 [`coordination/BASELINE_MANIFEST.json`](BASELINE_MANIFEST.json)）
> 预览入口：[`启动预览.cmd`](../启动预览.cmd)（独立端口 `4330`，绝不触碰 `4274`）
> 统一补丁：[`patches/ag12-e24.patch`](../patches/ag12-e24.patch)（17 个文件修改 / 339 个文件不变，`git apply --check` 通过）

## 安全红线（全员已核验遵守）

1. **写入隔离**：全部写入严格限定于 `work/antigravity/ag12-sql-integration/`；`public/e24/`、AG11、AG06、PRD、`ai/BOARD.md` 零改动；未执行任何 `git commit / push / reset / clean`。
2. **数据库零写入保护**：全程未连接、未写入真实 SQL Server 2019；5 个受保护库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）与 4 个上午真实备份文件零触碰。
3. **禁止硬编码与伪装**：零硬编码教师早班文件名；离线单测/夹具/模拟模式均诚实标识，绝不伪装成真实 SQL Server；永不默认勾选或自动执行 `REPLACE`。

## 7 条工作流（Workstreams）与收口状态

| WS | 负责角色 | 范围 / 独占文件 | 交付状态 | 验证结果 |
|---|---|---|---|---|
| **WS1** | `coord-setup` | `e24/` 基线复制、`启动预览.cmd`、`BASELINE_MANIFEST.json`、`BOARD.md`、`ISSUES.md`、`ACCEPTANCE_MATRIX.md`、`patches/ag12-e24.patch`、`docs/BASELINE_AND_CHANGES.md`、`docs/UNVERIFIED_LIVE_SQL.md`、`docs/MERGE_AND_ROLLBACK.md`、`HANDOFF.md` | **已完成** | 356 文件基线校验 + `git apply --check` 通过 + `tools/context.py check` |
| **WS2** | `tracer` | `docs/ROOT_CAUSE_ANALYSIS.md`、`coordination/CONTRACTS.md` | **已完成** | 10 项调用链与 5 大共享 JSON/API 契约冻结 |
| **WS3** | `backend-sql` | `e24/engine.mjs`、`e24/bridge.mjs`、`docs/DB_COMPAT_AND_LAB_SPACE.md` | **已完成** | 独立复核 0 遗留缺陷（R-02/R-03 已修）；离线单测 24/24 PASS |
| **WS4** | `backend-fs-server` | `e24/file-service.mjs`、`e24/server.mjs`、`docs/FS_AND_BACKUP_HISTORY.md`、`docs/AG11_ENV_INTERFACE.md` | **已完成** | 独立复核 0 遗留缺陷（R-04 已修）；离线单测 24/24 PASS |
| **WS5** | `frontend-core-sim` | `e24/core.js`、`e24/sql-lab.js`、`e24/simulation.js`、`e24/evidence.js`、`e24/platform.js`、`e24/app.js` | **已完成** | 独立复核 R-05 已修 + E2E 缺陷 E-01 已修；单测 24/24 + E2E 15/15 PASS |
| **WS6** | `frontend-ssms` | `e24/studio.js`、`e24/dialogs.js`、`e24/ssms.css`、`e24/studio.css` | **已完成** | 独立复核 R-01/R-03/R-06 已修；E2E 15/15 PASS + 20 截图 |
| **WS7** | `frontend-explorer` | `e24/explorer.js`、`e24/explorer.css`、`e24/desktop.js` | **已完成** | 独立复核 R-06 已修；E2E 15/15 PASS（三档分辨率 0 溢出） |

## 质量保障与独立验证（Phase 3）

| 角色 | 交付物 | 状态 | 结果摘要 |
|---|---|---|---|
| `reviewer` | [`evidence/INDEPENDENT_REVIEW_REPORT.md`](../evidence/INDEPENDENT_REVIEW_REPORT.md) | **已通过** | 发现 6 项（R-01–R-06）全部修复并复验，**0 遗留缺陷** |
| `qa-unit` | `tests/unit-*.mjs`、`tests/mock-scenarios.mjs`、[`evidence/UNIT_TEST_REPORT.md`](../evidence/UNIT_TEST_REPORT.md)、`evidence/unit-report.json` | **已通过** | **24/24 PASS**（覆盖全部场景 A–M，离线 Mock 适配器，0 真机写入） |
| `qa-browser` | `tests/e2e-browser.mjs`、[`evidence/E2E_BROWSER_REPORT.md`](../evidence/E2E_BROWSER_REPORT.md)、`evidence/e2e-report.json`、`evidence/screenshots/`（20 张 PNG） | **已通过** | **15/15 PASS**，0 console/page 错误，捕并验证修复 1 项模拟模式缺陷（E-01） |

## 阶段门禁

- **Phase 1（隔离与契约）**：✅ 完成
- **Phase 2（7 条工作流并行实现）**：✅ 完成
- **Phase 3（独立复核 + 离线单测 + 浏览器 E2E）**：✅ 全部绿灯（24/24 单测 + 15/15 E2E + 0 遗留缺陷）
- **Phase 4（补丁、交接与合入就绪）**：✅ 完成（待 Codex 审核合入并按 [`docs/UNVERIFIED_LIVE_SQL.md`](../docs/UNVERIFIED_LIVE_SQL.md) 执行真机 SQL Server 2019 验收）
