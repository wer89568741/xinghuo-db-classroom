import { PACKAGE_VERSION, type WorkshopId } from './workshop.ts'

// 列表首项为本次综合任务。月报另外回顾 E15 的两种连接，不改变它们的原课次。
export const lessonTopics = {
  assignment: ['K172'],
  price: ['K173', 'K079'],
  monthly: ['K175', 'K089', 'K090'],
} as const satisfies Record<'assignment' | WorkshopId, readonly string[]>
export type Topic = (typeof lessonTopics)[keyof typeof lessonTopics][number]
export const courseCode = 'D7310260'
export const materialVersion = 'class-' + PACKAGE_VERSION
export const materialScope = '合成试讲，待任课教师审核'
const edition = { course: courseCode, version: materialVersion }
export type Material = {
  course: string; version: string; id: Topic; title: string; source: string
  visibility: 'public' | 'teacher' | 'draft'
  content: string; review?: string
}
function item(id: Topic, title: string, source: string, content: string): Material {
  return { ...edition, id, title, source, content, visibility: 'public', review: materialScope }
}
// “public” 只表示这句合成题面可以投屏。教案和原卡不随包加载。
const classroom = [
  item('K172', '建库建表完整流程', '8.2 · 实验二 · 技术校订版教案第 10 次 · 工单 04 双课脚本',
    '从自己的空库起步，分别验证异库移交和同库重跑。记录改动前后的数据。'),
  item('K173', '数据增删改综合练习', '8.3 · 实验三 · 技术校订版教案第 12 次 · 工单 05',
    '本题只复核改价范围。写入前先预测，再用影响行数和逐款价格相互印证。'),
  item('K079', 'UPDATE语句', '5.4 · 表的数据操作 · 工单 05 · PRD 2.4 第 12 集',
    '记录修改的对象、条件和修改后实际价格。'),
  item('K175', '多表与子查询综合练习', '8.5 · 实验五 · 技术校订版教案第 17 次 · 工单 06 · PRD 7.4',
    '从签约范围出发，分开解释成交社和全部签约社两种统计口径。'),
  item('K089', '内连接', '5.6 · 回顾第 15 次课 · 工单 06 · PRD 6.7',
    '找出两侧都能匹配到的记录。'),
  item('K090', '左外连接', '5.6 · 回顾第 15 次课 · 工单 06 · PRD 7.4',
    '检查左边未匹配行在连接和后续筛选之后是否仍然保留。'),
]
export type Relation = typeof edition & {
  from: Topic; to: Topic; type: 'prerequisite' | 'practice'
  source: string; reason: string; confirmed: boolean
}
export function findMaterials(ids: readonly Topic[], catalog: readonly Material[] = classroom, course = courseCode, version = materialVersion) {
  if (course !== courseCode || version !== materialVersion) return []
  // 目录只能缩小本版范围。按课包原文取副本，杜绝同名草稿覆盖或夹带教师备注。
  return classroom.filter(m => ids.includes(m.id) && catalog.some(c =>
    c.visibility === 'public' && c.course === course && c.version === version &&
    c.id === m.id && c.review === m.review && c.title === m.title &&
    c.source === m.source && c.content === m.content
  )).map(m => ({ ...m }))
}
const prerequisite = {
  ...edition, from: 'K089', to: 'K090', type: 'prerequisite',
  source: '课程映射 5.6 · PRD 6.7', reason: '先核对两边都匹配的记录，再比较保留左侧未匹配行的区别。',
} as const
export function prerequisites(id: Topic, approved: boolean, catalog: readonly Material[] = classroom, course = courseCode, version = materialVersion) {
  if (id !== prerequisite.to || approved !== true) return []
  const items = findMaterials([prerequisite.from, id], catalog, course, version)
  const prior = items.find(m => m.id === prerequisite.from)
  if (!prior || !items.some(m => m.id === id)) return []
  return [{ ...prior, materialSource: prior.source, ...prerequisite, confirmed: approved }]
}
export const practice: readonly Relation[] = (['K089', 'K090'] as const).map(from => ({
  ...edition, from, to: 'K175', type: 'practice', source: '工单 06 · 实验五 · PRD 6.7',
  reason: '月报任务用到的连接概念', confirmed: true,
}))
