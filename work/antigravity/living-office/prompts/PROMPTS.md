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

## ⑨ 正式剧情立绘（正常比例 · 《时光代理人》高颜值单人竖版方案）

> [!IMPORTANT]
> **避坑经验（已实测）**：不要用 `3x2 grid / sprite sheet` 六宫格出图，也不要上传 Q 版或旧 `09-人物对照` 做参考——六宫格会让模型切进廉价设定稿模式，颜值和光影大幅下降。
> **正确做法**：**单人竖版 3:4、纯文字**先出陈一航或唐悦作为画风锚点，确认惊艳后，再以该成品作为**画风参考图**依次单人生成其余 5 位角色。

### 测试 A：唐悦（竖版 3:4，4K，纯文字，不传参考图）
- **保存为**：`hires/portrait-tang.png`

```text
Breathtaking high-end modern Chinese urban anime (donghua) key visual portrait of a gorgeous 21-year-old Chinese female tech intern, inspired by the sleek cinematic beauty and luminous art style of top-tier urban donghua posters and luxury manhwa illustrations.
Vertical 3:4 upper-body portrait on a clean soft off-white studio backdrop with delicate warm sunlight rays and subtle floating light dust.
She is stunningly attractive, fresh and radiant: long glossy jet-black hair tied in a voluminous high half-up ponytail with a coral-red silk scrunchie, wispy airy bangs and loose silken strands catching golden rim light around her face, exquisite delicate facial features, long eyelashes, large sparkling expressive warm-brown anime eyes with jewel-like iris details and crisp highlights, soft rosy blush, a lively captivating teasing smile, head slightly tilted looking at the viewer.
Outfit: fashionable oversized light oatmeal cable-knit cardigan casually worn over a crisp ivory blouse, delicate small ear studs.
Art style: ultra-refined delicate colored linework, luminous translucent semi-painted cel shading, gorgeous warm-to-cool ambient lighting (soft pearl skin glow with subtle cool lavender-blue shadows), masterful hair rendering, anime film key-visual quality, magazine-cover charisma. No text, no watermark, no frame.
```

### 测试 B：陈一航（竖版 3:4，4K，纯文字，不传参考图）
- **保存为**：`hires/portrait-chen.png`

```text
Breathtaking high-end modern Chinese urban anime (donghua) key visual portrait of a strikingly handsome 21-year-old Chinese male tech intern, inspired by the sleek stylish cinematic aesthetic of Link Click (Shiguang Dailiren) and top-tier modern Chinese anime posters.
Vertical 3:4 upper-body portrait on a clean soft off-white studio backdrop with crisp morning sunlight and subtle cool-warm cinematic rim lighting.
He has effortless youthful charisma and sharp good looks: tousled spiky jet-black hair with dynamic layered strands catching warm sunlight along the edges, sharp expressive eyebrows, bright amber-brown eyes with detailed luminous highlights, a confident sunny boyish grin, relaxed three-quarter pose glancing back toward the viewer.
Outfit: trendy oversized dusty slate-blue hoodie with crisp white drawstrings layered over a clean white crew-neck tee.
Art style: ultra-refined delicate colored linework, luminous translucent anime shading with cool blue-grey ambient shadows and golden rim light, masterful hair and fabric folds, high-budget anime film key-visual quality. No text, no watermark, no frame.
```

**验收**：达到《时光代理人》海报 / 精品国漫主视觉的惊艳感，与办公室 2D Q 版形成“平时软萌、剧情惊艳”的反差。确认风格后，其余四人（苏瑾、陆工、许岚、老周）沿用该图作画风参考单人生成。

---

## 放回仓库后我会做的事

1. 把底图叠在原版上核对构图，重新测量屏幕区域、离座点和走廊坐标。
2. 修改 `tools/extract_layers.py` 里的座位多边形，使其适配新的分辨率，重新抠出 10 张坐姿图层。
3. 用 `tools/slice_sprites.py` 重新切帧，并统一身高。
4. 重新构建、跑走查，更新截图和交接。
