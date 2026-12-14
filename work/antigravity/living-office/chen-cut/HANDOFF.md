# AG03 · 陈一航进入电脑的组合转场

## 2026-12-13 18:40 +08:00 · AG03 组合转场确认 · 已完成 · Codex → 用户与整合人

- 目标与范围｜用户看过[对比片](陈一航-转场对比.mp4)后确认沿用当前效果。仅记录结论与后续建议，主工程及课包保持原样。
- 工作现场｜`main`、`c190810`。下方试镜记录所述本地修正和成片尚未全部提交，接手时保留当前工作区。AG02 也有本地未提交文件。
- 已完成与关键决定｜保留首次进入 1.3 秒、日常快切 0.6 秒、剧情分镜 0.9 秒。小样仍为手动选择。用户确认的是陈一航的效果，唐悦路线、自动触发和正式合入均未实施。
- 验证｜已核对 Git、[角色清单](../src/assets/portraits/portraits.json)及 12 张 JPG 尺寸，目录与当前提交一致。本轮未改运行代码，未重跑浏览器测试。
- 下一步建议｜先在独立预览中串联[首课](../../phase3/HANDOFF.md)与活办公室。陈一航 A 桌先行，切入 E01 私信和纸单，不要沿用小样中的工单 04 查询窗口。随后补唐悦 B 桌并对比两条路线。尚未分派。

## 2026-12-13 18:35 +08:00 · 陈一航试镜 · 已完成，待用户看片 · Codex → 用户、Antigravity 与课堂整合人

- 目标与范围｜用户同意组合使用，要求先给陈一航做一版可看的独立小样，暂时不要接入主工程。对应[任务卡](../../AG03.md)第 6、7 项及[前次复核](../HANDOFF.md)。本轮只做镜头和预览，保留原办公室、两个旧转场及课包。
- 工作现场｜`main`，开工时 `205d4c4`，复核时 `c190810`。并行会话的 `5f3b861` 收入六人定妆图，也带入了本目录的早期版本。请使用当前工作区，单取该提交会缺少后续修正、验收和成片。本轮 Codex 未暂存、提交或推送。复用已有根目录 node_modules，未安装依赖。
- 已完成｜先看[10 秒有声对比片](陈一航-转场对比.mp4)，或看[成片抽帧](evidence/film.jpg)。本机双击 `dist/index.html`，异机可解压 `陈一航-离线小样.zip` 后双击包内首页，保留同级 assets 文件夹。两份离线构建均为本地产物。入口 [index.html](index.html) 与 [main.ts](src/main.ts)，界面 [Cut.vue](src/Cut.vue) 和 [stage.css](src/stage.css)，时间与构图 [sequence.ts](src/sequence.ts)，四张原画与生成记录见 [ART.md](ART.md)，程序音效 [foley.ts](src/foley.ts)。[构建配置](vite.config.ts) 复用上级离线插件。
- 关键决定｜办公室使用陈一航[正式头像](../src/assets/portraits/avatar-chen.jpg)。剧情眼神是入库前画的试镜特写，暂未定稿。角色和椅子保留在原位，近景里的显示器与全屏共用同一可操作桌面，沿用上级 SQLite 教学模拟。首次和剧情版用两张手部原画表现点击。日常版保留按键声和显示器镜头。未设置自动切换规则，三个选项仅供对比。
- 验证｜Windows，Node 24，Vue 类型检查和 Vite 独立构建通过。因 SQL.js WASM 内联，构建提示单包超过 500 kB。Chrome、Edge 分别在 1366×768 和 1920×1080 离线运行 [check.mjs](tests/check.mjs)，正常和减少动态共 8 组通过。双击、跳过、Esc、焦点、草稿、F5 模拟 547 和 P1 库存 5 已检查。Edge 1080p 首轮在跳过后返回超时一次，已加独立结束计时器，重跑通过。[frames.mjs](tests/frames.mjs) 复测静音切换、0.4 倍慢放、快捷键、显示器内沿、聊天位置和满屏边界。FFmpeg 解码核对 300 帧、10 秒、1920×1080、30 fps、H.264 与 48 kHz AAC 单声道，峰值 −6.1 dB。离线压缩包核对 58 个条目。未实测实体投影、教室扩声、SQL Server、竖屏及主工程。
- 资料检查｜仓库根目录运行 `python -X utf8 tools/context.py check` 通过 543 处文件链接，跳过 17 处外部路径。`git diff --check` 通过。
- 下一步｜等用户看片后反馈，先调 [sequence.ts](src/sequence.ts) 的切点或构图。未收到后续授权前保持独立。不要从旧版屏幕展开或绕肩模式中指定默认值。

### 复看

| 影片起始 | 档位 | 画面 |
| --- | --- | --- |
| 0.0 秒 | 首次进入 · 1.3 秒 | [办公室](evidence/office.jpg) → [鼠标按下](evidence/click.jpg) → [工位近景](evidence/pov.jpg) → [可操作的电脑](evidence/desktop.jpg) |
| 3.8 秒 | 日常快切 · 0.6 秒 | 从陈一航的座位直接切到其视角的显示器 |
| 6.9 秒 | 剧情分镜 · 0.9 秒 | [眼神和手部斜分格](evidence/comic.jpg) → 工位 → 电脑 |

用数字 1、2、3 换档。点人物、屏幕或按空格进入。右上角可慢放或关闭音效。播放时 Esc 跳过，在桌面时 Esc 返回，减少动态模式直接切换。对比片隐去操作按钮并冻结环境动作，便于看清切点。

### 复现

在本目录使用 PowerShell。运行 [render.mjs](tools/render.mjs) 和 [mix.mjs](tools/mix.mjs) 需要本机 Chrome、Playwright 和 FFmpeg，后者可由已有 Python imageio_ffmpeg 提供。分项说明见[测试交接](tests/HANDOFF.md)和[渲染交接](tools/HANDOFF.md)。本页记录整合后的实测结果。

```powershell
& ..\..\..\..\node_modules\.bin\vue-tsc.cmd -p tsconfig.json --noEmit
& ..\..\..\..\node_modules\.bin\vite.cmd build --config vite.config.ts
$env:CLASSROOM_BROWSER = 'msedge'
node tests/check.mjs
$env:CLASSROOM_BROWSER = 'chrome'
node tests/check.mjs
node tests/frames.mjs
node tools/render.mjs
node tools/mix.mjs
```

