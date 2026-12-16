# AG13 百炼语音配置与人物美术资产排查报告

> 排查时间：2026-12-15  
> 执行角色：AG13 蜂群 · P1 动态办公室联动、克制音效与语音检查工程师 (`audio-office`)  
> 安全声明：本排查全程只读，**严格遵守零密钥泄露原则**，仅核验配置项布尔存在状态，未读取、打印或记录任何本机 API Key 原文。

---

## 一、阿里云百炼语音配置排查结论

### 1. 配置来源与当前状态

对照 [public/e24/agents.mjs](../../../../public/e24/agents.mjs) 的配置加载逻辑：

| 检查项 | 路径 / 变量名 | 存在状态 | 说明 |
| --- | --- | --- | --- |
| 本机持久化配置文件 | `%LOCALAPPDATA%\XinghuoE24\keys.json` | **不存在 (`false`)** | `deepseek: false` / `bailian: false` / `workspace: false` |
| 百炼语音环境变量 | `DASHSCOPE_API_KEY` | **未设置 (`false`)** | 无法触发实时在线合成 (`live`) |
| 百炼业务空间 ID | `DASHSCOPE_WORKSPACE_ID` / `BAILIAN_WORKSPACE_ID` | **未设置 (`false`)** | 默认走北京地域 `dashscope.aliyuncs.com` |
| 大模型问答环境变量 | `DEEPSEEK_API_KEY` | **已设置 (`true`)** | 角色自由问答可用（仅检查非空布尔值） |

### 2. 语音模型与角色音色映射核验

对照 [public/e24/voices.js](../../../../public/e24/voices.js) 与 [public/e24/agents.mjs](../../../../public/e24/agents.mjs)：

- 合成模型：`qwen-audio-3.1-tts-flash`（阿里云百炼北京地域 `SpeechSynthesizer` SSE 流式接口，输出 `24000Hz / 16bit / 单声道 WAV`）。
- 7 位角色均已分配主/备音色及独立语速：
  - 许岚 (`xu`)：`xuyuyuan_v3.1`（备 `xieshurou_v3.1`），语速 `0.97`
  - 陆沉 (`lu`)：`longcheng_v3.1`（备 `longnan_v3.1`），语速 `0.95`
  - 苏瑾 (`su`)：`yezhiqing_v3.1`（备 `baiqinglan_v3.1`），语速 `1.04`
  - 唐悦 (`tang`)：`xuxiaoqiao_v3.1`（备 `xiaxiaochen_v3.1`），语速 `1.03`
  - 陈一航 (`chen`)：`anmingyuan_v3.1`（备 `longshao_v3.1`），语速 `1.02`
  - 周明 (`zhou`)：`longze_v3.1`（备 `longshuo_v3.1`），语速 `1.05`
  - 客服小林 (`kefu`)：`yuxiaoyun_v3.1`（备 `yeqinghe_v3.1`），语速 `1.02`

### 3. 课堂运行影响与建议

1. **离线课堂与默认模式完全可用**：默认语音模式为 `S.voice = 'cached'`（已有音频），23 句固定台词全部直接读取本地 `public/e24/voice/*.wav`，**完全不依赖在线百炼密钥**。
2. **临场配音（`live`）需课前配置**：若教师希望在课堂上为 DeepSeek 实时问答动态合成语音，需在课前未投屏时通过「授课设置 → 配置本机 API Key」填写阿里云百炼 Key（写入 `%LOCALAPPDATA%\XinghuoE24\keys.json`）或设置系统环境变量 `DASHSCOPE_API_KEY`。
3. **补录工具定位**：仓库内保留了预生成脚本 [work/antigravity/ag06/pregen-voice.mjs](../../ag06/pregen-voice.mjs)。若 AG13 后续新增固定台词并配好百炼 Key，可按需增量补录；无 Key 时由字幕 + `SFX24` 克制提示音兜底，不阻塞上课。

---

## 二、23 句预生成 WAV 音频清单与完整性核验

核对 `Voice24.fixed`（23 句）、[public/e24/voice-index.js](../../../../public/e24/voice-index.js)（23 条）与 `public/e24/voice/*.wav`（23 个文件）：

- **数量一致性**：23 / 23 **100% 一一对应**，无缺失、无孤立文件。
- **格式一致性**：全部 23 个文件均通过 `RIFF/WAVE` 文件头检查，统一为 `24000Hz / 1ch / 16bit` PCM，无 0 字节或损坏文件。
- **总时长与体积**：总计约 **111.7 秒**，总大小约 **5.1 MB**，离线加载毫秒级就绪。

| # | Cue | 角色 | 音色 | 文件大小 | 估算时长 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `chenCall` | 陈一航 | `anmingyuan_v3.1` | 135,574 B | ~2.82s | 完整一致 |
| 2 | `chenDiff` | 陈一航 | `anmingyuan_v3.1` | 233,456 B | ~4.86s | 完整一致 |
| 3 | `chenIncident` | 陈一航 | `anmingyuan_v3.1` | 210,868 B | ~4.39s | 完整一致 |
| 4 | `chenStart` | 陈一航 | `anmingyuan_v3.1` | 289,926 B | ~6.04s | 完整一致 |
| 5 | `kefuStart` | 客服小林 | `yuxiaoyun_v3.1` | 225,926 B | ~4.71s | 完整一致 |
| 6 | `luCall` | 陆沉 | `longcheng_v3.1` | 56,634 B | ~1.18s | 完整一致 |
| 7 | `luCup` | 陆沉 | `longcheng_v3.1` | 64,718 B | ~1.35s | 完整一致 |
| 8 | `suAccess` | 苏瑾 | `yezhiqing_v3.1` | 180,968 B | ~3.77s | 完整一致 |
| 9 | `suEnd` | 苏瑾 | `yezhiqing_v3.1` | 302,814 B | ~6.31s | 完整一致 |
| 10 | `suIncident` | 苏瑾 | `yezhiqing_v3.1` | 221,582 B | ~4.62s | 完整一致 |
| 11 | `suPass` | 苏瑾 | `yezhiqing_v3.1` | 114,506 B | ~2.38s | 完整一致 |
| 12 | `suPending` | 苏瑾 | `yezhiqing_v3.1` | 177,274 B | ~3.69s | 完整一致 |
| 13 | `suProof` | 苏瑾 | `yezhiqing_v3.1` | 251,120 B | ~5.23s | 完整一致 |
| 14 | `suStart` | 苏瑾 | `yezhiqing_v3.1` | 295,428 B | ~6.15s | 完整一致 |
| 15 | `tangCall` | 唐悦 | `xuxiaoqiao_v3.1` | 134,258 B | ~2.80s | 完整一致 |
| 16 | `tangDiff` | 唐悦 | `xuxiaoqiao_v3.1` | 261,014 B | ~5.44s | 完整一致 |
| 17 | `tangIncident` | 唐悦 | `xuxiaoqiao_v3.1` | 294,568 B | ~6.14s | 完整一致 |
| 18 | `tangStart` | 唐悦 | `xuxiaoqiao_v3.1` | 346,762 B | ~7.22s | 完整一致 |
| 19 | `xuAccess` | 许岚 | `xuyuyuan_v3.1` | 320,704 B | ~6.68s | 完整一致 |
| 20 | `xuIncident` | 许岚 | `xuyuyuan_v3.1` | 364,250 B | ~7.59s | 完整一致 |
| 21 | `xuProof` | 许岚 | `xuyuyuan_v3.1` | 281,116 B | ~5.86s | 完整一致 |
| 22 | `xuStart` | 许岚 | `xuyuyuan_v3.1` | 395,920 B | ~8.25s | 完整一致 |
| 23 | `zhouStart` | 周明 | `longze_v3.1` | 245,072 B | ~5.10s | 完整一致 |

### 语音播放机制现状与 AG13 改进钩子

- 原 [public/e24/story.js](../../../../public/e24/story.js) 中 `voice()` 采用直接抢占 `stopSound()`，无连续台词排队机制，也未在播报期间自动闪避环境底噪。
- 第一波新建的 [public/e24/sfx-ag13.js](../../../../public/e24/sfx-ag13.js)（`window.SFX24`）已提供 `enqueueVoice()` / `playVoiceUrl()` / `cancelVoiceQueue()` / `setDucking()` 协调钩子，第二波接入后可确保连续剧情台词（如陆工来电三句对话）自然衔接不重叠，且播报时环境声自动闪避约 68%。

---

## 三、人物与场景美术资产排查

### 1. `public/e24/assets/`（26 个文件）

| 类别 | 文件清单 | 数量 | 核验结论 |
| --- | --- | --- | --- |
| 角色头像 | `avatar-{chen,lu,su,tang,xu,zhou}.jpg` | 6 | 完整（23–35 KB） |
| 角色立绘 | `portrait-{chen,lu,su,tang,xu,zhou}.jpg` | 6 | 完整（154–180 KB） |
| 静态兜底坐姿 | `seat-{chen,su,tang,xu}.png` + `*-slack.png` | 8 | 完整，与 `art.js` 坐标一致 |
| 场景与标志 | `office.jpg`, `epilogue.png`, `glass-door.jpg`, `handoff.jpg`, `xiangjiang.png`, `spark.svg` | 6 | 完整 |

> 说明：客服小林 (`kefu`) 无独立照片头像/立绘，由 `ui.js` 以圆形文字徽章「客」呈现，属既有设计口径；陆沉 (`lu`) 在第 24 课休假，故无静态坐姿图层，仅保留空工位与便签。

### 2. `public/e24/living/` 与 `work/antigravity/ag07-living-office/`

- **`public/e24/living/assets/`**：共 **108 个构建后带哈希资产**，被 [public/e24/living/host.js](../../../../public/e24/living/host.js) 直接加载，包含：
  - 干净背景 `bg-clean`、桌面中景 `desk-midground`、5 把独立座椅图层（`chair-{chen,tang,lu,su,xu}`）
  - 5 件桌面交互道具：`prop-lu_thermos`（陆工保温杯）、`prop-xu_folder`（许岚蓝色文件夹）、`prop-tang_mug`（唐悦马克杯）、`prop-chen_snacks`（陈一航零食）、`prop-su_headphones`（苏瑾耳机）
  - 4 位在岗角色的完整坐姿/站姿/小动作/8 帧行走序列帧（陈一航、唐悦、许岚、苏瑾）
- **`work/antigravity/ag07-living-office/`**：保留完整上游源码（`src/` 210 文件、`dist/` 129 文件、`evidence/` 18 文件、`docs/` 3 文件），其中 `src/assets/characters/` 含 5 人完整帧库：
  - `chen`: 26 文件 / `tang`: 26 文件 / `xu`: 26 文件 / `su`: 18 文件 / `lu`: 18 文件（陆沉在 E24 休假配置中跳过加载）
- **`public/e24/opening/assets/`**：134 个文件，开场动画素材完整。
- **`public/e24/shoulder/`**：9 个文件（含 `chen-*` 与 `tang-*` 双主角过肩推镜前后景及 `host.js`），双主角切换素材就绪。

### 3. 动态办公室联动缺口与 AG13 第一波补齐

- **现状缺口**：原 [public/e24/living/host.js](../../../../public/e24/living/host.js) 仅对外冻结导出 `Living24.sync(el, state)`，只响应 `phase / hero / quiet / paused / talk / phone`，缺乏随课堂剧情推进的「正常工作 → 事故处置 → 恢复验证 → 傍晚下班」四阶段光影变化、事故期人物状态微提示与傍晚桌面「蓝色文件夹」（第 1 课呼应）元素。
- **第一波补齐方案**：新建无侵入模块 [public/e24/office-mood.js](../../../../public/e24/office-mood.js)（`window.OfficeMood24`），在零修改 `living/host.js` 与 `office.js` 的前提下：
  - 同步调控 `#living` 画布与 `.office-world` 的四阶段柔和光影滤镜（事故期微冷聚焦且**严禁红闪**，傍晚自然暖金夕阳光）；
  - 提供不拦截点击的 `.ag13-mood-layer`，在事故/恢复/傍晚呈现克制的屏幕微光呼应、同事状态微胶囊与傍晚桌面「蓝色文件夹」矢量道具；
  - 内置 `MutationObserver` 自动监听 `#stage` 从 `desk` 退回 `office` 的切换，自动同步当前剧情阶段并与 `SFX24.setAmbient()` 联动。

---

## 四、第二波接线建议（供整合阶段参考）

1. 在 `public/e24/index.html` 中于 `cinema.js` / `app.js` 之前引入 `sfx-ag13.js` 与 `office-mood.js`。
2. 在 `app.js` 的 `quiet()`、`pause()`、音量滑块 `input#volume` 变更处调用 `window.SFX24?.syncState({ volume: S.volume, quiet: R.quiet, paused: R.paused, voiceMode: S.voice })`。
3. 在 `story.js` / `story-ag13.js` 关键事件处接入克制音效：
   - 收到 IM/邮件新消息 → `SFX24.playMsgPing()`
   - 第 6 幕误改价事故触发 → `SFX24.playIncidentPing()` + `OfficeMood24.applyMood('incident')`
   - 第 9 幕陆工来电响铃 / 接听挂断 → `SFX24.playPhoneRing()` / `SFX24.stopPhoneRing()`
   - 终幕推开玻璃门离场 → `SFX24.playGlassDoor()`
   - 连续角色台词播放 → 通过 `SFX24.playVoiceUrl()` / `SFX24.enqueueVoice()` 防重叠。
