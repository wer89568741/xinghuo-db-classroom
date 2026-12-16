# 星火数科全平台 · 既有美术资产盘点与一致性审计（ART_ASSET_AUDIT）

> 编制：art-design（AG11 美术总监）  
> 盘点范围：`ag11-platform/web/assets/`（AG11 新增主视觉）、`public/e24/assets/`（只读复用）与 `work/antigravity/ag10-swarm/art/generated/`（只读复用）  
> 服务映射约定（由 `arch-core` 在 `server/serve.mjs` 提供）：
> - `/assets/*` → 映射自 `ag11-platform/web/assets/`（AG11 专属主视觉）
> - `/assets/e24/*` → 只读映射自 `public/e24/assets/` 与 `public/e24/voice/`
> - `/assets/ag10/*` → 只读映射自 `work/antigravity/ag10-swarm/art/generated/`

---

## 1. 盘点结论摘要

经实地核查与原图目视复核，平台美术资产由“AG11 新增 2 张 16:9 定制主视觉 + 既有仓库定稿资产零拷贝只读复用”组成：

- **`ag11-platform/web/assets/`（AG11 新增主视觉，已实图复核通过）**：
  - `e24-launch-hero.jpg`（`/assets/e24-launch-hero.jpg`）：E24 课程启动页专属 16:9 现代都市国漫背景。画面包含陆工空置人体工学椅、双屏待机显示器、黄色交接便签、金属保温杯、湘江晨曦天际线；左侧约 35% 为深暮靛蓝干净留白，适配五键主菜单高可读排版。**复核确认：无文字、无 Logo、无人物，100% 遵守 E24 陆工休假不出镜红线。**
  - `hall-campus-hero.jpg`（`/assets/hall-campus-hero.jpg`）：课程大厅 16:9 星火数科全景晨光工作区主视觉。画面包含现代木格栅顶棚、玻璃会议室与湘江晨光落地窗；左侧为深冷暮蓝暗面，供大厅标题与续课入口高对比排版。**复核确认：无文字、无 Logo、无人物，与暮蓝晨光设计系统色温完全吻合。**
- **`public/e24/assets/`**：共 **26 个资产文件**（含 1 个品牌 SVG、6 张成年定稿立绘、6 张方形头像、4 张高质量场景/剧照底图、8 张 Q 版工位精灵、1 张微缩办公室总图）。
- **`work/antigravity/ag10-swarm/art/generated/`**：共 **14 张原创课次关键帧 PNG**（覆盖 E01/E02/E04/E08/E09/E11/E12/E14/E17/E18/E20/E22/E23/E24 重点业务场景与事故剧照）。

---

## 2. `public/e24/assets/` 精确盘点与复用规则

| 类别 | 文件名 | 服务访问路径 | 适用页面与合规边界 |
|---|---|---|---|
| **品牌标识** | `spark.svg` | `/assets/e24/spark.svg` | 全平台左上角品牌标识（大厅/启动页/教学准备/加载态） |
| **场景主视觉** | `xiangjiang.png` | `/assets/e24/xiangjiang.png` | 课程大厅 Hero 主视觉、通用启动页默认暮蓝晨光背景 |
| **场景主视觉** | `epilogue.png` | `/assets/e24/epilogue.png` | E24 启动页/收官氛围底图（星火数科晨光玻璃门，无陆工） |
| **剧情剧照** | `glass-door.jpg` | `/assets/e24/glass-door.jpg` | E01 序章及课程封面剧照（陈一航与唐悦推拉玻璃门） |
| **剧情剧照** | `handoff.jpg` | `/assets/e24/handoff.jpg` | E24/工作交接场景参考图 |
| **办公室底图** | `office.jpg` | `/assets/e24/office.jpg` | 仅限微缩办公室运行场景或 Esc 控制台背景参考 |
| **成年立绘（安全复用）** | `portrait-chen.jpg`、`portrait-tang.jpg`、`portrait-xu.jpg`、`portrait-su.jpg`、`portrait-zhou.jpg` | `/assets/e24/portrait-*.jpg` | 启动页右侧立绘、角色简介、课程卡点缀；必须使用 `.ag-portrait-frame` 防裁头 |
| **成年立绘（条件限制）** | `portrait-lu.jpg` | `/assets/e24/portrait-lu.jpg` | 仅限 E01–E23 陆工在岗课次使用；**E24 启动页与一切画面严禁加载或展示！** |
| **方形头像** | `avatar-chen/tang/xu/su/zhou.jpg`（`avatar-lu.jpg` E24 禁用） | `/assets/e24/avatar-*.jpg` | 仅用于对话气泡、通知消息、邮件发件人头像，不作主视觉大图 |
| **Q 版工位图** | `seat-{chen,tang,su,xu}[-slack].png` | `/assets/e24/seat-*.png` | 仅限微缩办公室内部使用，**严禁混入启动页、大厅或 Esc 控制台** |

---

## 3. `work/antigravity/ag10-swarm/art/generated/` 课次关键帧复用表

以下 14 张定稿关键帧可直接用于「数据库原理与应用」24 课大厅选课卡片与对应课次启动页背景，未单独立绘的过渡课次按阶段就近复用相邻关键帧或 `xiangjiang.png` / `glass-door.jpg`：

| 课次 | 文件名 | 服务路径 | 画面主题 |
|---|---|---|---|
| E01 | `e01_morning_arrival_slips.png` | `/assets/ag10/e01_morning_arrival_slips.png` | 晨间入职与纸质到货单 |
| E02 | `e02_excel_chaos_desk.png` | `/assets/ag10/e02_excel_chaos_desk.png` | 三份最终版表格混乱桌面 |
| E04 | `e04_er_whiteboard.png` | `/assets/ag10/e04_er_whiteboard.png` | 白板 E-R 概念建模 |
| E08 | `e08_wrong_db_master_warning.png` | `/assets/ag10/e08_wrong_db_master_warning.png` | 切错 master 库告警 |
| E09 | `e09_warehouse_negative_stock.png` | `/assets/ag10/e09_warehouse_negative_stock.png` | 仓库 `-5` 箱负库存核查 |
| E11 | `e11_eight_phone_numbers_board.png` | `/assets/ag10/e11_eight_phone_numbers_board.png` | 8 处电话修改异常看板 |
| E12 | `e12_one_yuan_flash_alert.png` | `/assets/ag10/e12_one_yuan_flash_alert.png` | 一元购批量误改告警 |
| E14 | `e14_seven_table_blueprint.png` | `/assets/ag10/e14_seven_table_blueprint.png` | 七表范式演进蓝图 |
| E17 | `e17_missing_third_coop.png` | `/assets/ag10/e17_missing_third_coop.png` | 遗漏第三家合作社（外连接） |
| E18 | `e18_spinning_loader_night_tuning.png` | `/assets/ag10/e18_spinning_loader_night_tuning.png` | 夜间慢查询转圈调优 |
| E20 | `e20_missing_one_cent_ledger.png` | `/assets/ag10/e20_missing_one_cent_ledger.png` | 对账台账一分钱尾差 |
| E22 | `e22_double_deduction_trigger_test.png` | `/assets/ag10/e22_double_deduction_trigger_test.png` | 触发器双重扣减测试 |
| E23 | `e23_live_stream_last_box.png` | `/assets/ag10/e23_live_stream_last_box.png` | 助农直播夜最后一箱并发 |
| E24 | `e24_glass_door_pull_epilogue.png` | `/assets/ag10/e24_glass_door_pull_epilogue.png` | 终章玻璃门晨光（与 `epilogue.png` 同源，无陆工） |

---

## 4. 一致性审查红线清单（供 `qa-review` 与各前端模块核验）

1. **零裂图检查**：所有 `<img>` 须核对 `/assets/e24/*` 与 `/assets/ag10/*` 精确文件名；图片加载前容器具备 `--ag-bg-elevated` 底色，严禁出现首帧黑块或白闪。
2. **零变形与零裁头**：立绘容器强制 `object-fit: cover; object-position: center 12%`；宽幅场景底图强制 `object-fit: cover; object-position: center`。
3. **E24 零陆工核验**：第 24 课（`E24`）启动页及运行时开场、办公室中，严禁出现 `portrait-lu.jpg`、`avatar-lu.jpg` 或任何陆工人物画面。
4. **隐私与合成数据核验**：所有展示用插图与占位文案均使用虚构「湘农鲜达」助农项目，0 真实学生姓名/学号/订单/密钥。
