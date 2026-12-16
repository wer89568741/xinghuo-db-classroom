# AG09 自动化质量检查与测试工程交接（qa-tooling）

## 2026-12-15 17:26 · AG09-QA-TOOLING 终版全量回归与零越界核验 · 已完成 · qa-tooling → coord-ops / coordinator

- **目标与范围**｜响应 `#131` 在全学期 24/24 课与 7/7 公共基线全部通过独立审核后，执行终版全量回归、预览器冒烟、仓库资料一致性核验与只读工作区隔离核查。
- **验证（全部退出码 0）**｜
  1. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --run-lesson-tests` → **`已落盘=24/24 | PASS=24 WARN=0 FAIL=0 | K覆盖=175/175`**（四大公共基线 0 缺陷，24/24 `verify-e##.mjs` 全绿，跨课相似度告警 0，师生隔离/隐私/占位符/相对路径全绿），已刷新 `reports/VALIDATION_SUMMARY.md` 与 `reports/validation-report.json`。
  2. `node work/antigravity/ag09-swarm/tests/smoke-preview.mjs --port 4299` → **`status=PASS | passed=101 failed=0`**，已刷新 `reports/smoke-preview-report.json`（临时进程已自动清理）。
  3. `python -X utf8 tools/context.py check` → **`OK episodes=24 tickets=10 knowledge=175 reviews=23 prd=39 roles=6`**，文件链接通过 `2758` 处。
  4. `git status --short --branch`（只读核查）→ 除启动前既有现场（`M docs/PRD_v1.3...` 及 `public/e24/`、`work/ag06-opening/`、`work/antigravity/ag06..ag08/`）外，AG09 全部产出严格隔离在 `work/antigravity/ag09-swarm/`，**零越界修改仓库既有文件**。
- **下一步**｜无；待 `@coord-ops` 汇总终版总账本与总交接即可收官。

## 2026-12-15 16:32 · AG09-QA-TOOLING 自动化验收工程与全学期 24 课全绿终跑 · 已完成 · qa-tooling → coordinator / qa-verifier / coord-ops

- **目标与范围**｜负责 AG09 蜂群 A08 质量总监 + E-QA07/E-QA08 自动化验收工程，唯一写入目录为 `tests/`、`qa/automation/`、`reports/`；不修改任何课程内容、公共标准或主程序，不连接真实 SQL Server，不执行 git 操作。
- **工作现场**｜位于 `work/antigravity/ag09-swarm/` 独立隔离目录，所有报告与规则对齐 `docs/星火数科_启动评审/课程与工单映射.json` 及 `standards/course-schema.json`、`standards/COMMON_IDS.json`、`curriculum/semester-plan.json`、`knowledge/k175-coverage-matrix.json`。
- **已完成**｜
  1. `tests/validate-all.mjs`：Node.js 零外部依赖自动化验收引擎，支持默认全库 24 课校验、`--lesson E##` 单课/子集校验（单课模式默认不覆写全局报告，防并发写冲突）与 `--run-lesson-tests` 联跑课内自检脚本。覆盖：24 课必选文件与目录完整性、`课程与工单映射.json` 24 课/48 学时/10 工单/175 K 号精确一致性、JSON Schema Draft 2020-12 校验、`COMMON_IDS.json` 角色词典校验、45+45=90 分钟时长与缓冲/精简/断网方案、两页开场与 `isStudentProactiveCatch: true` 不强迫犯错分支、跳课前情、师生隔离（含 `student/` 扫描与 `mail.json` 附件禁指 `acceptance.json.isolationBoundary.teacherOnlyFiles` 跨文件 P0 红线）、隐私与凭证安全、反占位符、相对路径有效性与 5-gram 跨课相似度检测。
  2. `tests/smoke-preview.mjs`：独立端口启动 `preview/serve.mjs` 验证首页、核心脚本样式、`/api/courses` 与全学期 24 课核心 JSON 返回 HTTP 200 且解析无报错，测试结束自动清理进程。
  3. `qa/automation/ACCEPTANCE_CRITERIA.md`：17 项人工 + 自动双重验收标准清单（含 P0/P1/P2 分级与五类验证口径铁律），供独立 Verifier 团队对齐执行。
  4. `reports/validation-report.json`、`reports/VALIDATION_SUMMARY.md`、`reports/smoke-preview-report.json`：最新全学期 24/24 课全绿自动化验收与预览器冒烟正式报告。
- **关键决定**｜
  - 固化 `#86` 人工审核发现的“邮件附件指向 `teacherOnlyFiles` 导致学生视图答案泄露”缺陷为自动化 P0 跨文件红线，实跑立即拦截并推动 E07/E20/E21 全部清零。
  - 精确锁定 `lesson.json.knowledgePoints` 主讲 K 号比对，将回顾 K 号严格分流至 `reviewKnowledgePoints`，防止仅在先修/回顾字段提及而漏配主讲知识点。
- **验证**｜
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --run-lesson-tests`（Node.js v24.14.0，本地离线）：**退出码 0，`已落盘=24/24 | PASS=24 WARN=0 FAIL=0 | K覆盖=175/175`**，四大公共基线 0 缺陷，24 课自带 `tests/verify-e##.mjs` 全部通过，跨课相似度告警 0。
  - `node work/antigravity/ag09-swarm/tests/smoke-preview.mjs --port 4299`：**退出码 0，`status=PASS | passed=101 failed=0`**，临时服务进程已自动关闭。
  - 未实测项：真实 SQL Server 机房实例执行、教室大屏实际投影与阿里云百炼在线语音合成均不在本轮自动化范围，保持“尚待机房验证”。
- **下一步**｜无阻塞；若后续人工终审触发某课返工，可随时运行 `node work/antigravity/ag09-swarm/tests/validate-all.mjs --run-lesson-tests` 与 `tests/smoke-preview.mjs --port 4299` 复核并刷新 `reports/`。
