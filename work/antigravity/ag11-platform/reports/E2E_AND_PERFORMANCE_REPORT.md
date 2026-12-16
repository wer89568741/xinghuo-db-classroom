# AG11 自动化测试、多分辨率 E2E 回归与性能报告

- **执行角色**：`qa-e2e`（自动化测试、多分辨率验证与性能回归主程）
- **验证时间**：2026-12-15
- **运行环境**：Windows · Node.js `v24.14.0` · Playwright（Chromium / `msedge` `v158.0.4370.33` headless）
- **测试服务**：AG11 独立本机服务 `server/serve.mjs`（隔离测试端口 `4325`，测试结束后自动清理子进程，未触碰 `4274`、`4320` 或任何真实 SQL Server）
- **核心结论**：
  - `tests/api-and-isolation.mjs`：**12 / 12 PASS**（自动化验证通过）
  - `tests/e2e-playwright.mjs`（`--mode full`）：**12 / 12 PASS**（实际运行通过 / 自动化验证通过）
  - 缺陷闭环：本轮发现并跟踪闭环 **4 项缺陷**（`DEFECT-QA-01`、`DEFECT-QA-02`、`DEFECT-QA-03/05`、`DEFECT-QA-04`），复测全部通过，当前 **0 P0 / 0 P1 遗留**。

---

## 一、验证口径分层说明

严格遵循 AG11 诚实验证口径：

| 类别 | 覆盖范围 | 当前状态 |
| --- | --- | --- |
| **实际运行通过** | `server/serve.mjs` 独立服务启动/响应/清理；真实 Chromium（msedge 158）访问课程大厅、启动页、教学准备、系统设置、24 课运行壳与 E24 iframe 完整链路 | **PASS** |
| **自动化验证通过** | `tests/api-and-isolation.mjs`（12/12）；`tests/e2e-playwright.mjs`（12/12，含 6 档分辨率矩阵、24 课隔离矩阵、E24 主链路、Esc/F7/F8 压测） | **PASS** |
| **静态检查通过** | 全目录 51 份源码文件扫描：0 明文 API Key、0 真实 SQL Server 驱动或直连调用 | **PASS** |
| **离线环境受限说明** | Playwright `recordVideo` 依赖 `ms-playwright/ffmpeg-1011/ffmpeg-win64.exe`，当前离线环境未预装该二进制，故未生成 `.webm` 文件；已通过 **17 张 1920×1080 全分辨率关键帧 PNG**（`evidence/e24-journey/01..17.png`）完整覆盖 E24 全链路取证 | **已如实说明并替代取证** |
| **尚待真机验证** | 教室真实投影仪 8 米后排观感、Windows 机房低配物理机实测、真实 SQL Server 接入联调（本轮红线禁连） | **待现场阶段** |

---

## 二、API、师生隔离与安全自动化（`tests/api-and-isolation.mjs`）

原始机器报告：[api-and-isolation-report.json](../evidence/api-and-isolation-report.json)

| 编号 | 测试项 | 结果 | 实测证据 |
| --- | --- | --- | --- |
| API-01 | `GET /api/health` 服务健康检查 | **PASS** | `200`, `mode: "offline-safe"`, `realDbConnected: false` |
| API-02 | 默认正式课程列表隐藏 Python 开发样例 | **PASS** | `courses=1`, `plannedCourses=8`, `devSamples=0` |
| API-03 | 数据库主课程包含完整 24 课索引 | **PASS** | `courseId=db-principles`, `episodes=24` |
| API-04 | 规划中未来课程明确标记 `planned` | **PASS** | `plannedCourses=8`, `allMarkedPlanned=true` |
| API-05 | `?includeDevSamples=1` 返回 Python 开发样例 | **PASS** | `id=python-dev-sample`, `devSample=true` |
| API-06 | 24 课教师视图单课数据加载 | **PASS** | `24/24` HTTP 200 |
| API-07 | 24 课学生视图单课数据加载与师生隔离 | **PASS** | `24/24` HTTP 200，`leaks=0` |
| API-08 | 学生视图请求禁区文件严格返回 403/400 | **PASS** | 14 项探针（含 `teacher-guide.md`、`teaching-plan.md`、`08-*.sql`、`99-*.sql`、`lab/ag06-script-map.md`、`lab/counterexamples-and-recovery.md`、`lab/four-table-reference.json`、`../teacher-guide.md`）全数拦截 |
| API-09 | 环境检测诚实报告（严禁伪造实连） | **PASS** | `200`, `fakedRealSql=false`, `keyLeak=false` |
| SEC-01 | 全仓库静态扫描：0 明文 API 密钥 | **PASS** | 扫描 51 文件，0 命中 |
| SEC-02 | 全仓库静态扫描：0 真实 SQL Server 直连 | **PASS** | 扫描 51 文件，0 命中 |
| API-10 | `/runtime/e24/index.html` 动态注入 | **PASS** | `200`, `injected=true`（零修改 `public/e24/`） |

---

## 三、真实浏览器 Playwright E2E 回归（`tests/e2e-playwright.mjs`）

原始机器报告：[e2e-playwright-report.json](../evidence/e2e-playwright-report.json)

### 3.1 12 项核心 E2E 验收结果（12/12 PASS）

| 编号 | 验证项 | 结果 | 实测结果 |
| --- | --- | --- | --- |
| E2E-01 | 6 档分辨率与缩放矩阵 | **PASS** | 6/6 无横向溢出、0 破图、0 console.error、0 ABC 术语 |
| E2E-02 | 全部 24 课（E01–E24）启动→预备→授课→退出→返大厅 | **PASS** | `passed=24/24`, `failed=0`, `crossPollution=0`, `errs=0` |
| E2E-03 | E24 启动页 5 入口、无破图、无陆工、双主角立绘 | **PASS** | `entries=5/5`, `brokenImgs=0`, `hasLuImg=false`（实图确认陈一航 + 唐悦） |
| E2E-04 | 教学准备严格仅 4 入口 | **PASS** | `tabs=materials,student,env,rehearsal` |
| E2E-05 | 教学准备-学生资料标签页严禁泄露 08/99/教师文档 | **PASS** | `leakDetected=false`（仅 15 项纯学生资料） |
| E2E-06 | 课堂预演绝不污染正式课堂存档 | **PASS** | `officialSaveAfterRehearsal=null` |
| E2E-07 | 从课程大厅到开始授课 ≤ 3 次主要点击 | **PASS** | 实测 **2 次**（课程卡 → 开始授课） |
| E2E-08 | E24 课堂内呼出游戏式 Esc 教师控制台 | **PASS** | `escConsoleVisible=true` |
| E2E-09 | Esc 分层消费（E24 内部弹层先关闭，再按 Esc 呼出控制台） | **PASS** | `layer=#layer`, `after1stEsc=false`, `after2ndEsc=true` |
| E2E-10 | F7 安静 / F8 定格及组合（F8 下开关 Esc 菜单不解除定格） | **PASS** | `f8Before=true`, `f8AfterEsc=true`, `f7WithF8=true` |
| E2E-11 | 刷新后 E24 正式存档持久化且【继续授课】可点击恢复 | **PASS** | `hasSave=true`, `btnFound=true`, `disabled=false` |
| E2E-12 | 全链路与高频 Esc/F7/F8 压测期间 0 报错 | **PASS** | `consoleErrors=0`, `pageErrors=0` |

### 3.2 多分辨率与缩放矩阵明细

| 分辨率 / 缩放 | 逻辑视口 | 首屏耗时 | 大厅横向溢出 | 启动页横向溢出 | 破图数 | Console Error | 截图证据 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `2560×1440` (100%) | `2560×1440@1x` | 1091 ms | 否 | 否 | 0 | 0 | `evidence/multires/hall-2560x1440-100.png`、`launch-e24-2560x1440-100.png` |
| `1920×1080` (100%) | `1920×1080@1x` | 1068 ms | 否 | 否 | 0 | 0 | `hall-1920x1080-100.png`、`launch-e24-1920x1080-100.png`、`prep-e24-1920x1080-100.png`、`settings-1920x1080-100.png` |
| `1920×1080` (125%) | `1536×864@1.25x` | 1020 ms | 否 | 否 | 0 | 0 | `hall-1920x1080-125.png`、`launch-e24-1920x1080-125.png` |
| `1920×1080` (150%) | `1280×720@1.5x` | 995 ms | 否 | 否 | 0 | 0 | `hall-1920x1080-150.png`、`launch-e24-1920x1080-150.png` |
| `1366×768` (100%) | `1366×768@1x` | 985 ms | 否 | 否 | 0 | 0 | `hall-1366x768-100.png`、`launch-e24-1366x768-100.png`、`prep-e24-1366x768-100.png`、`settings-1366x768-100.png` |
| `1024×768` (100%) | `1024×768@1x` | 953 ms | 否 | 否 | 0 | 0 | `hall-1024x768-100.png`、`launch-e24-1024x768-100.png` |

---

## 四、性能指标记录（1920×1080 基准）

| 指标 | 实测值 | 说明 |
| --- | --- | --- |
| 首屏 `DOMContentLoaded` | **80 ms** | 课程大厅基础骨架极速就绪 |
| 首屏 `load` 事件 | **82 ms** | 零外部 CDN 依赖，纯本地加载 |
| 首屏 `FCP`（First Contentful Paint） | **200 ms** | 教室电脑瞬间出画 |
| 首屏 `networkidle` 总耗时 | **1068 ms** | 含 `/api/platform/courses` 24 课元数据与主视觉图加载 |
| 课程大厅 DOM 规模 | **665 节点** | 轻量克制，低配机房友好 |
| E24 启动页切入渲染耗时 | **773 ms** | 含背景图与双主角立绘渲染及过渡等待 |
| 进入 E24 课堂（含 iframe 注入初始化） | **1562 ms** | 含 `/runtime/e24/index.html` 加载与 `ag11-e24-injected.js` 握手 |

---

## 五、缺陷发现与返工闭环记录

| 缺陷编号 | 级别 | 发现环节 | 责任人 | 问题描述 | 复测闭环状态 |
| --- | --- | --- | --- | --- | --- |
| `DEFECT-QA-01` | P1 | `api-and-isolation.mjs` 首轮 | `arch-core` | `E18/bundle?view=student` 的 `mail` 附件未过滤 `./handbook.md` | **已闭环**（`sanitizeForStudentView` 上线，24/24 `leaks=0`） |
| `DEFECT-QA-02` | P1 | 三套视觉方案截图 | `art-design` | `concept-b` CSS 相对路径在 HTTP 下 404 导致样式崩坏 | **已闭环**（HTTP 优先路径修复，重截 `ce=0`） |
| `DEFECT-QA-03/05` | P0 | `E2E-05` 实图审查 | `arch-core` / `ui-prep` | E24 学生资料区混入 `ag06-script-map.md` 等 3 份内部研发/复核文档 | **已闭环**（服务端封禁 403 + 前端白名单，`04-teaching-prep-student.png` 仅余 15 项纯学生资料） |
| `DEFECT-QA-04` | P1 | `E2E-02/12` 与实图审查 | `arch-core` / `ui-launch` | ① `/runtime/e24/api/version` 404 致 console 报错；② E24 启动页立绘未优先展示陈一航+唐悦 | **已闭环**（返回 200 模拟 JSON 致 0 报错；`02-e24-launch-screen.png` 实图确认双主角陈一航+唐悦） |

---

## 六、取证产物清单

- 自动化脚本：`tests/api-and-isolation.mjs`、`tests/e2e-playwright.mjs`
- 机器报告：`evidence/api-and-isolation-report.json`、`evidence/e2e-playwright-report.json`、`evidence/concepts-capture-report.json`
- 视觉对比截图：`evidence/concepts/concept-{a,b,c}-*-{1920x1080,1366x768}.png`（6 张）
- 多分辨率截图：`evidence/multires/*.png`（16 张）
- E24 全链路关键帧：`evidence/e24-journey/01..17-*.png`（17 张）
