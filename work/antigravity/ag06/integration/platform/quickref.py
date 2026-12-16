"""A4 print companion for the AG13 teacher notes."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
root=Path(__file__).resolve().parents[5]
dest=root/'交付/AG13-第24课-教师资料-20261216/AG13-一页纸教师讲台速查表.pdf'
for f,n in [('R','msyh'),('B','msyhbd')]:
    pdfmetrics.registerFont(TTFont(f,'C:/Windows/Fonts/'+n+'.ttc',subfontIndex=0))
W,H=A4
c=canvas.Canvas(str(dest),pagesize=A4)
c.setTitle('第24课 · 陆工休假的一天 | 教师讲台速查表')
ink='#132f44';teal='#00675f';pale='#e7f4f2';orange='#a13d12';gray='#40596b'
def rect(x,y,w,h,col):
    c.setFillColor(HexColor(col));c.rect(x,H-y-h,w,h,stroke=0,fill=1)
def t(x,y,s,size=10,col=ink,b=False,limit=None):
    f='B' if b else 'R'
    width=pdfmetrics.stringWidth(s,f,size)
    if limit and width>limit:size*=limit/width
    assert size>=8.1,(s,size)
    assert x+pdfmetrics.stringWidth(s,f,size)<W-17,s
    c.setFont(f,size);c.setFillColor(HexColor(col));c.drawString(x,H-y,s)
def heading(y,num,title):
    t(26,y,num,11,teal,True);t(49,y,title,13,ink,True)
t(26,32,'星火数科    /    数据库原理与应用                                      备份恢复与安全管理',10,teal,True)
t(450,32,'教师用   ·   45 + 45 分钟',10,teal,True,118)
t(25,63,'第 24 课    陆工休假的一天',21,ink,True)
t(463,62,'讲台速查表',14,gray,True)
rect(26,77,543,52,pale);rect(26,77,3,52,teal)
t(36,94,'F8   暂停 / 恢复课堂',11,teal,True)
t(162,94,'定格画面和计时，阻止新 SQL 提交。已提交的 SQL 继续执行，恢复后先看结果。',10,ink,True,397)
t(36,116,'F7   安静，仍可操作和提问       Esc   逐层返回 / 控场       F9   下一幕       Alt + 1–9   跳幕       F5   执行 / 刷新',10,ink,False,523)
heading(153,'01','九幕走课')
t(350,153,'大厅内按 Esc → 实验环境 → 本课工具',9.5,gray,False,216)
def row(y,h,widths,cells,fill,header=False,strong=False):
    x=26;rect(x,y,sum(widths),h,fill)
    for j,(w,cell) in enumerate(zip(widths,cells)):
        ls=cell.split('|')
        for k,l in enumerate(ls):
            t(x+6,y+h/2+3.5+(k-(len(ls)-1)/2)*13,l,9.5 if header else 10,
              '#ffffff' if header else (teal if j==0 else orange if strong and j==len(cells)-1 else ink),
              header or j==0 or strong and j==len(cells)-1,w-11)
        x+=w
cols=[60,73,240,170]
row(163,20,cols,['分钟','幕次','教师操作','停下来问或核对'],ink,True)
rows=[
('00–05','1   接班','进入办公室，读便签。点显示器进入邮箱，|请全班先预测，再看许岚的任务。','只有昨晚的完整备份，|今天的新单能找回来吗？'),
('05–16','2   完整备份','00 记目录，新建 XiangNong_Lab，设为完整。|运行 01，备份到独立的 .bak 文件。','核对 3 单、4 明细、库存 155。|备份成功就能放心了吗？'),
('16–27','3   差异备份','02 李四下单。移除旧目标行，另存 _diff.bak。|到“此电脑”核对两份文件。','移除目标行会删掉磁盘文件吗？|差异备份能独立还原吗？'),
('27–45','4   两次还原','完整 → _Full，RECOVERY，运行 03。|完整 → _Diff，NORECOVERY，再接差异，|选 RECOVERY，运行 04。','_Diff 见李四 206 元。|说清两种恢复状态的区别。|课间按 F8，保留本轮。'),
('45–54','5   王五下单','F8 恢复，先备份事务日志 Log1.trn。|运行 05，逐人记下本机正常时间到秒。','先核对时间记录，再进 06。|王五的订单是 185 元。'),
('54–60','6   一元事故','仅在本轮练习库运行 06，查看商品价和群聊。|按 F7，留时间讨论。','怎样保住王五的新单，|又能把商品价格恢复原样？'),
('60–78','7   时间点','备份 Log2.trn，核对四个文件。以数据库为源，|目标 _Time，时间线填 05 时间，运行 07。','对照原价和王五 185 元。|两个库都是五单，为什么还要查价？'),
('78–85','8   权限','教师在本轮原库运行 08，切到“六步预测演示”。|每一步先猜后揭晓，最后检查 REVERT。','客服需要读整张顾客表吗？|撤权后再查应报 229。'),
('85–90','9   交班','填写交接并导出，写明实测或模拟。|签收后打给陆工，查看交付页，合门收课。','哪些已经验证？哪些仍需复查？|未签收时先登记待办。')]
y=183
for i,r in enumerate(rows):
    h=47 if i==3 else 35
    row(y,h,cols,r,pale if i in (3,4) else '#f0f4f7' if i%2==0 else '#ffffff',strong=i in (3,4))
    y+=h
heading(532,'02','07  四库对比')
t(314,532,'原价按 P1–P4 顺序为 59、39、88、68 元',9.5,gray,False,248)
cols=[121,129,90,92,111]
row(542,20,cols,['数据库','订单 / 明细 / 库存','李四 206 元','王五 185 元','商品价格'],ink,True)
for i,r in enumerate([('事故原库','5 / 8 / 148','有','有','全部 1 元'),('_Full','3 / 4 / 155','无','无','原价'),('_Diff','4 / 6 / 152','有','无','原价'),('_Time','5 / 8 / 148','有','有','原价')]):
    row(562+21*i,21,cols,r,pale if i==3 else '#f0f4f7' if i%2==0 else '#ffffff',strong=i==0)
heading(670,'03','08  权限六步')
t(359,670,'0 允许操作     /     229 拒绝访问',9.5,gray,True)
t(28,692,'客服   ① 查脱敏视图  0       ② 查顾客底表  229       ③ 改订单  229',10.5)
t(28,711,'对账   ④ 读顾客表  0           ⑤ 删明细  229             撤权   ⑥ 客服重查视图  229',10.5)
t(28,731,'收尾   REVERT 后确认已恢复 dbo，未结束事务数和回收后授权数均为 0。',10,teal,True)
rect(26,748,543,65,'#fff3e8')
t(35,766,'课前与应急',10.5,orange,True)
t(35,784,'只发学生包（00–07），保留教师脚本。遇同名库或权限不足，保留现场，可切教学模拟。',10,ink,False,521)
t(35,802,'保护已有的 XiangNong_Lab 及其 _Full、_Diff、_Time 副本和 XN24_01，严禁删改或覆盖。',10,ink,True,521)
c.showPage();c.save()
