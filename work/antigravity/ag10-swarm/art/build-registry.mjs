import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');

const keyframes = [
  { id: 'ART-KF-E01', episode: 'E01', roles: ['chen', 'tang', 'xu'], scene: '研发一组晨光工位', usage: 'E01 报到日纸单交接关键帧', status: '已生成并验收', source: 'AG10 NanoBanana3 新增', previewPath: 'art/generated/e01_morning_arrival_slips.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e01_morning_arrival_slips.png' },
  { id: 'ART-KF-E02', episode: 'E02', roles: [], scene: '实习生桌面俯拍', usage: 'E02 三份最终版 Excel 台账冲突', status: '已继承并验收', source: 'AG09 NanoBanana3 继承', previewPath: 'art/generated/e02_excel_chaos_desk.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e02_excel_chaos_desk.png' },
  { id: 'ART-KF-E04', episode: 'E04', roles: [], scene: '研发一组玻璃白板', usage: 'E04 混合订单 E-R 建模草图', status: '已继承并验收', source: 'AG09 NanoBanana3 继承', previewPath: 'art/generated/e04_er_whiteboard.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e04_er_whiteboard.png' },
  { id: 'ART-KF-E08', episode: 'E08', roles: ['lu'], scene: '机房双屏工位', usage: 'E08 陆工指屏防连错 master 系统库', status: '已生成并验收', source: 'AG10 NanoBanana3 新增', previewPath: 'art/generated/e08_wrong_db_master_warning.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e08_wrong_db_master_warning.png' },
  { id: 'ART-KF-E09', episode: 'E09', roles: [], scene: '湘农鲜达冷链仓', usage: 'E09 实物货箱与 -5 负库存告警对照', status: '已继承并验收', source: 'AG09 NanoBanana3 继承', previewPath: 'art/generated/e09_warehouse_negative_stock.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e09_warehouse_negative_stock.png' },
  { id: 'ART-KF-E11', episode: 'E11', roles: ['zhou'], scene: '玻璃白板与样品桌', usage: 'E11 宽表八遍矛盾电话与更新异常', status: '已生成并验收', source: 'AG10 NanoBanana3 新增', previewPath: 'art/generated/e11_eight_phone_numbers_board.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e11_eight_phone_numbers_board.png' },
  { id: 'ART-KF-E12', episode: 'E12', roles: ['chen', 'tang'], scene: '斜阳双人工位', usage: 'E12 无 WHERE 全场一元抢修告警', status: '已继承并验收', source: 'AG09 NanoBanana3 继承', previewPath: 'art/generated/e12_one_yuan_flash_alert.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e12_one_yuan_flash_alert.png' },
  { id: 'ART-KF-E14', episode: 'E14', roles: ['chen', 'tang'], scene: '双人桌面蓝图', usage: 'E14 湘农鲜达七表结构定稿联署', status: '已继承并验收', source: 'AG09 NanoBanana3 继承', previewPath: 'art/generated/e14_seven_table_blueprint.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e14_seven_table_blueprint.png' },
  { id: 'ART-KF-E17', episode: 'E17', roles: [], scene: '湘南晨雾果园', usage: 'E17 消失的第三家合作社思政意象', status: '已继承并验收', source: 'AG09 NanoBanana3 继承', previewPath: 'art/generated/e17_missing_third_coop.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e17_missing_third_coop.png' },
  { id: 'ART-KF-E18', episode: 'E18', roles: ['tang', 'su'], scene: '直播前夜暮蓝工位', usage: 'E18 后台转圈与 B+ 树索引调优', status: '已生成并验收', source: 'AG10 NanoBanana3 新增', previewPath: 'art/generated/e18_spinning_loader_night_tuning.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e18_spinning_loader_night_tuning.png' },
  { id: 'ART-KF-E20', episode: 'E20', roles: ['lu'], scene: '暖灯桌面微距', usage: 'E20 少了一分钱三等分尾差与精度刻度', status: '已生成并验收', source: 'AG10 NanoBanana3 新增', previewPath: 'art/generated/e20_missing_one_cent_ledger.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e20_missing_one_cent_ledger.png' },
  { id: 'ART-KF-E22', episode: 'E22', roles: ['su'], scene: '测试工位双屏', usage: 'E22 苏瑾验收存储过程与触发器双扣库存', status: '已生成并验收', source: 'AG10 NanoBanana3 新增', previewPath: 'art/generated/e22_double_deduction_trigger_test.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e22_double_deduction_trigger_test.png' },
  { id: 'ART-KF-E23', episode: 'E23', roles: [], scene: '助农直播夜大屏', usage: 'E23 最后一箱冰糖橙双会话并发竞争', status: '已继承并验收', source: 'AG09 NanoBanana3 继承', previewPath: 'art/generated/e23_live_stream_last_box.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e23_live_stream_last_box.png' },
  { id: 'ART-KF-E24', episode: 'E24', roles: [], scene: '科技园玻璃门内望黄昏', usage: 'E24 终幕拉门出门（与 E01 首尾呼应，零陆工出镜）', status: '已继承并验收', source: 'AG09 NanoBanana3 继承', previewPath: 'art/generated/e24_glass_door_pull_epilogue.png', repoPath: 'work/antigravity/ag10-swarm/art/generated/e24_glass_door_pull_epilogue.png' }
];

const portraits = ['chen', 'tang', 'xu', 'lu', 'su', 'zhou'].map(r => ({
  id: `ART-PORTRAIT-${r.toUpperCase()}`,
  episode: r === 'lu' ? 'E01-E23' : 'E01-E24',
  roles: [r],
  scene: '正式剧情立绘层',
  usage: r === 'lu' ? '正常比例定妆立绘（E24 开场及办公室禁用，仅终幕电话）' : '正常比例定妆立绘（900x1200）',
  status: '仓库定稿只读复用',
  source: 'public/e24 定稿库',
  previewPath: `../../../public/e24/assets/portrait-${r}.jpg`,
  repoPath: `public/e24/assets/portrait-${r}.jpg`
}));

const sharedBoundaries = [
  { id: 'ART-BOUNDARY-AG07', episode: 'E01-E24', roles: ['chen', 'tang', 'xu', 'lu', 'su'], scene: '2.5头身Q版常驻白色微缩办公室', usage: 'AG07 活办公室（84帧精灵与分层道具，通过 officeApi.ts 接入，不重复造轮子）', status: '跨模块只读接口对接', source: 'AG07 定稿库', previewPath: '../ag07-living-office/src/assets/scene/bg-clean.jpg', repoPath: 'work/antigravity/ag07-living-office/src/assets/scene/bg-clean.jpg' },
  { id: 'ART-BOUNDARY-AG08', episode: 'E01-E24', roles: ['chen', 'tang'], scene: '工位过肩推镜入屏转场', usage: 'AG08 过肩转场（8张校准底板与 TransitionBridgeAPI，不重写）', status: '跨模块只读接口对接', source: 'AG08 定稿库', previewPath: '../ag08-transition/src/assets/processed/chen-ots-plate.png', repoPath: 'work/antigravity/ag08-transition/src/assets/processed/chen-ots-plate.png' },
  { id: 'ART-BOUNDARY-AG06', episode: 'E24', roles: ['chen', 'tang', 'xu', 'su'], scene: 'E24 无人晨景办公室与双页开场', usage: 'AG06 第24课开场样片（window.opening 兼容复用，严禁出现陆工本人）', status: '跨模块只读接口对接', source: 'AG06 定稿库', previewPath: '../../ag06-opening/assets/morning.png', repoPath: 'work/ag06-opening/assets/morning.png' }
];

const episodeAnimations = [];
for (let i = 1; i <= 24; i++) {
  const num = String(i).padStart(2, '0');
  const ep = `E${num}`;
  episodeAnimations.push({
    id: `ANIM-SCENE-${ep}`,
    episode: ep,
    roles: i === 24 ? ['chen', 'tang', 'xu', 'su', 'zhou'] : ['chen', 'tang'],
    scene: `${ep} 四幕交互式视觉与知识讲解动画`,
    usage: '涵盖专属封面 / 业务事故示意 / 知识动态演示 / 交付与伏笔（HTML/SVG/Canvas 可播放可步进）',
    status: '已落地可预览',
    source: 'AG10 蜂群F自研',
    previewPath: `animation/scenes/e${num}.html`,
    repoPath: `work/antigravity/ag10-swarm/animation/scenes/e${num}.html`
  });
}

const galleryAssets = [
  { id: 'ANIM-GALLERY-INDEX', episode: 'E01-E24', roles: ['chen', 'tang', 'xu', 'su', 'zhou'], scene: '24课视觉与知识动画总预览画廊', usage: '一站式浏览 14 张原画与全部 24 课四幕交互式动画', status: '已落地可预览', source: 'AG10 蜂群F自研', previewPath: 'animation/index.html', repoPath: 'work/antigravity/ag10-swarm/animation/index.html' },
  { id: 'ANIM-ENGINE-CORE', episode: 'E01-E24', roles: [], scene: '模块化动画渲染引擎', usage: '暴露 window.AG10Animation.mount(container, episodeId, opts) 供 platform-preview 嵌入', status: '已落地可预览', source: 'AG10 蜂群F自研', previewPath: 'animation/scene-renderer.js', repoPath: 'work/antigravity/ag10-swarm/animation/scene-renderer.js' }
];

const allAssets = [...keyframes, ...portraits, ...sharedBoundaries, ...galleryAssets, ...episodeAnimations];

// Verify every single registered repoPath AND previewPath (relative to ag10-swarm/) exists on disk!
const ag10Root = path.resolve(__dirname, '..');
const missing = [];
for (const a of allAssets) {
  const fullRepo = path.join(repoRoot, a.repoPath);
  const fullPrev = path.resolve(ag10Root, a.previewPath);
  if (!fs.existsSync(fullRepo)) missing.push(`repoPath:${a.repoPath}`);
  if (!fs.existsSync(fullPrev)) missing.push(`previewPath(${a.id}):${a.previewPath} -> ${fullPrev}`);
}

const registry = {
  schemaVersion: '2.0.0',
  updatedAt: '2026-12-15',
  owner: 'art-director',
  consistencyRules: {
    officeChibiRatio: '2.5头身手办Q版（只读复用 AG07/living-office）',
    storyAnimeRatio: '正常成人比例现代都市国漫（只读复用 public/e24 + AG10 art/generated）',
    e24LuLeaveStrict: true,
    noStaticPanZoomAsCharacterAnimation: true,
    offlineZeroExternalDeps: true
  },
  summary: {
    totalRegistered: allAssets.length,
    approvedKeyframes16x9: keyframes.length,
    inheritedKeyframes: 8,
    ag10NewKeyframes: 6,
    standaloneEpisodeAnimations: 24,
    verifiedOnDiskCount: allAssets.length - missing.length,
    missingCount: missing.length
  },
  animationApi: {
    dataScript: 'animation/scenes-data.js',
    rendererScript: 'animation/scene-renderer.js',
    galleryPage: 'animation/index.html',
    globalSymbol: 'window.AG10Animation',
    methods: ['mount(container, episodeId, options)', 'getEpisode(episodeId)', 'listEpisodes()']
  },
  assets: allAssets
};

fs.writeFileSync(path.join(__dirname, 'ASSET_REGISTRY.json'), JSON.stringify(registry, null, 2) + '\n', 'utf8');
console.log('Wrote ASSET_REGISTRY.json | total:', allAssets.length, '| missing:', missing.length);
if (missing.length > 0) {
  console.error('MISSING FILES:', missing);
  process.exit(1);
}
