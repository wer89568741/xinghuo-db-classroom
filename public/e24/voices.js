// 北京地域。音色跟人。样音只供课前试听页按需在线播放。
;(function(g){
'use strict'
const model='qwen-audio-3.1-tts-flash'
const cast={
  xu:['许岚','岚姐','研发主管','许玉远','xuyuyuan','9c0a','谢舒柔','xieshurou','9cf5',.97],
  lu:['陆沉','陆工','技术导师','龙橙','longcheng','93da','龙楠','longnan','93d3',.95],
  su:['苏瑾','苏师姐','测试与数据安全','叶知晴','yezhiqing','9c05','白清岚','baiqinglan','9c0b',1.04],
  tang:['唐悦','唐悦','实习生 · B 桌','徐小俏','xuxiaoqiao','9c02','夏小晨','xiaxiaochen','9cf2',1.03],
  chen:['陈一航','陈一航','实习生 · A 桌','安明远','anmingyuan','9cf1','龙邵','longshao','93d8',1.02],
  zhou:['周明','老周','产品经理','龙泽','longze','93de','龙硕','longshuo','93d2',1.05],
  kefu:['客服小林','小林','客户服务','于小云','yuxiaoyun','9cfd','叶清禾','yeqinghe','9c0c',1.02]
}
const roles={}
for(const [id,[name,short,job,speaker,voice,sample,alt,backup,altSample,rate]] of Object.entries(cast)){
  roles[id]={name,short,job,speaker,voice:voice+'_v3.1',sample,alt,backup:backup+'_v3.1',altSample,rate}
}
const fixed={
  tangStart:['tang','陆工这回真休上假了。杯子还在，人走了。岚姐刚发的邮件，你敢先点开吗？'],
  chenStart:['chen','保温杯还在，我差点把问题发给陆工。今天咱俩值班，先看岚姐那封邮件吧。'],
  xuStart:['xu','今天你们值班。我下午来接手，想亲眼看看，这份备份能把生意带回哪一分钟。'],
  suStart:['su','等会儿换我照手册做。你们只能在旁边看，我在哪一步停住，就请你们补哪一步。'],
  zhouStart:['zhou','合作社问的是哪一单、结给谁。至于分了几车，我还得找仓库。'],
  kefuStart:['kefu','我只想帮客户查一单配送。需要我报哪几个信息？'],
  tangDiff:['tang','多一笔订单就把整库再背一遍？要不问问，有没有只记变化的办法？'],
  chenDiff:['chen','再备一整份肯定稳。等一下，要是一天多两万单呢？'],
  xuProof:['xu','文件我看见了。换个空库，你能把刚才那笔生意找回来吗？'],
  suProof:['su','我会把两个副本排在一起看。同一个单号，哪边有、哪边没有？'],
  xuIncident:['xu','先保留现场。客户那边我来解释，你们告诉我，哪一笔正常订单必须留下？'],
  suIncident:['su','别急着点确定。你选的那个时刻，是下单前，还是提交后？'],
  tangIncident:['tang','上次的一元购截图还在我周报里。这回先看成交价，有没有跟着一起变。'],
  chenIncident:['chen','我差点又想点回滚。这次已经提交了，咱们先留住事故现场。'],
  xuAccess:['xu','先问一句，查配送的人，为什么能改商品价格？他真正需要看见什么？'],
  suAccess:['su','回收完别换人。还用刚才那位客服，再点一次。'],
  suEnd:['su','我照着手册接班。恢复的证据放左边，等仓库回话的放右边，别混在一起。'],
  suPass:['su','行吧，这次算你们通关了。'],
  suPending:['su','你看，我照着这句走，到这儿就不知道该点哪儿了。'],
  luCall:['lu','数据库怎么了？'],
  chenCall:['chen','没事，陆工。想问问您回来喝什么咖啡？'],
  tangCall:['tang','没事，陆工。想问问您回来喝什么咖啡？'],
  luCup:['lu','……保温杯里还有。']
}
function cue(id,step){
  const name=id+(step===9?'End':step===8?'Access':step>=6?'Incident':step>=4?'Proof':step===3?'Diff':'Start')
  return Object.hasOwn(fixed,name)?name:id+'Start'
}
g.Voice24={model,roles,fixed,cue}
})(globalThis)
