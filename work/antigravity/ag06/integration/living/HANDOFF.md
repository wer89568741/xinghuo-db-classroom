# 第 24 课动态办公室组件交接

## 2026-12-15 18:44 +08:00 · AG06 / AG07 · 组件独立验证完成 · Codex → 第 24 课整合人

- 目标与范围｜把 AG07 正式体验（本机 `../../../ag07-living-office/HANDOFF.md`） 的画面和行为接到 E24 / T10。仅写本目录和 [public/e24/living](../../../../../public/e24/living/)，不改 AG07 源文件、主课件控制器、服务器、打包工具或数据库。
- 工作现场｜主分支 main 68dc696，领先 2。PRD 已有单行改动，public/e24、work/ag06-opening、AG06–09 未跟踪，工作中另见 AG10 新增目录。整合会话及其他组件并行开发。未暂存、提交或推送。
- 已完成｜[host.ts](host.ts) 调用 AG07 现有行为与动作引擎。[build.mjs](build.mjs) 从原 Vue 组件提取纯 Canvas 分层渲染，构建 IIFE [host.js](../../../../../public/e24/living/host.js) 和 108 个图像资源，图像 24,008,053 字节。host.js SHA256 为 A132905DDB52A4C92B260B44F48A46DE63D96BFFBC5D5F1E16651C7D81093D47。保留空椅和保温杯，陆工的角色帧不入包。无导演 UI、按键监听或外部依赖。
- 关键决定｜宿主给固定 16∶9 场景层调用 Living24.sync，按 dataset.living 的 ready / error 状态显隐静态退路。角色热区跟随动态画面，主显示器、便签、姓名、对话和键盘仍由宿主管理。安静时保留办公动作，暂停、后台、电话和离开办公室时不调度动画帧。重复同步复用原画布。
- 验证｜仓库根目录运行 `node work/antigravity/ag06/integration/living/build.mjs`、`node work/antigravity/ag06/integration/living/check.mjs`。沙箱临时目录不可用，获准后使用本机 Edge 无界面 file:// [组件页](check.html) 实测双主角显示器可点，三位同事热区、安静、完整暂停与恢复、切换、来电、重复挂载通过。[截图](office.jpg) 验证空椅及四人。仅测试页固定随机数和帧时钟，唐悦热区横坐标从 854.98 变 750.77，交谈保持 756.11，安静回座恢复 854.98。git diff --check 通过。
- 下一步｜整合人统一验证宿主界面、静态资源服务、资料检查、九幕与解压课包。此处未运行实库、未测试目标教室投影，也未自行生成教师包。
