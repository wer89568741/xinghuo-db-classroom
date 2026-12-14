import type { Actor } from '../lesson/course.ts'
import type { Trial, runTrial } from './lab.ts'

export type Lesson = 1 | 10
export type Reading = { guarded: boolean; result: ReturnType<typeof runTrial> }
export type Trials = Partial<Record<Trial, Reading>>
export const cast: Record<Actor, [string, string, string, string]> = {
  xu: ['岚姐', '研发主管', '今天下班前，咱们要交什么？', '脚本交出去之前，你最看重哪项证据？'],
  lu: ['陆工', '技术导师', '第一次连接时，我先检查什么？', '怎么判断我在正确的库里？'],
  su: ['苏师姐', '测试工程师', '拿到两张单据，你会先质疑哪一点？', '库存是零和负数，哪种情况要拦？'],
  chen: ['小陈', '实习生', '第一天报到，你最担心什么？', '换台电脑跑，哪一步最容易漏掉？'],
  tang: ['小唐', '实习生', '怎么确认仓库说的和我们是同一单？', '你接手同桌的脚本，会先核对什么？'],
  zhou: ['老周', '产品经理', '合作社今天最着急确认什么？', '订单关联错客户会有什么影响？'],
}
export const outline = {
  1: [
    ['cover', '数据库课程导论'], ['goals', '学习目标'], ['encounter', '门口的意外'],
    ['office', '研发一组'], ['mail', '主管来信'], ['slips', '核对两张单据'],
    ['questions', '交给主管的三个问题'], ['excel', '台账怎么改乱了'], ['dbms', '谁来管好数据'],
    ['map', '一学期的路线'], ['criteria', '怎样算过关'], ['connect', '第一次连接'],
    ['homework', '课后任务'], ['review', '回看学习目标'],
  ],
  10: [
    ['cover', 'SQL Server 建库与建表'], ['goals', '学习目标'], ['office', '研发一组'],
    ['mail', '主管来信'], ['brief', '三关任务书'], ['connect', '确认个人练习库'],
    ['schema', '第一关 · 设计三张表'], ['build', '第一关 · 写入并核对'],
    ['alter', '第二关 · 添加产地'], ['negative', '第二关 · 库存边界'], ['owner', '第二关 · 订单归属'],
    ['peer', '第三关 · 交换复跑'], ['delivery', '交付与复盘'], ['review', '回看学习目标'],
  ],
} as const
export type Step = (typeof outline)[Lesson][number][0]
export const objectives = {
  1: [
    ['辨别事实', '从两张单据中指出一处缺失的证据。', '两张单据差了两箱，为什么还不能补发？'],
    ['解释用途', '举一个台账出错的例子，说出数据库怎样防错。', '两人同时改台账，怎样避免修改被覆盖？'],
    ['说明交付', '说出首次连接和脚本交付各要检查什么。', '怎样证明连对了库？脚本要在哪儿复跑？'],
  ],
  10: [
    ['从零建库', '建三张表，用行数和关联核对样例。', '三表各有几行？怎样查出找不到客户的订单？'],
    ['保留数据', '新增产地并填值，回查原库存和异常写入。', '怎样证明旧行还在，负库存也被拦住了？'],
    ['交叉复跑', '交换脚本，在新库和原库各复跑一次。', '异库首跑和同库再跑，各能发现什么问题？'],
  ],
}

export const syllabus = [
  ['概述与关系模型', 8], ['规范化设计', 6], ['SQL 与数据库对象', 16],
  ['程序设计', 8], ['保护技术', 6], ['综合应用', 4],
] as const
