// Auto-generated from layers.json so offline file:// preview uses the exact same positioning manifest.
window.OFFICE_LAYERS = {
  "version": "AG01-1.0",
  "baseline": {
    "commit": "7dcd864",
    "sourceOffice": "../../../src/assets/office.png",
    "sourceTeam": "../../../src/assets/team.png",
    "sourceVisitor": "../../../src/assets/visitor.png",
    "sourceStandingTest": "../image-test/chen_yihang_chibi_standing.png"
  },
  "canvas": {
    "width": 1860,
    "height": 845,
    "floorColor": "#f8f1ef"
  },
  "screens": {
    "chen": {
      "seat": "A",
      "label": "A 桌 · 陈一航电脑",
      "centerPct": {
        "x": 41.5,
        "y": 61.8
      },
      "centerPx": {
        "x": 771.9,
        "y": 522.2
      }
    },
    "tang": {
      "seat": "B",
      "label": "B 桌 · 唐悦电脑",
      "centerPct": {
        "x": 67.2,
        "y": 61.8
      },
      "centerPx": {
        "x": 1249.9,
        "y": 522.2
      }
    }
  },
  "visitorSlot": {
    "id": "visitor-zhou",
    "person": "zhou",
    "label": "老周（独立来访位）",
    "file": "../../../src/assets/visitor.png",
    "leftPct": 79.5,
    "topPct": 52.0,
    "widthPct": 13.8,
    "heightPct": 47.0,
    "x": 1478.7,
    "y": 439.4,
    "width": 256.7,
    "height": 397.1,
    "zIndex": 22,
    "notes": "沿用 src/office.css .seat-zhou 独立来访坐标，供核对来访位与比例"
  },
  "baseLayer": {
    "id": "bg-empty",
    "label": "无人办公室底图",
    "kind": "background",
    "file": "layers/bg-empty.png",
    "x": 0,
    "y": 0,
    "width": 1860,
    "height": 845,
    "naturalWidth": 1860,
    "naturalHeight": 845,
    "zIndex": 0,
    "notes": "固定区域沿用原图 1860×845 像素，仅局部补全五张工位的人物遮挡区"
  },
  "seatedLayers": [
    {
      "id": "seat-lu",
      "person": "lu",
      "label": "陆工",
      "seat": "后排左",
      "row": "back",
      "kind": "seated",
      "file": "layers/seat-lu.png",
      "x": 533,
      "y": 46,
      "width": 237,
      "height": 361,
      "naturalWidth": 237,
      "naturalHeight": 361,
      "zIndex": 11,
      "hotspot": {
        "leftPct": 25.8,
        "topPct": 5.0,
        "widthPct": 22.5,
        "heightPct": 45.0
      },
      "notes": "原图坐姿透明图层（已沿椅背与扶手精准裁切遮挡边，含局部柔和接触阴影）"
    },
    {
      "id": "seat-su",
      "person": "su",
      "label": "苏瑾",
      "seat": "后排中",
      "row": "back",
      "kind": "seated",
      "file": "layers/seat-su.png",
      "x": 990,
      "y": 63,
      "width": 224,
      "height": 335,
      "naturalWidth": 224,
      "naturalHeight": 335,
      "zIndex": 12,
      "hotspot": {
        "leftPct": 50.1,
        "topPct": 5.0,
        "widthPct": 22.5,
        "heightPct": 45.0
      },
      "notes": "原图坐姿透明图层（已沿椅背与扶手精准裁切遮挡边，含局部柔和接触阴影）"
    },
    {
      "id": "seat-xu",
      "person": "xu",
      "label": "许岚",
      "seat": "后排右",
      "row": "back",
      "kind": "seated",
      "file": "layers/seat-xu.png",
      "x": 1435,
      "y": 59,
      "width": 205,
      "height": 326,
      "naturalWidth": 205,
      "naturalHeight": 326,
      "zIndex": 13,
      "hotspot": {
        "leftPct": 74.3,
        "topPct": 5.0,
        "widthPct": 22.5,
        "heightPct": 45.0
      },
      "notes": "原图坐姿透明图层（已沿椅背与扶手精准裁切遮挡边，含局部柔和接触阴影）"
    },
    {
      "id": "seat-chen",
      "person": "chen",
      "label": "陈一航",
      "seat": "A 桌（前排左）",
      "row": "front",
      "kind": "seated",
      "file": "layers/seat-chen.png",
      "x": 540,
      "y": 440,
      "width": 241,
      "height": 380,
      "naturalWidth": 241,
      "naturalHeight": 380,
      "zIndex": 14,
      "hotspot": {
        "leftPct": 26.3,
        "topPct": 52.5,
        "widthPct": 22.5,
        "heightPct": 46.0
      },
      "notes": "原图坐姿透明图层（已沿椅背与扶手精准裁切遮挡边，含局部柔和接触阴影）"
    },
    {
      "id": "seat-tang",
      "person": "tang",
      "label": "唐悦",
      "seat": "B 桌（前排右）",
      "row": "front",
      "kind": "seated",
      "file": "layers/seat-tang.png",
      "x": 1015,
      "y": 466,
      "width": 234,
      "height": 338,
      "naturalWidth": 234,
      "naturalHeight": 338,
      "zIndex": 15,
      "hotspot": {
        "leftPct": 52.1,
        "topPct": 52.5,
        "widthPct": 22.5,
        "heightPct": 46.0
      },
      "notes": "原图坐姿透明图层（已沿椅背与扶手精准裁切遮挡边，含局部柔和接触阴影）"
    }
  ],
  "standingLayers": [
    {
      "id": "shadow-stand-chen",
      "person": "chen",
      "label": "陈一航站姿接地阴影",
      "kind": "shadow",
      "file": "layers/shadow-stand-chen.png",
      "x": 360,
      "y": 784,
      "width": 160,
      "height": 56,
      "naturalWidth": 160,
      "naturalHeight": 56,
      "footAnchor": {
        "x": 72,
        "y": 28,
        "xPct": 0.45,
        "yPct": 0.5
      },
      "sceneFoot": {
        "x": 432,
        "y": 812,
        "xPct": 23.23,
        "yPct": 96.09
      },
      "zIndex": 18,
      "notes": "匹配左上漫射光向的柔和接地阴影，与站姿脚底锚点严格对齐"
    },
    {
      "id": "stand-chen",
      "person": "chen",
      "label": "陈一航过道站姿",
      "kind": "standing",
      "file": "layers/stand-chen.png",
      "x": 347.16,
      "y": 473.65,
      "width": 169.34,
      "height": 342,
      "naturalWidth": 511,
      "naturalHeight": 1032,
      "footAnchor": {
        "x": 256,
        "y": 1021,
        "xPct": 0.501,
        "yPct": 0.9893
      },
      "sceneFoot": {
        "x": 432,
        "y": 812,
        "xPct": 23.23,
        "yPct": 96.09
      },
      "zIndex": 20,
      "notes": "复用已验证的 2.5 头身透明站姿图（清理背景 alpha<=4 残点并紧裁），按脚底锚点落位于 A 桌左侧过道"
    }
  ]
};
