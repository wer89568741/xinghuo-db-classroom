# AG03 高清素材生成清单（nano banana 3 网页版，2K / 4K）

参考图都在 [refs/](refs/) 里，按编号上传即可。生成结果请**下载原图**（不要截图），按"保存为"一栏的文件名放进 `src/assets/raw/hires/`。放好后告诉我，抠图、切帧和坐标重标都由我来做。

> [!IMPORTANT]
> **顺序不能乱**：先做 ①，确认满意后，再用 ① 的成品做 ② 和 ③。② 和 ③ 必须是"在 ① 上编辑"，而不是重新生成，否则人物图层会和底图对不上。④–⑧ 和 ① 互不依赖，可以同时做。

每张都可以多生成几次挑最好的。挑选标准写在每条的"验收"里。

---

## ① 无人办公室底图（最重要）

- **上传**：`refs/01-底图-原版.jpg`
- **规格**：16:9，**4K**（3840×2160），不行就用 2K
- **保存为**：`hires/bg-empty.png`

```text
Re-render this exact image at 4K resolution as a crisp, clean, high-detail 2D Japanese TV-anime background painting. Keep EXACTLY the same composition, camera angle, framing, room layout, furniture positions and proportions, colors and lighting as the reference — this is a faithful high-resolution remaster, not a redesign. Clean thin even line art, flat cel shading with soft shadows, bright high-key daylight.
Keep: the central 2x2 white desk island plus the perpendicular head desk on the right, all five office chairs EMPTY, the coffee corner on the left, the closed restroom door with a simple pictogram, the whiteboard with abstract colored scribbles, the windows with the city skyline and river, plants, the small desk props.
The two front-row monitors must face the viewer perfectly flat and frontal, with screens showing ONE plain uniform pale mint color (#C2EECA) and absolutely nothing else on them.
No people, no animals, no readable text, no logos, no UI, no watermark, no manga symbols.
```

**验收**：画面里没有人；五把椅子都是空的；前排两块屏幕是纯薄荷色，并且正对镜头；家具位置和原版基本一致（叠在原版上看，误差不超过几个百分点）；没有文字和标志。

---

## ② 全员工作（在 ① 上编辑）

- **上传**：图 1 = **① 的成品**（作为要编辑的底图），图 2 = `refs/02-全员工作-原版.jpg`（人物参考）
- **规格**：与图 1 相同的尺寸
- **保存为**：`hires/seated-work.png`

```text
Edit image 1. Add the five seated SD chibi characters exactly as they appear in image 2 — same five people, same seats, same poses (everyone working at their keyboard, looking at their own monitor), same hairstyles, clothes and art style — redrawn crisply at the full resolution of image 1.
Do NOT change anything else in image 1: same camera, framing, size, desks, chairs, monitors, props, walls, floor and lighting. The two front-row monitor screens must stay plain uniform pale mint with nothing on them, and should remain mostly visible.
Seats: front-left chair = Chen Yihang (back to camera, spiky black hair, slate-blue hoodie); front-right chair = Tang Yue (back to camera, long black half-up ponytail with coral-red scrunchie, oatmeal cardigan); back-left chair behind the desk = Lu (faces camera, square black glasses, grey temples, blue-grey plaid shirt); back-right chair behind the desk = Su Jin (faces camera, black ear-length bob, dark green jacket, cream headphones around her neck); right chair beside the head desk = Xu Lan (faces left toward her monitor, low bun, light grey blazer).
No manga symbols, no text, no extra objects.
```

**验收**：除了五个人，其他地方和 ① 看不出差别；人物和原版一致；前排屏幕仍是纯薄荷色。

---

## ③ 全员摸鱼（在 ① 上编辑）

- **上传**：图 1 = **① 的成品**，图 2 = `refs/03-全员摸鱼-原版.jpg`
- **规格**：与图 1 相同
- **保存为**：`hires/seated-slack.png`

```text
Edit image 1. Add the five seated SD chibi characters exactly as they appear in image 2 — same five people, same seats, same SLACKING-OFF poses, same hairstyles, clothes and art style — redrawn crisply at the full resolution of image 1:
Chen Yihang leans far back with both hands behind his head; Tang Yue scrolls a smartphone; Lu leans back sipping from his dark navy thermos with eyes closed contentedly (the thermos is in his hand, not on the desk); Su Jin wears the cream headphones on her ears and plays a small handheld game console (headphones are no longer on the desk); Xu Lan stretches both arms up over her head.
Do NOT change anything else in image 1: same camera, framing, size, desks, chairs, monitors, props, walls, floor and lighting. Front-row monitor screens stay plain uniform pale mint and mostly visible.
No manga symbols, no text, no extra objects.
```

**验收**：同 ②。保温杯在陆工手里，耳机戴在苏瑾头上。

---

## ④–⑧ 五人行走精灵表

每人一张，参考图换成对应的人。**规格**：横版 16:9，2K 或 4K。

| 编号 | 上传 | 保存为 |
| --- | --- | --- |
| ④ | `refs/04-精灵表-陈一航-原版.jpg` | `hires/sheet-chen.png` |
| ⑤ | `refs/05-精灵表-唐悦-原版.jpg` | `hires/sheet-tang.png` |
| ⑥ | `refs/06-精灵表-陆工-原版.jpg` | `hires/sheet-lu.png` |
| ⑦ | `refs/07-精灵表-苏瑾-原版.jpg` | `hires/sheet-su.png` |
| ⑧ | `refs/08-精灵表-许岚-原版.jpg` | `hires/sheet-xu.png` |

五张通用的提示词：

```text
Redraw this character sprite sheet at high resolution with crisp, clean, even anime line art and flat cel shading. Keep EXACTLY the same character design (face, hair, clothes, colors, SD chibi proportions about 2.5 heads tall) and the same 8 poses in the same order and grid as the reference — a faithful high-resolution remaster.
Layout: a perfectly even grid of 4 columns x 2 rows. All eight figures at the SAME scale (same head size, same height), each centered in its cell with generous empty space around, never touching or overlapping, feet fully visible.
Row 1: (1) standing idle facing the viewer; (2) walking toward the viewer, left foot forward; (3) walking toward the viewer, right foot forward; (4) standing facing the viewer, sipping from a white coffee mug.
Row 2: (5) walking away (back view), left foot forward; (6) walking away (back view), right foot forward; (7) walking to the RIGHT in side view, mid-stride; (8) walking to the RIGHT in side view, legs passing.
Background: one flat solid pure magenta color (#FF00FF) everywhere — no gradient, no floor, no cast shadows, no text, no grid lines, no borders.
```

**验收**：8 个动作齐全、顺序正确、大小一致、互不粘连；背景是纯洋红色；人物身上没有洋红色（比如唐悦的发圈不能偏紫）；侧面走路是**朝右**的。

---

## ⑨ 正式剧情立绘（6 人单人竖版 3:4 · 《时光代理人》锐利潮酷都市风）

> [!IMPORTANT]
> **色块不变，版型升级**：保留每位角色在 Q 版中的核心颜色与标志配饰（Q 版无需重画），立绘全面升级为《时光代理人》风格（锐利线条、干净高对比赛璐璐块面光影、冷暖逆光、潮酷都市剪裁与动态抓拍姿态，拒绝甜腻柔光与证件照罚站）。
> **操作顺序**：先用**纯文字（不传参考图）**生成第 1 张（建议先跑唐悦或陈一航），挑出最惊艳的一张；其余 5 张上传该成品图作为**画风参考**，在提示词最前面加上：`Match the exact art style, sharp linework, cel shading and lighting of the reference image.` 即可锁死全员统一画风。

- **规格**：全部 **竖版 3:4，4K**
- **保存目录**：`src/assets/raw/hires/portrait-{chen,tang,su,lu,xu,zhou}.png`

### 9.1 唐悦（`portrait-tang.png`）
```text
Ultra-stylish modern Chinese urban anime (donghua) character key visual in the sharp, sleek, high-fashion aesthetic of Link Click (Shiguang Dailiren) and INPLICK character art. Vertical 3:4 upper-body portrait on a clean minimalist off-white backdrop with a crisp diagonal slash of bright sunlight and subtle graphic shadows.
A striking, cool-sweet 21-year-old Chinese female tech intern with effortless urban charisma: silky jet-black hair styled in a sharp dynamic high half-up ponytail tied with a coral-red silk ribbon scrunchie, airy layered bangs and wind-swept loose strands catching crisp golden rim light, sleek sharp anime eyes (warm amber-brown irises with crisp geometric highlights, refined eyeliner, NOT big cutesy doll eyes), confident witty side-glance and slight playful smirk.
Fashion upgrade (keeping her oatmeal-white-coral palette): a sharply tailored oversized light-oatmeal cropped trench jacket with sleek lapel and dark buttons layered over a minimalist crisp white mock-neck top, subtle silver ear cuff. Dynamic candid pose: three-quarter turn glancing over her shoulder, one hand casually tucked in jacket pocket.
Art style: razor-sharp delicate colored linework, bold clean high-contrast cel shading with crisp cool slate-blue shadows and bright warm sunlit highlights, zero muddy airbrushing or overly soft blush, high-budget urban donghua promotional poster quality. No text, no watermark, no frame.
```

### 9.2 陈一航（`portrait-chen.png`）
```text
Ultra-stylish modern Chinese urban anime (donghua) character key visual in the sharp, sleek, high-fashion aesthetic of Link Click (Shiguang Dailiren) and INPLICK character art. Vertical 3:4 upper-body portrait on a clean minimalist off-white backdrop with a crisp diagonal slash of morning sunlight and subtle cool graphic shadows.
A strikingly handsome, charismatic 21-year-old Chinese male tech intern with effortless cool-youth energy: tousled spiky jet-black hair with sharp layered locks catching crisp backlit rim light, expressive sharp eyebrows, bright amber-brown eyes with piercing lively gaze and geometric anime highlights, a confident mischievous half-grin.
Fashion upgrade (keeping his slate-blue palette): a trendy oversized muted slate-blue and charcoal color-block techwear hooded windbreaker jacket with crisp white drawstrings, matte zipper details, layered over a clean white crew-neck tee. Dynamic candid pose: relaxed three-quarter turn looking back at the camera, one hand lightly hooking his hoodie drawstring or shoulder strap.
Art style: razor-sharp delicate colored linework, bold clean high-contrast cel shading with crisp cool blue-grey shadows and bright sunlit highlights, zero muddy airbrushing, high-budget urban donghua promotional poster quality. No text, no watermark, no frame.
```

### 9.3 苏瑾（`portrait-su.png`）
```text
Ultra-stylish modern Chinese urban anime (donghua) character key visual in the sharp, sleek, high-fashion aesthetic of Link Click (Shiguang Dailiren) and INPLICK character art. Vertical 3:4 upper-body portrait on a clean minimalist off-white backdrop with crisp cool-warm studio sunlight and subtle graphic shadows.
A strikingly cool, sharp-witted 26-year-old Chinese female QA engineer with effortless stylish edge: sleek asymmetrical jet-black ear-length bob tucked behind one ear revealing a minimalist silver ear cuff, sharp cool narrow almond eyes with a knowing teasing smirk and subtly raised eyebrow.
Fashion upgrade (keeping her forest-green, black and cream palette): a chic sharply structured dark forest-green tech-utility cropped jacket with clean pocket flaps layered over a sleek black fitted turtleneck, modern matte cream over-ear headphones resting around her neck. Dynamic candid pose: slight tilt of the head, one hand casually resting on the headphone cup while looking straight at the viewer.
Art style: razor-sharp delicate colored linework, bold clean high-contrast cel shading with crisp cool shadows and bright rim light, zero muddy airbrushing, high-budget urban donghua promotional poster quality. No text, no watermark, no frame.
```

### 9.4 陆工（`portrait-lu.png`）
```text
Ultra-stylish modern Chinese urban anime (donghua) character key visual in the sharp, sleek, high-fashion aesthetic of Link Click (Shiguang Dailiren) and INPLICK character art. Vertical 3:4 upper-body portrait on a clean minimalist off-white backdrop with crisp angled daylight and subtle cool graphic shadows.
A remarkably handsome, composed late-30s Chinese senior male software mentor with effortless cool-uncle charisma: neatly textured short dark hair with subtle distinguished silver-grey strands at the temples, sleek minimalist thin black square glasses catching a sharp diagonal light glint, sharp calm eyes, dry-humored understated half-smile, clean jawline.
Fashion upgrade (keeping his blue-grey plaid and navy palette): a tailored oversized blue-grey plaid overshirt worn unbuttoned with sleeves casually rolled up showing a minimalist dark wristwatch, layered over a crisp fitted white crew-neck tee; holding a sleek matte dark-navy insulated thermos in one hand. Dynamic candid pose: relaxed three-quarter stance glancing calmly toward the viewer.
Art style: razor-sharp delicate colored linework, bold clean high-contrast cel shading with crisp cool slate shadows and warm rim light, zero muddy airbrushing, high-budget urban donghua promotional poster quality. No text, no watermark, no frame.
```

### 9.5 许岚（`portrait-xu.png`）
```text
Ultra-stylish modern Chinese urban anime (donghua) character key visual in the sharp, sleek, high-fashion aesthetic of Link Click (Shiguang Dailiren) and INPLICK character art. Vertical 3:4 upper-body portrait on a clean minimalist off-white backdrop with crisp luminous window sunlight and subtle cool graphic shadows.
A breathtakingly poised, charismatic 32-year-old Chinese female R&D director with effortless high-fashion authority: glossy dark hair swept into an elegant loose low chignon with a few sharp framing strands around her cheekbones, minimalist geometric gold hoop earrings, intelligent sharp eyes with a calm knowing smile.
Fashion upgrade (keeping her light-grey, white and vivid-blue palette): a razor-sharp tailored light-grey structured designer blazer with sleek lapels draped cleanly over a crisp white silk shirt with open collar; holding a sleek vivid cobalt-blue document folder casually against her side. Dynamic candid pose: confident three-quarter stance, chin slightly lifted, radiating calm leadership.
Art style: razor-sharp delicate colored linework, bold clean high-contrast cel shading with crisp cool blue-violet shadows and bright sunlit rim light, zero muddy airbrushing, high-budget urban donghua promotional poster quality. No text, no watermark, no frame.
```

### 9.6 老周（`portrait-zhou.png`）
```text
Ultra-stylish modern Chinese urban anime (donghua) character key visual in the sharp, sleek, high-fashion aesthetic of Link Click (Shiguang Dailiren) and INPLICK character art. Vertical 3:4 upper-body portrait on a clean minimalist off-white backdrop with crisp angled sunlight and subtle cool graphic shadows.
An attractive, expressive early-30s Chinese male product manager with lively urban drama energy: softly tousled chestnut-brown wavy hair with dynamic airy strands, expressive sharp eyebrows slightly knitted in a charming hurried look, energetic eyes, slight wry smile.
Fashion upgrade (keeping his cream and vivid-orange palette): a crisp tailored cream-beige cotton overshirt jacket worn open over a clean white tee, with a striking vivid-orange minimalist work lanyard and sleek badge around his neck. Dynamic candid pose: mid-stride three-quarter turn, one hand holding a sleek matte-black smartphone near his ear while glancing sideways at the viewer.
Art style: razor-sharp delicate colored linework, bold clean high-contrast cel shading with crisp cool shadows and bright warm rim light, zero muddy airbrushing, high-budget urban donghua promotional poster quality. No text, no watermark, no frame.
```

---

## 放回仓库后我会做的事

1. 把底图叠在原版上核对构图，重新测量屏幕区域、离座点和走廊坐标。
2. 修改 `tools/extract_layers.py` 里的座位多边形，使其适配新的分辨率，重新抠出 10 张坐姿图层。
3. 用 `tools/slice_sprites.py` 重新切帧，并统一身高。
4. 重新构建、跑走查，更新截图和交接。
