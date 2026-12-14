# AG04 · 素材来源与授权范围

本目录所有素材均为本项目原创或只读引用同仓库既有资产，构建后全部打包至 `dist/assets/`，运行时完全离线，不接入外部图床或付费 API。

## 1. 唐悦 B 桌转场原画（本轮内置生图原创，`1344×756`）

| 文件 | 用途 | 与 B 桌空间/定妆对应 |
| --- | --- | --- |
| [src/art/desk.jpg](src/art/desk.jpg) | 第一人称 B 桌近景底板 | 对应 `bg-empty.jpg` 前排右 B 桌：左侧橙色笔筒、居中深灰直视显示器（实测内沿 `x=269, y=158, w=621, h=370`）、右侧粉绿黄三层迷你抽屉及两只小摆件、木垫奶油咖啡杯、窗外江景与绿植，无便签 |
| [src/art/reach.jpg](src/art/reach.jpg) | 首次/剧情手部点击前帧 | 对应唐悦米杏色罗纹袖口、纤细右手悬停于深灰无线鼠标左键上方，右上虚化奶油咖啡杯与木垫、晨光与微尘 |
| [src/art/press.jpg](src/art/press.jpg) | 首次/剧情手部按下帧 | 在 `reach.jpg` 原位编辑：仅食指下压贴实左键并补接触阴影，与 `reach.jpg` 全图平均像素差仅 `3.73/255`，切帧零位移 |
| [src/art/eye.jpg](src/art/eye.jpg) | 剧情分镜眼神特写 | 对标 `portrait-tang.jpg`（《时光代理人》风格）：暖琥珀棕瞳、外眼角珊瑚橘眼线点缀、黑色刘海与角膜浅青色界面反光 |

## 2. 六人定妆立绘与头像（只读引用同仓库 AG03 资产）

- 清单：[portraits.json](../living-office/src/assets/portraits/portraits.json)
- 立绘：`portrait-{chen,tang,su,lu,xu,zhou}.jpg`（`900×1200`）
- 头像：`avatar-{chen,tang,su,lu,xu,zhou}.jpg`（`320×320`）
- 用途：`CharacterAvatar.vue` 使用方形头像，`PrologueStage.vue` 与 `DialoguePreview.vue` 使用竖版定妆立绘，办公室保持 Q 版分层精灵，不混用比例。

## 3. 其他同仓库只读复用资产

- 活办公室组件与 4K 底图/坐姿/精灵：`work/antigravity/living-office/src/components/OfficeWorld.vue` 及对应 `assets/`（仅用于预览壳 `#office` 插槽）。
- 序章背景氛围底图与 E01 剧本数据：`work/antigravity/phase3/src/assets/{encounter,glass-door,handoff}.jpg`（经虚化降噪处理作为氛围景深背景）与 `work/antigravity/phase3/src/data/e01.ts`。

## 4. 授权范围

以上原创与仓库内资产仅供《星火数科：实习生的一学期（数据库篇）》教学软件开发、离线预览与课堂试讲使用，不含真实学生数据、第三方版权图或联网资源。
