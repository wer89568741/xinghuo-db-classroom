# E01 活办公室舞台交接

## 2026-12-13 18:44 +08:00 · E01 / T01 办公室组件 · 待复核 · Codex 办公室组件 → 独立版整合人

- 目标与范围｜按 [AG02](../../../AG02.md) 首课选择主角、[AG03](../../../AG03.md) 活办公室及[陈一航试镜确认](../../../living-office/chen-cut/HANDOFF.md)组合，限本目录。主工程、原小样及 Google 新会话目录都未改动。
- 工作现场｜`main`，`c190810`。共用当前工作区未提交的首课模块。整合人在上层负责 Vite、外层镜头和 E01 桌面，同一页面只保留一个 AG03 场景实例。
- 已完成｜[LiveOffice.vue](LiveOffice.vue) 复用 [OfficeWorld](../../../living-office/src/components/OfficeWorld.vue) 和[角色引擎](../../../living-office/src/scene/engine.ts)，固定 1344×756，按 `hero` 和 `sceneKey` 区分主角与切班。进入电脑期间以 `active=false` 隐去名牌并暂停，普通返回保留人物位置。人物、屏幕、主角头像名牌都发出 `enter`，支持 `focusHeroDesk()` 恢复焦点。
- 关键决定｜[MiniScreen.vue](MiniScreen.vue) 用 `provide/inject` 同步 `attachmentOpened`，让邻座头像和折纸、两张单据出现在未被人物挡住的屏幕半边。整合人仅在独立预览中把 OfficeWorld 对 `../desktop/Desktop.vue` 的导入指向本组件，将 `../desktop/store` 的依赖缩减为 `DESK_W`。两位实习生留在工位，其他同事沿用原生活动作。
- 验证｜本机用 Node、Vue 单文件编译器分别解析脚本、模板和样式，TypeScript 转译及相对导入目标检查通过。独立版完整构建、浏览器交互与切班由上层整合人统一验收，未在组件目录单独实测。教室投影未实测。
- 下一步｜核对 `desk-pin`、`hero-screen-hit`、`seat-chen` 和 `seat-tang` 在两条路线的点击与焦点，返回办公室后复核 `e01-mini` 的 `data-open` 与附件状态一致。
