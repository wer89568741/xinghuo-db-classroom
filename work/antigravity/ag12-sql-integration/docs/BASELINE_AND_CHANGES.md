# AG12 基线比对与改动清单（BASELINE_AND_CHANGES）

> 基线来源：`public/e24/`（快照清单见 [`coordination/BASELINE_MANIFEST.json`](../coordination/BASELINE_MANIFEST.json)）
> 隔离工作副本：`work/antigravity/ag12-sql-integration/e24/`
> 统一补丁：[`patches/ag12-e24.patch`](../patches/ag12-e24.patch)（360,620 bytes，UTF-8，`git apply --check` 已通过）

## 总体统计

| 指标 | 数值 | 说明 |
|---|---|---|
| 基线文件总数 | **356** | 含 `assets/`、`lab/`、`living/`、`opening/`、`shoulder/`、`voice/` 及根目录全部文件 |
| 保持不变文件数 | **339** | 所有音视频/图片素材、`lab/*.sql` 原始脚本、`index.html`、`sql-exec.ps1`、`opening/`、`living/`、`shoulder/`、`voice/` 均零改动 |
| 修改文件数 | **17** | 严格限定在 WS3–WS7 各自独占的 `.mjs` / `.js` / `.css` 文件内 |
| 新增文件数（`e24/` 内） | **0** | 无多余散落文件 |
| 删除文件数（`e24/` 内） | **0** | 完整保留既有文件 |
| 净代码行变化 | **+4,330 / -629** | 覆盖后端 SQL/FS/Server、核心模型/模拟、Web SSMS 与 Win11 资源管理器 |

## 17 个修改文件明细（SHA256 与改动摘要）

| 文件（相对 `e24/`） | 归属工作流 | 行变更 | 大小变化（字节） | 基线 SHA256（前12位） | 终版 SHA256（前12位） | 核心改动摘要 |
|---|---|---:|---:|---|---|---|
| `bridge.mjs` | WS3 (`backend-sql`) | +9/-4 | 2,610 → 2,855 | `fecad6b83de0` | `6eba55df403f` | 扩展安全库名白名单支持独立实验空间 `XN24_S<n>`（及其 `_Full`/`_Diff`/`_Time`），保持对系统库与非法标识的严格拦截 |
| `engine.mjs` | WS3 (`backend-sql`) | +1684/-105 | 19,284 → 86,048 | `081be7c0b3a4` | `656f436eff0c` | 多级只读四表结构识别（无需 `E24FourTables`）、5 受保护库硬写保护、真实 `msdb` 6 状态备份历史、`RESTORE HEADERONLY`/`FILELISTONLY` 恢复链与目标冲突核验（禁 `REPLACE`）、独立实验空间管理、AG11 环境状态聚合、可注入 Mock/Fixture 适配器钩子 |
| `file-service.mjs` | WS4 (`backend-fs-server`) | +467/-42 | 6,729 → 23,468 | `a67807c2dec9` | `8df0471dccb9` | 真实磁盘扫描授权 SQL Server 备份目录 + `XN24_S*` 子目录；`path.resolve`+`realpathSync` 路径收口禁穿越/软硬链接；安全课堂命名过滤（零硬编码早班文件名，排除 `XH24_T*`/系统库/私密文件）；与 `msdb` 全外连接生成统一 `DiskFileEntry[]`；提供 `listDirectory`/`fileProperties`/`locateRead` 及真实文件禁删改移保护 |
| `server.mjs` | WS4 (`backend-fs-server`) | +281/-108 | 7,648 → 14,826 | `a29dabb3aeac` | `3c37516d53d8` | 端口优先级 `--port` > `PORT` > 位置参数 > `4274`（4330 隔离）；`--fixture` 离线夹具模式（显式标注 `mockFixture:true`）；实现 `/api/fs/list`、`/api/fs/properties`、`/api/backup/history`、`/api/backup/inspect` 及 AG11 `/api/env/*` 路由；对 `/api/fs/*` 删改移返回 HTTP 403；导出 `createAppServer` |
| `core.js` | WS5 (`frontend-core-sim`) | +172/-33 | 17,273 → 24,042 | `43e9211daa1b` | `1c191be7247b` | 放行结构校验通过的已有四表库（`legacy_verified_lab`/`protected_five`）执行只读查询与 `03`/`04`/`07` 对比脚本；保留严格写保护与 `PROTECTED_LEGACY_DBS` 拦截；支持独立实验空间脚本库名动态适配（`sqlId` 第 3 参数 `base`） |
| `sql-lab.js` | WS5 (`frontend-core-sim`) | +86/-26 | 3,980 → 6,961 | `8b641393bb3a` | `f4d32b961e1d` | 对接 `/api/fs/*`、`/api/backup/history`、`/api/backup/inspect` 与 `/api/env/*`；传递 `spaceId`/`envMode`/`viewMode`；诚实透传 `modeLabel` 与 `mockFixture` 标识 |
| `simulation.js` | WS5 (`frontend-core-sim`) | +240/-18 | 12,956 → 22,615 | `a2771c902829` | `a984ccdc42b1` | 100% 对齐 14 页四表手册（`Product`/`Customer`/`Orders`/`OrderItem`，3→4→5 单，时间点还原，`08` 权限演示）；补齐模拟模式独立实验空间、6 状态备份历史与统一目录清单；修复空 `active_round` 库 `readAllowed` 规则 |
| `evidence.js` | WS5 (`frontend-core-sim`) | +35/-12 | 9,655 → 10,723 | `2817d10de753` | `3ccccb804abc` | 区分本轮实操、只读已有库核对（`只读核对`）与模拟运行回执，诚实展示真实库名与环境来源 |
| `platform.js` | WS5 (`frontend-core-sim`) | +25/-4 | 4,239 → 5,257 | `6a7a884d04ba` | `c9bd3b97d6a` | 持久化 `spaceId`、`envMode`、`viewMode`、`envChosen` 及实验归属，保障浏览器刷新后完整恢复（场景 M） |
| `app.js` | WS5 (`frontend-core-sim`) | +180/-22 | 23,757 → 32,748 | `d233147eeb8b` | `6a9a29bbff8e` | 顶部环境胶囊与精简三选一入口（【开始新的独立实验】/【查看已有实验】/【使用模拟环境】）；切换失败时回滚状态快照；触发 `e24:files-changed`；完整保留 Living Office、开场动画、越肩转场、DeepSeek 问答、F7/F8 |
| `studio.js` | WS6 (`frontend-ssms`) | +145/-36 | 24,073 → 31,245 | `6079a79322c8` | `d53bfcc3cb3b` | 对象树支持展开只读已有四表库（查看表/列/前 1000 行/属性/备份历史）；所有禁用菜单项与按钮展示清晰教师友好中文原因（`.menu-reason` / `title`）；备份/还原完成后派发 `e24:files-changed` 联动刷新 |
| `dialogs.js` | WS6 (`frontend-ssms`) | +604/-132 | 35,820 → 62,887 | `82af9324e60e` | `4f89f3f03e7b` | 备份历史视图完整区分 6 状态并展示实际磁盘大小 vs 逻辑备份大小与恢复链状态；还原数据库设备选择器严格对齐中文 SSMS 路径并复用 `Explorer24` 授权目录清单；集成 `/api/backup/inspect` 链校验与结构化报错；永不默认勾选 `REPLACE`；保护目标库判断兼顾干净机器与模拟模式 |
| `ssms.css` | WS6 (`frontend-ssms`) | +50/-0 | 11,348 → 15,158 | `c4d362e77d1b` | `2007ae6702f3` | 新增禁用原因提示条（`.menu-reason` / `.foot-reason` / `.inline-reason`）、备份历史 6 状态徽章与只读保护横幅样式 |
| `studio.css` | WS6 (`frontend-ssms`) | +4/-1 | 13,596 → 13,847 | `adefa54c2166` | `3b6d6ef799ea` | 微调工作区环境状态条与弹窗布局，适配 1024x768–1920x1080 |
| `explorer.js` | WS7 (`frontend-explorer`) | +300/-66 | 20,444 → 31,020 | `6210a8ecaf0e` | `a149f1d25c66` | 「此电脑」接入统一授权目录模型（`mounts[]`+`disk[]`）；详细信息视图展示真实名称/状态徽章/修改日期/类型/实际大小/属性/路径；支持面包屑、前进/后退/上一级/刷新/F5、四维排序、右键属性弹窗；监听 `e24:files-changed` 自动刷新；严禁对真实备份文件执行删除/重命名/移动，虚拟回收站仅作用于虚拟练习文件 |
| `explorer.css` | WS7 (`frontend-explorer`) | +47/-20 | 8,213 → 9,837 | `ce608b2fe851` | `64c1d770212c` | 新增文件状态徽章、异常告警横幅、属性弹窗只读保护区块、`.col-attributes` 及三档分辨率响应式断点 |
| `desktop.js` | WS7 (`frontend-explorer`) | +1/-0 | 7,983 → 8,024 | `61caf8763dd7` | `4690660c7d8f` | 在 `bring()` 中仅增加 1 行 `Explorer24?.onFocus?.()` 刷新钩子；窗口拖拽、八向缩放、最大化/还原、任务栏行为零改动 |

## 校验方式

- `git apply --check work/antigravity/ag12-sql-integration/patches/ag12-e24.patch`：退出码 `0`，可干净应用于 `public/e24/`。
- `git status --short --branch`：`public/e24/` 及其余所有仓库目录零变更。
