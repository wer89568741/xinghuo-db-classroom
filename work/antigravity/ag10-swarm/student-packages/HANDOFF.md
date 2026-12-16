# 学生材料闭合与师生隔离工程组（`student-packages`）交接记录

## 2026-12-15 18:50 · AG10 学生材料闭合与师生隔离工程 · 已完成（待终审闭环） · student-packages → qa-auditor / student-sim / platform-preview / coord-ops

- **目标与范围**｜
  - 强制修复 **AG10-P1-006**（5 课 9 处缺失依赖：E02 3 份 CSV + `student-handbook.md`、E03 `paper-slips-raw.json` + `student-handbook.md`、E06/E11 `student-handbook.md`、E13 `01-宽表合成样例与1NF反例.json`）。
  - 为 E01–E24 全部 24 课生成剥离教师内容的独立 `courses/E01..E24/student-handbook.md`，同步闭环 `student-sim` `#31` 提出的 `SIM-003/004/005/012`（17 节实验课顶部选库/`USE`红线、24 课排错速查表、零教师泄露、24 课末尾 2 条进阶底层原理思考）。
  - 编写并运行 `tools/build-student-packages.mjs`，在 `db-safety` 完成全部 50 份 SQL 加固后重跑终包，生成 24 份独立目录与 UTF-8 `.zip` 并经系统 `.NET ZipFile` 隔离解压复验；E24 严格对齐 AG06 四表 `XiangNong_Lab`（`00`–`07`），绝不含 `08`/`99`。
  - 严格未修改 `work/antigravity/ag10-swarm/` 以外任何文件。
- **工作现场**｜工作目录 `d:\DATA_BASE`，独占写入路径：`work/antigravity/ag10-swarm/student-packages/`、`tools/build-student-packages.mjs`、`reports/STUDENT_PACKAGE_AUDIT.md`、`courses/E01..E24/student-handbook.md`、`courses/E02/lab/*.csv`、`courses/E03/lab/*.json`、`courses/E13/lab/*.json`（另应 `course-e01-04` `#29` 协同请求拷入 E01/E02/E04 8 份基线辅助 JSON，其中 `E04/lab/correct-relation-schemas.json` 已在学生包中严格剔除）。
- **已完成**｜
  - [build-student-packages.mjs](../tools/build-student-packages.mjs)：一键生成 24 课 `student-handbook.md`、构建 24 份 `student-packages/E01..E24/` 与 `E01..E24-student-package.zip`、隔离临时目录解压复验并输出 [STUDENT_PACKAGE_AUDIT.md](../reports/STUDENT_PACKAGE_AUDIT.md) 与 [MANIFEST.json](./MANIFEST.json)。
  - 缺失学生数据文件：`courses/E02/lab/v1_原始台账.csv`、`v2_合作社改地址.csv`、`v3_仓库改数量_最终版.csv`、`courses/E03/lab/paper-slips-raw.json`、`courses/E13/lab/01-宽表合成样例与1NF反例.json`。
  - 全学期 24 份独立学生安全手册：`courses/E01..E24/student-handbook.md`。
  - 全学期 24 份学生候选目录与压缩包：`student-packages/E01..E24/`、`student-packages/E01..E24-student-package.zip`。
- **关键决定**｜
  - 为严守独占写入边界不改 `courses/E##/student/*.md` 原文件，打包脚本在 `student-packages/E##/student/*.md` 副本中自动将残留 `../handbook.md` 重写为 `../student-handbook.md`，确保包内无原始 `handbook.md` 且相对链接 100% 闭合。
  - 采用带 UTF-8 标志位（`0x0800`）的标准 ZIP 写入 + Windows `.NET System.IO.Compression.ZipFile` 真实解压复验，保证中文文件名跨平台无乱码。
  - E24 严格以 AG06 四表 `00`–`07` 脚本 + `four-table-reference.json` + 学生实操单入包，硬编码禁止 `08-教师权限管理演示.sql`、`99-教师专用清理.sql` 与 `ag06-script-map.md`。
- **验证**｜
  - `node work/antigravity/ag10-swarm/courses/E02/lab/compare-versions.mjs` → exit 0 (`csvMismatches: []`)。
  - `node work/antigravity/ag10-swarm/courses/E03/lab/verify-entities-and-price.mjs` → exit 0。
  - `node work/antigravity/ag10-swarm/tools/build-student-packages.mjs`（于 `db-safety` `#44` 完成后重跑终包）→ exit 0：**24/24 PASS**，相对链接 **320 检 / 0 断链**，师生隔离/密钥/隐私扫描 **0 泄露**。
  - SHA-256 校验：`student-packages/E17|E18|E23/lab/*.sql` 与 `db-safety` 最新加固稿逐字节一致（E17 `01`: `ce8ef7f85c59`、E18 `01`: `256cb8750b51`、E23 `01`: `03e8bc1bda7c`、E23 `04`: `ae6caffbbc9b`）。
  - 未实测项：真实机房 SQL Server 执行学生包 `.sql` 脚本、真人学生课堂试讲（标注【未实测】）。
- **下一步**｜等待 `@qa-auditor` 终包复验与 `@student-sim` / `@qa-e2e` 全量走查；若后续有课程或 SQL 修订，重跑 `node work/antigravity/ag10-swarm/tools/build-student-packages.mjs` 即可刷新全部 24 份终包与审计报告。
