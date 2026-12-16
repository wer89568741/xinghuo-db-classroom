# E12 动画与界面分镜脚本 · 《全场一元，老板知道吗》

> 本分镜完全复用仓库已定稿的视觉与角色资产（路径基于 `courses/E12/` 相对路径），不依赖重型 3D 渲染，适配离线轻量预览器与教室投屏。

---

## 一、两页动态开场分镜

### 第 1 页：情境封面引入（约 20 秒，支持教师随时暂停）
- **背景底图**：[office.jpg](../../../../../public/e24/assets/office.jpg)（研发一组工位常驻视角）
- **出场立绘**：[portrait-chen.jpg](../../../../../public/e24/assets/portrait-chen.jpg)（惊慌前倾）、[portrait-tang.jpg](../../../../../public/e24/assets/portrait-tang.jpg)（冷静扶椅截屏）、[portrait-xu.jpg](../../../../../public/e24/assets/portrait-xu.jpg)（右上角邮件弹出）
- **镜头节拍**：
  1. **Beat 1（0–6s）**：前景弹出测试商城三款商品价格卡：`P1 黔阳冰糖橙 ¥2`、`P2 湘西猕猴桃 ¥3`、`P3 炎陵黄桃 ¥4`。
  2. **Beat 2（6–13s）**：顶部滑入半透明 SQL 条 `UPDATE Product SET Price = 1;`，回车音效提示后，三张卡片同步翻牌闪烁为红色 `¥1 / ¥1 / ¥1`，角标高亮 `3 rows affected`。
  3. **Beat 3（13–20s）**：唐悦立绘切入右侧按下截屏白闪特效，定格悬念字幕：“执行成功却影响了三行，能向商家报喜吗？”

### 第 2 页：可检验学习目标页（键盘 `→` 切入）
- **视觉版式**：深蓝主色教学目标卡 + 4 枚 K 号徽章（`K173` / `K078` / `K079` / `K080`）。
- **展示要素**：核心业务问题、三条可观察目标、交付物清单与“进入实验工作台”按钮。

---

## 二、课中关键镜头分镜

| 镜头号 | 对应幕次 | 画面构图 | 角色与资产复用 | 交互/控场点 |
| --- | --- | --- | --- | --- |
| `SHOT-E12-01` | ACT1 | 左右分屏：左为测试商城一元截图，右为星火邮箱许岚来信 | [portrait-xu.jpg](../../../../../public/e24/assets/portrait-xu.jpg)、[avatar-tang.jpg](../../../../../public/e24/assets/avatar-tang.jpg) | 教师按 `F8` 暂停让全班预测无 `WHERE` 后果 |
| `SHOT-E12-02` | ACT1 提前识破分支 | 绿色“拦截成功”印章盖在草稿 SQL 上，旁注转入事务演练 | [portrait-lu.jpg](../../../../../public/e24/assets/portrait-lu.jpg)、[avatar-chen.jpg](../../../../../public/e24/assets/avatar-chen.jpg) | 承接提前发现漏写 `WHERE` 的班级，不强迫犯错 |
| `SHOT-E12-03` | ACT2 | 查询窗口上下对比：事务内 `(1,1,1)` → `ROLLBACK` → `(2,3,4)` → 先查 1 行 → `(1,3,4)` | [avatar-lu.jpg](../../../../../public/e24/assets/avatar-lu.jpg)（代码聚焦仅显小头像） | 教师按 `F7` 开启安静模式保障 13 分钟独立实操 |
| `SHOT-E12-04` | ACT3 | 苏瑾气泡切入，展示 `3→4→3` 行数卡片与主键/CHECK 红色拦截条 | [portrait-su.jpg](../../../../../public/e24/assets/portrait-su.jpg) | 演示重复主键、负价格与无 `WHERE` `DELETE` 反例 |
| `SHOT-E12-05` | ACT4 | 值班手册翻页特写：粘贴“全场一元”截图配红笔手写《改价前先查》；镜头右移一角露出唐悦桌边 E13 拆表草图 | [seat-chen.png](../../../../../public/e24/assets/seat-chen.png)、[seat-tang.png](../../../../../public/e24/assets/seat-tang.png) | 情感线与成长线合流，自然衔接 E13 |
