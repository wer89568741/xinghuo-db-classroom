# 星火数科（数据库篇）AG10 现有定稿美术与动画资产全景盘点

> 维护组：蜂群 F · 美术与动画资产研发组（`art-director`）  
> 盘点范围：仓库只读定稿基线（`ag07-living-office`、`living-office`、`ag08-transition`、`ag06-opening`、`public/e24`、`lesson-demo`、`ag09-swarm/art` & `animation`）与 `ag10-swarm/` 继承与新增资产  
> 机读总注册表：[ASSET_REGISTRY.json](./ASSET_REGISTRY.json)  
> 风格铁律规范：[ART_CONSISTENCY_GUIDE.md](./ART_CONSISTENCY_GUIDE.md)

---

## 1. 盘点总览与继承结论

| 资产来源目录（相对仓库根） | 视觉体系 / 比例 | 核实媒体文件数 | 资产类别 | AG10 使用策略 |
|---|---|---:|---|---|
| `work/antigravity/ag07-living-office/src/` | **2.5 头身手办 Q 版** | 194 | 活办公室场景分层底图、5 独立椅层、5 桌面道具、5 人全套 Q 版行动/待机精灵（84 帧） | **只读接口对接**（`officeApi.ts`），严禁在 AG10 重复绘制或修改 |
| `work/antigravity/living-office/src/assets/` | **2.5 头身 Q 版 + 正常比例 4K 母版** | 332 | 6 人 4K 定稿立绘母版（`3504×4672`）、6 人标准立绘/头像、Q 版初始层级与多向精灵原稿 | **4K 母版作为定稿锚点只读参考**；不修改原目录 |
| `work/antigravity/ag08-transition/src/assets/` | **过肩推镜过渡（Q 版背影 → 第一人称桌面）** | 49 | 陈一航/唐悦双主角 8 张过肩与 POV 校准底板 + `calibration.json` + 办公室复用精灵 | **只读接口对接**（`TransitionBridgeAPI`），严禁重写转场引擎 |
| `work/ag06-opening/` | **正常比例现代都市国漫（E24 电影感开场）** | 177 | `morning.png`/`desk.jpg`/`reach.jpg`/`press.jpg`/`eye.jpg`/`ink.png` + `run/`（64 帧）+ `meet/`（60 帧） | **E24 开场只读兼容复用**（`window.opening` 接口），严禁修改 |
| `public/e24/` | **双体系完整样板（E24 正式参考）** | 159 | 6 人 `900×1200` 立绘、6 人 `320×320` 头像、`office.jpg`/`xiangjiang.png`/`glass-door.jpg`/`handoff.jpg`、8 张坐姿精灵、23 条百炼 WAV 语音 | **只读引用**（预览器相对路径加载），严禁修改 `public/e24/` |
| `work/lesson-demo/` | **E01/E10 教学走查实景参考** | 69 | E01/E10 沉浸式课堂证据截图与 `office.mp4` 动态参考 | **只读参考**（排版、教室可读性与桌面布局对照） |
| `work/antigravity/ag10-swarm/art/generated/` | **正常比例现代都市国漫（16:9 课次原画）** | 8 已验收 + 6 申请补齐 | 已完整继承 AG09 过审的 8 张 16:9 高质量原画；已向 `@coordinator` 提交 6 张核心课次 NanoBanana3 原画补齐清单 | **AG10 核心原创原画资产库** |
| `work/antigravity/ag10-swarm/animation/` | **24 课交互式 HTML/SVG/Canvas 动态视觉与知识讲解动画** | 24 课独立页 + 模块化渲染引擎 + 画廊 | 覆盖 E01–E24 全部 24 课：每课专属封面、业务事故示意、知识讲解动态演示、交付成功与伏笔画面（真实层次/数据/关节动效） | **AG10 核心可预览动画资产包** |

---

## 2. 办公室日常定稿（2.5 头身 Q 版 · 严禁替换）

所有日常办公、课间待机、接取工单画面必须严格保持 **AG07 / living-office 已定稿的 2.5 头身极简白色微缩办公室 Q 版手办体系**（基准坐标 `1344×756`）：

1. **场景分层底图与家具（`work/antigravity/ag07-living-office/src/assets/scene/`）**
   - `bg-clean.jpg`（无人净版办公室）、`desk-midground.png`（办公桌遮挡中景）、`scene-layers.json`（深度分层配置）
   - 5 把独立椅层：`chair-chen.png`、`chair-tang.png`、`chair-lu.png`（E24 休假空椅锚点）、`chair-su.png`、`chair-xu.png`
2. **桌面特征道具（`work/antigravity/ag07-living-office/src/assets/props/`）**
   - `prop-chen_snacks.png`（陈一航零食）、`prop-tang_mug.png`（唐悦奶油杯）、`prop-lu_thermos.png`（陆工深蓝保温杯）、`prop-su_headphones.png`（苏瑾无线耳机）、`prop-xu_folder.png`（许岚宝蓝文件夹）
3. **五人 Q 版行动与坐姿精灵（`work/antigravity/ag07-living-office/src/assets/characters/manifest.json`）**
   - `chen`（18 帧）、`tang`（24 帧，含 8 帧侧走循环）、`lu`（10 帧，E24 隐藏）、`su`（16 帧）、`xu`（16 帧）
   - 坐姿对照基线：`public/e24/assets/seat-{chen,tang,su,xu}{,-slack}.png`（8 张）

---

## 3. 正式剧情、开场与关键事件定稿（正常比例现代都市国漫 · 严禁换脸改装）

1. **六人正常比例定妆立绘与 4K 母版**
   - 标准立绘（`900×1200`）：`public/e24/assets/portrait-{chen,tang,xu,lu,su,zhou}.jpg`
   - 4K 高清母版（`3504×4672`）：`work/antigravity/living-office/src/assets/raw/hires/portrait-{chen,tang,xu,lu,su,zhou}.png`
   - 业务头像（`320×320`）：`public/e24/assets/avatar-{chen,tang,xu,lu,su,zhou}.jpg`
2. **通用剧情与开场背景底图**
   - `public/e24/assets/xiangjiang.png`（长沙湘江晨景）
   - `public/e24/assets/glass-door.jpg`（科技园玻璃门·E01 推门）
   - `public/e24/assets/handoff.jpg`（研发一组正式交接全景）
   - `public/media/e01-act1.mp4`（E01 第一幕开场动画视频）
   - `work/ag06-opening/assets/`（E24 无人晨景办公室、桌面、伸手/按鼠标/眼部特写及 `run/` 64 帧 + `meet/` 60 帧逐帧动画）
3. **已继承至 AG10 的 8 张过审 16:9 课次原创关键帧（`work/antigravity/ag10-swarm/art/generated/`）**

| 资产编号 | 文件名 | 所属课次 | 视觉内容与验收状态 |
|---|---|---|---|
| `ART-KF-E02` | `e02_excel_chaos_desk.png` | `E02` | 三份“最终版”Excel 台账冲突桌面俯拍 · **已继承验收 PASS** |
| `ART-KF-E04` | `e04_er_whiteboard.png` | `E04` | 玻璃白板手绘 E-R 图与多对多水果订单草图 · **已继承验收 PASS** |
| `ART-KF-E09` | `e09_warehouse_negative_stock.png` | `E09` | 生鲜冷链仓冰糖橙货箱与负库存 `-5` 警示终端对照 · **已继承验收 PASS** |
| `ART-KF-E12` | `e12_one_yuan_flash_alert.png` | `E12` | 陈一航与唐悦斜阳工位抢修“全场一元”标红告警 · **已继承验收 PASS** |
| `ART-KF-E14` | `e14_seven_table_blueprint.png` | `E14` | 湘农鲜达七表规范化蓝图与双人联署桌面特写 · **已继承验收 PASS** |
| `ART-KF-E17` | `e17_missing_third_coop.png` | `E17` | 湘南晨雾果园两封一敞三组果箱（消失的第三家合作社）· **已继承验收 PASS** |
| `ART-KF-E23` | `e23_live_stream_last_box.png` | `E23` | 直播夜最后一箱冰糖橙与双路并发订单对撞光轨 · **已继承验收 PASS** |
| `ART-KF-E24` | `e24_glass_door_pull_epilogue.png` | `E24` | 黄昏科技园内望玻璃门（“拉”门出门，与 E01 首尾呼应）· **已继承验收 PASS** |

---

## 4. AG10 新增 6 张高优先级 NanoBanana3 原画补齐规划

为填补四个学期阶段（建基认知 → 数据库实现与规范化 → 性能调优与编程 → 高并发与结课验收）的视觉断点，已向 `@coordinator` 提交以下 6 张核心课次原画生成请求（目标目录：`work/antigravity/ag10-swarm/art/generated/`，严禁乱码文字与水印，100% 对齐定稿人物锚点）：

| 资产编号 | 目标文件名 | 所属课次 | 核心教学剧情节点 | 当前状态 |
|---|---|---|---|---|
| `ART-KF-E01` | `e01_morning_arrival_slips.png` | `E01` | 报到日晨光中许岚递交桥头合作社纸质发货单，陈一航与唐悦首次接单 | **已生成并实图验收 PASS** |
| `ART-KF-E08` | `e08_wrong_db_master_warning.png` | `E08` | 陆沉持深蓝保温杯俯身指屏提醒 `master` 系统库红线与个人实验库区分 | **已生成并实图验收 PASS** |
| `ART-KF-E11` | `e11_eight_phone_numbers_board.png` | `E11` | 玻璃白板与打印宽表上红笔圈出多处矛盾合作社电话 + 老周橙挂绳与手机 | **已生成并实图验收 PASS** |
| `ART-KF-E18` | `e18_spinning_loader_night_tuning.png` | `E18` | 直播前夜暮蓝窗景下唐悦与苏瑾并肩排查卡顿转圈与 B 树索引路径 | **已生成并实图验收 PASS** |
| `ART-KF-E20` | `e20_missing_one_cent_ledger.png` | `E20` | 暖灯下三等分硬币尾差微距与陆沉深蓝保温杯、代码精度刻度条 | **已生成并实图验收 PASS** |
| `ART-KF-E22` | `e22_double_deduction_trigger_test.png` | `E22` | 苏瑾摘耳机挑眉验收：单笔下单触发两条重叠库存扣减脉冲 | **已生成并实图验收 PASS** |

---

## 5. 与 AG06 / AG07 / AG08 的工程边界声明

- **不重复造轮子**：AG10 不重写 AG07 活办公室 Q 版动作库，不重写 AG08 过肩推镜算法，不修改 AG06 第 24 课开场与 `public/e24/` 正式课包。
- **诚实标注状态**：所有静态原画与动画资产均在 `art/ASSET_REGISTRY.json` 中诚实标注来源与状态（`已继承验收` / `已生成并验收` / `已提交主控待生成` / `已落地可预览`），严禁将未落盘图片冒充已生成。
