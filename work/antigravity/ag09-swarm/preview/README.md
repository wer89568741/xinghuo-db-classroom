# 星火数科 · 湘农鲜达（AG09）全学期 24 课轻量课程预览器

面向《数据库原理与应用（D7310260）》全学期 24 课的独立离线课程预览器与课内特色交互工作台。完全采用原生 HTML5 + ES Modules + CSS3 + Node.js 内置模块构建，**零外部依赖**，无需联网或安装 npm 包，无需连接真实 SQL Server，即可在 Windows / Linux / macOS 本地直接运行。

---

## 一、快速启动

### 方式 1：Windows 双击启动
直接双击当前目录下的 [启动预览.cmd](./启动预览.cmd)（默认端口 `4290`，自动打开默认浏览器访问 `http://127.0.0.1:4290/`）。

### 方式 2：命令行启动（支持自定义端口）
在 `work/antigravity/ag09-swarm/` 目录下运行（Node.js >= 20）：

```bash
node preview/serve.mjs
# 指定端口
node preview/serve.mjs --port 4290
```

服务就绪后访问 `http://127.0.0.1:4290/`。按 `Ctrl + C` 停止服务。

---

## 二、目录与文件说明

- [index.html](./index.html)：预览器主入口（原生 HTML5，零 CDN 依赖）。
- [styles.css](./styles.css)：高对比度课堂与大字投屏样式表，含师生视图隔离横幅样式。
- [app.js](./app.js)：主控制器，负责全学期 24 课数据装载、两页动态开场、剧情/对白工作台、星火邮箱 & IM、教师控场（F7/F8/跳课/过期消息丢弃）与 90 分钟走课验收视图。
- [widgets.js](./widgets.js)：9 个重点课专用可交互实验组件 + 通用 `seven_step_card_flow` 七步交互卡片流渲染器。
- [semester-data.js](./semester-data.js)：全学期 E01–E24 基线索引（严格对齐 `standards/COMMON_IDS.json` 与课程映射真源），在某课尚未落盘时提供平滑基线预览；实盘 `courses/E##/*.json` 落盘后自动优先装载实盘数据。
- [serve.mjs](./serve.mjs)：零依赖静态与 API 服务，只读挂载 `ag09-swarm/` 下的 `courses/`、`standards/`、`story/`、`curriculum/`、`database/`、`art/`、`coordination/`、`qa/`。
- [启动预览.cmd](./启动预览.cmd)：纯 ASCII + CRLF 的 Windows 一键启动脚本。

---

## 三、服务端接口

| 路径 | 方法 | 说明 |
| --- | --- | --- |
| `/` 或 `/index.html` | GET | 预览器首页 |
| `/app.js` `/styles.css` `/widgets.js` `/semester-data.js` | GET | 预览器前端静态资源 |
| `/api/health` | GET | 服务健康检查 |
| `/api/courses` | GET | 自动扫描 `courses/E01`..`courses/E24`，返回 24 课落盘状态、JSON 数量、90 分钟核算与协调状态 |
| `/api/course/:id` | GET | 聚合返回单课 10 份 JSON、Markdown 文档与 `student/`/`lab/`/`assets/`/`tests/` 清单 |
| `/api/standards` | GET | 返回 `standards/COMMON_IDS.json`、`standards/course-schema.json` 及 `story/`/`curriculum/`/`art/` 清单 |
| `/courses/E##/<file>` | GET | 直接只读访问已落盘课程包中的 JSON、SQL、Markdown 或素材文件 |
| `/api/file?path=<rel>` | GET | 在 `ag09-swarm/` 白名单目录内安全读取相对路径文件（用于邮件附件与学生包在线预览） |

---

## 四、核心教学与验收功能

1. **全学期 24 课总览面板**：支持按 6 阶段（`stage1`–`stage6`）、10 工单（`T01`–`T10`）、教室/机房场地、实盘/基线状态与关键词即时筛选。
2. **两页动态开场播放器**：支持第 1 页情境引入与第 2 页可检验学习目标切换，支持键盘 `→` / `←` 翻页。
3. **剧情与角色对话工作台**：
   - 双主角视角切换（陈一航 / 唐悦），自动适配 `heroVariant`，同时严格保持犯错归属固定不变。
   - 分幕推进、教师停顿位、不强迫犯错分支（`isStudentProactiveCatch`）高亮、固定对白（含百炼口语稿）与教师主动提问三级提示阶梯演示。
   - 教师控场：`F7` 安静模式（静音语音与 IM 提醒）、`F8` 暂停遮罩、任意跳课前情补充弹窗（含注入快照与防剧透屏蔽提示）、切课/重跑/重置自动丢弃过期消息队列提示。
4. **星火邮箱 & 星火 IM 交互面板**：真实渲染 `mail.json` 与 `im.json`，支持点击打开附件预览、试写回信并实时校验必备栏目与验收自检项、按触发条件分步推送群聊/私聊与模拟重跑丢弃过期 IM。
5. **9 大课内特色交互组件 + 通用七步卡片流（全部实时计算，零假按钮）**：
   - **E02**：三份“最终版”台账多人覆盖时间线回放 + 单元格丢失更新高亮 + 权限边界交互判断。
   - **E03**：纸单字段拖拽/点选归类（顾客/商品/订单/订单明细）+ 今日涨价历史单价对照。
   - **E04**：E-R 图 M:N 拆分对比 + 关系模式主外键交互标定 + 一单多品/一品多单实时验证器。
   - **E06**：关系代数分步可视化推演器（`σ` / `π` / `⋈` / `−` 实时定位 `COOP_C` 消失与找回）。
   - **E09**：CHECK（含 `>= 0` 与 `> 0` 边界对比）与外键五组写入对照实验台（`-5 / 0 / 8 / C999 / C1`）。
   - **E13**：宽表更新/插入/删除三大异常复现 + 1NF → 2NF → 3NF 范式逐步分解与单点修改验证。
   - **E17**：三家合作社月报口径实时对比器（`INNER JOIN` 150 元 / `LEFT JOIN + WHERE` 陷阱 / `LEFT JOIN + ON + COALESCE` 100 元，支持实时改数复算）。
   - **E21**：T-SQL `GO` 批次实时切分与 `@变量` 作用域模拟执行器（含 `Msg 137` 与 `CASE` 退款边界试算）。
   - **E23**：双会话并发争抢“最后一箱”时序步进器（无锁超卖 vs 条件扣减事务 + 死锁演示 + 隔离级别切换）。
   - **其余 15 课**：通用 `seven_step_card_flow` 互动卡片流（预测 → 操作 → 观察 → 反例 → 解释）。
6. **90 分钟走课节奏、验收清单与师生视图隔离**：
   - 渲染 45+45 分钟节奏条，支持一键切换“常规 90 分钟 / 进度落后精简方案 / 断网备用方案”。
   - 交互勾选 `acceptance.json` 验收标准并查看隔离边界与隐私自检状态。
   - 切换“学生视图”时严格隐藏 `teacher-runbook.md`、AI 角色边界配置与教师专用参考提示。
