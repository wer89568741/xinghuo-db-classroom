# 第 24 课开场组件交接

## 2026-12-15 18:43 +08:00 · AG06 两页开场接入 · 组件已完成，待主课件联测 · Codex → 课件整合人

- 目标与范围｜E24、T10，K144–156、K163–170。接入 [原动画定稿](../../../../ag06-opening/HANDOFF.md)。只写本目录与 [运行组件](../../../../../public/e24/opening/host.js)，其他场景、宿主和打包由主会话协调。
- 工作现场｜main 68dc696，领先 origin/main 2。既有 PRD 编辑与未跟踪的 public/e24、work/ag06-opening、AG06–09 仍在。复查时另有并行 AG10，未接触。未提交、推送或访问数据库。
- 已完成｜[构建器](build.mjs) 保留原画、分镜、题字、裁片与文件夹动画，合并 [课堂时钟](runtime.js)，生成独立封装的 host.js 和 134 个本地素材。无 iframe、无外部加载、无独立控件。主角切换会同步值班顺序及无障碍文字。
- 关键决定｜宿主以常驻 div 挂载，调用 `Opening24.sync(element,{phase,hero,paused,quiet})`，可重复调用。跳过、重播分别传 `Opening24.command('skip')` 和 `Opening24.command('replay')`。F8 进入及解除均同步，F7 保留播放到本页终画。离场停止时钟，按需跳回。资源失败时宿主可依据 `data-opening="error"` 显示静态文案。
- 验证｜从仓库根目录运行 `node work/antigravity/ag06/integration/opening/build.mjs`、`node --check public/e24/opening/host.js`、`node work/antigravity/ag06/integration/opening/verify.mjs` 通过。[测试结果](checks.json) 包含 Edge 离线 1920×1080、1024×768 与 Chrome 1366×768 本地拦截模拟 HTTP/CSP。三档检查定格像素、安静继续、角色切换、跳过重播和离场，Chrome 另实播至两页终画。[封面](cover-1366.jpg) · [学习目标](goals-1024.jpg)。
- 下一步｜主会话核实 server.mjs、打包白名单、F7/F8 与课件视图切换。此处只验证组件，未独立验证整课、真实教师机及后排投影。
