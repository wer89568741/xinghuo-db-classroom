# 第 16 课《这份报表看起来很完美》开场与关键镜头分镜说明

> 对齐总纲：[ART_STYLE_BIBLE.md](../../art/ART_STYLE_BIBLE.md) · [openings-24.json](../../animation/openings-24.json) · [OPENINGS_AND_STORYBOARDS.md](../../animation/OPENINGS_AND_STORYBOARDS.md)  
> 表现规格：日常剧情（高复用轻量化演出，复用现有定稿资产，零重复开发 AG07/AG08）  
> 素材索引：[./assets/asset-manifest.json](./assets/asset-manifest.json)

---

## 一、两页动态开场分镜（总长 9.0s + 5.5s，手动翻页）

### 第一页：封面与“发送键前急刹”情境引入（9.0 秒）

| 时间段 | 画面构图与素材复用 | 运镜与动效节拍 | 静音自明锚点 |
|---|---|---|---|
| `0.0–3.0s` | 复用 B 桌近景底图 [desk.jpg](../../../../../work/ag06-opening/assets/desk.jpg) 与唐悦手指悬停鼠标帧 [reach.jpg](../../../../../work/ag06-opening/assets/reach.jpg)；屏幕内排字呈现 2026-10 已支付月报（COOP_A 100 / COOP_B 200 / 社均 150 元，逐笔全绿勾） | 镜头沿桌面缓慢微推向“发送月报”按钮，手指悬停半拍准备按下 | 报表金额逐笔绿勾 + 光标停在“发送”键上方 |
| `3.0–6.2s` | 左侧滑入星火 IM 气泡（复用 [avatar-chen.jpg](../../../../../public/e24/assets/avatar-chen.jpg)），拖入《三家签约合作社只读对照清单》，并排形成“报表 2 行 vs 签约 3 家”醒目对照 | 鼠标点击动作急刹停住；第三家合作社 `COOP_C` 位置亮起虚线空缺框 | “2 行 vs 3 家”大号高对比红蓝角标 |
| `6.2–9.0s` | 右侧淡入唐悦定妆立绘 [portrait-tang.jpg](../../../../../public/e24/assets/portrait-tang.jpg)，左侧揭开主片名《这份报表看起来很完美》与工单 `T05` / 实验四徽章 | 主动作结束后进入低频待机（仅轻微呼吸与光尘），**不自动翻页** | 完整标题、副标题与 `WHERE` vs `HAVING` 预测问题 |

### 第二页：可检验学习目标与入工位交接（5.5 秒）

| 时间段 | 画面构图与素材复用 | 运镜与动效节拍 | 教控红线 |
|---|---|---|---|
| `0.0–1.5s` | 纸白 `#FFFDF5` 实验四核验单从左侧展开，顶部嵌入 `WHERE → GROUP BY → HAVING → ORDER BY` 逻辑流水线色条 | 流水线节点依次点亮强调蓝 `#105680` | 响应 `F7` 安静、`F8` 冻结、`reducedMotion` 直达终画 |
| `1.5–4.3s` | 3 条绑定 `K174` 的可检验目标依次滑入；右侧稳停唐悦立绘 | 高亮 `4 笔 300 元`、`IS NULL`、`WHERE vs HAVING`、`单表边界` 四个实测关键词 | 正文字号在 1080p 设计坐标不低于 31px，兼容 4:3 |
| `4.3–5.5s` | 底部浮现课前预测题与手动按钮“打开机房 SQL 工作台 · 核对月报明细” | 静帧等待教师点击，**严禁自动切入工位或自动启动工具** | 点击后调用 AG08 `daily` 路由推镜入主角电脑 |

---

## 二、课内五幕画面模式切换表（严格守住双比例红线）

| 幕次 | 画面模式 | 使用素材（均核验存在于仓库） | 比例隔离检查 |
|---|---|---|---|
| 常驻待机 | 模式 A · 2.5 头身 Marvis 白色办公室 | `public/e24/assets/office.jpg` + AG07 `PRESET_NORMAL_OFFICE`（五人全员在岗） | 全程仅 Q 版小人，无正常比例立绘混入 |
| 第一幕 · 发送前急刹 | 模式 C · 第一人称主角电脑 | `work/ag06-opening/assets/desk.jpg` + IM 浮卡（`avatar-chen.jpg`、`avatar-zhou.jpg`） | 代码与月报并排，不弹遮挡式立绘 |
| 第二幕 · 基础筛选实操 | 模式 C · 机房 SSMS 工作台 | SQL 编辑器与结果回查网格（`XiangNong_Stage5_E16Lab`） | 编辑期间收起所有立绘，保持焦点稳定 |
| 第三幕 · 苏瑾三道暗礁 | 模式 D · 正式对话立绘层 | `public/e24/assets/handoff.jpg` + `portrait-su.jpg` | 背景降对比度并隐去后台对应 Q 版小人，对话完立即收起 |
| 第四幕 · WHERE vs HAVING | 模式 C · 双栏对照面板 | 左侧 `WHERE >= 100` 与右侧 `HAVING SUM >= 100` 同步联动 4 条明细 | 告警仅在数值框出现，办公室底图零红闪 |
| 第五幕 · 许岚验收收尾 | 模式 D · 正式对话立绘层 | `public/e24/assets/handoff.jpg` + `portrait-xu.jpg` | 钢笔停在“全部”二字下方引出 E17，结束后安全回办公室 |
