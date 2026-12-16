// 课程清单由入口选择。脚本、台词、数据和验收规则分别加载，桌面不读取 SQL 约定。
;(function(g){
'use strict'
const course={
  id:'database',title:'数据库原理与应用',episodes:24,workOrders:10,knowledgeCount:175,
  project:'xiangnong',projectName:'湘农鲜达',position:'intern',company:'星火数科',team:'研发一组',
  episode:'E24',lesson:24,topic:'陆工休假的一天',ticket:'T10',
  knowledge:['K144–K156','K163–K170'],acts:9,engine:'sqlserver',
  sectionBreak:4,software:'ssms',database:'XiangNong_Lab',simulationRoot:'V:\\星火实训\\SQL Server\\',
  practiceKeys:['sql','drill'],
  softwareLabel:'SSMS',softwareTitle:'Microsoft SQL Server Management Studio',
  people:['chen','tang','xu','su','zhou','kefu','lu']
}
function scope(mode,round,workspace){
  // 单教师本机没有用户账号或班级名。将来这些维度由学校服务从登录与选课关系生成。
  return {mode,round,workspace,user:null,role:'teacher',classId:null,term:null,section:null,
    course:course.id,episode:course.episode,ticket:course.ticket,position:course.position,
    project:course.project,environment:course.engine}
}
g.Course24={...course,scope}
})(globalThis)
