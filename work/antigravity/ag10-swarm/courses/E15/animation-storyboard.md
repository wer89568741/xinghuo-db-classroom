# E15《老周又来要数据了》动画分镜与素材引用说明

> 视觉规范遵循：[美术风格圣经](../../art/ART_STYLE_BIBLE.md) · 严格执行四画面分场制与双比例隔离（常驻办公室仅用 2.5 头身 Q 版，开场与正式对话立绘仅用正常比例现代都市国漫）。  
> 投影基准：`1920×1080`（兼容 `1024×768`），关键数据对比禁止仅用红绿区分，一律同时配数值、分母与文字状态标识。

---

## 一、两页动态开场分镜

### 开场第一页（业务冲突与红圈定格 · 约 25 秒）

| 镜头编号 | 画面模式 | 视觉节拍与构图 | 复用素材（相对路径） | 排字焦点 |
|---|---|---|---|---|
| `SHOT-E15-OP1` | 模式 B（正式剧情） | 研发一组上午工作全景，右侧入口处周明（亮橙挂绳、手持手机）急步走近，大屏并排浮出两封邮件卡片 | [handoff.jpg](../../../../../public/e24/assets/handoff.jpg)、[portrait-zhou.jpg](../../../../../public/e24/assets/portrait-zhou.jpg) | 徽章：`E15 · 跨工单 T05/T06 · 第三幕`；标题：`老周又来要数据了` |
| `SHOT-E15-OP2` | 模式 D（主管点题） | 许岚（低盘发浅灰西装、手持宝蓝文件夹）从容切入右侧，程序层动画在县里来信的“全部签约合作社”下方画出醒目红圈 | [portrait-xu.jpg](../../../../../public/e24/assets/portrait-xu.jpg) | 钩子句：`运营问成交社均，县里问全部签约社——两封信能共用一个平均数吗？` |

### 开场第二页（跨工单任务与七步路径预览）

| 区域 | 视觉风格 | 展示内容 | 复用素材 |
|---|---|---|---|
| 左侧工单卡 | 纸白 `#FFFDF5` + 文件夹蓝 `#285E9B` | 2026-10 双口径任务要点、4 条可检验目标与 `K081`–`K099` 核心标签 | [spark.svg](../../../../../public/spark.svg) |
| 右侧实验预览 | 墨蓝 `#122F49` 卡片流 | 4 项关键实验卡：NULL 三值逻辑、WHERE vs HAVING、LEFT JOIN 防退化、150 vs 100 双口径分母 | [office.jpg](../../../../../public/e24/assets/office.jpg) |

---

## 二、五幕课堂核心镜头分镜

| 幕次 | 镜头编号 | 画面模式 | 镜头内容与数据可视化 | 素材引用 |
|---|---|---|---|---|
| 第一幕 | `SHOT-E15-A1` | 模式 C（邮箱双栏） | 老周来信与许岚批注邮件左右并排，底部展示 3 家签约合作社清单徽章（`COOP_A` / `COOP_B` / `COOP_C`） | [avatar-zhou.jpg](../../../../../public/e24/assets/avatar-zhou.jpg)、[avatar-xu.jpg](../../../../../public/e24/assets/avatar-xu.jpg) |
| 第二幕 | `SHOT-E15-A2` | 模式 C（SQL 查询台） | 预测投票浮层覆盖查询结果区；运行后左侧高亮 `Remark = NULL → 0行（UNKNOWN）`，右侧高亮 `WHERE >=100 → COOP_B=120 ✕` vs `HAVING >=150 → COOP_B=200 ✓` | [avatar-chen.jpg](../../../../../public/e24/assets/avatar-chen.jpg)、[avatar-lu.jpg](../../../../../public/e24/assets/avatar-lu.jpg) |
| 第三幕 | `SHOT-E15-A3` | 模式 C（分栏对照） | 左侧展示 `LEFT JOIN + WHERE Status='已支付'` 退化过程（`COOP_C` 行从灰变淡并被 `WHERE` 剪除，剩 2 行）；右侧条件移入派生表并 `COALESCE` 补零，3 行稳稳点亮（`100 / 200 / 0`，均 `100.00 元 ✓`） | [portrait-lu.jpg](../../../../../public/e24/assets/portrait-lu.jpg) |
| 第四幕 | `SHOT-E15-A4` | 模式 C（七步卡片流） | `NOT IN (含NULL) → 0行 ✕` 与 `NOT EXISTS → COOP_C ✓` 并排定格；下方展开 `UNION` 3 行完整通报清单与 T-SQL `TOP (2)` / `SELECT INTO` 静态核对徽章（标琥珀色 `尚待机房验证`） | [avatar-tang.jpg](../../../../../public/e24/assets/avatar-tang.jpg) |
| 第五幕 | `SHOT-E15-A5` | 模式 D（对话立绘） + 伏笔定格 | 许岚点头认可双口径说明；末镜切至 B 桌唐悦，屏幕呈现排版清爽的运营版“社均 150 元”月报草稿，角落静静停着三社名单图标，衔接 E16 | [portrait-xu.jpg](../../../../../public/e24/assets/portrait-xu.jpg)、[portrait-tang.jpg](../../../../../public/e24/assets/portrait-tang.jpg)、[handoff.jpg](../../../../../public/e24/assets/handoff.jpg) |

---

## 三、离线与无障碍说明

1. 全课语音默认以 `dialogue.json` 纯字幕方式呈现（`audioFile: null`），保留 `spokenText` 供后续阿里云百炼合规合成，教师机不运行本地语音推理。
2. 所有数据对照（`150 vs 100`、`120 vs 200`、`0行 vs 1行`）均带显式文字与 `✓`/`✕` 徽章，无色觉障碍歧义。
3. E15 为日常剧情课次，100% 复用仓库已核验高质量视觉资产，零伪造占位图。
