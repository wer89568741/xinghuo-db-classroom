"""Build the independent teacher distribution without overwriting a previous class."""
from pathlib import Path
import hashlib, io, re, uuid, zipfile

root = Path(__file__).resolve().parents[5]
out = root/'交付'
ag10 = Path('work/antigravity/ag10-swarm')
ag06 = Path('work/antigravity/ag06')
stage = root/'.cache/ag06-platform'/('hall-'+uuid.uuid4().hex[:10])
stage.mkdir(parents=True)
title = '星火数科-课程大厅与第24课-AG13教师整合版-20261216'
target = out/(title+'.zip')
i = 1
while target.exists() or Path(str(target)+'.sha256.txt').exists():
    i += 1
    target = out/(title+f'-r{i}.zip')
hashes = {}
sha = lambda v: hashlib.sha256(v).hexdigest()
def scan(name,data):
    if b'sk-' in data and re.search(rb'sk-[a-zA-Z0-9_=-]{20,}',data):
        raise ValueError('Unexpected key pattern in '+name)
    if re.search(r'(^|/)(\.env.*|keys\.json|node_modules|\.git)(/|$)',name,re.I):
        raise ValueError(name)
    if name.endswith('.zip'):
        with zipfile.ZipFile(io.BytesIO(data)) as sub:
            for n in sub.namelist():
                scan(n,sub.read(n))
def add(name,data):
    name = Path(name).as_posix()
    assert name not in hashes and '..' not in Path(name).parts
    scan(name,data)
    if name.endswith('.cmd'):
        assert data.isascii() and b'\n' not in data.replace(b'\r\n',b'')
    z.writestr(name,data)
    hashes[name]=sha(data)
def file(p,dest=None):
    add(dest or p,(root/p).read_bytes())
def tree(folder,extensions):
    for f in sorted((root/folder).rglob('*')):
        if f.is_file() and f.suffix.lower() in extensions.split() and not f.name.startswith('99-') and f.name not in ('HANDOFF.md','acceptance.json','animation-storyboard.md'):
            file(f.relative_to(root))
def win(lines):
    return (lines.strip().replace('\n','\r\n')+'\r\n').encode()
with zipfile.ZipFile(stage/'teacher.zip','x',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
    tree('public/platform','.js .mjs .css .html .jpg .png .svg .cmd .json')
    tree('public/e24','.js .mjs .css .html .jpg .png .svg .wav .ps1 .sql')
    for n in ('node.exe','LICENSE'):
        file(Path('交付/01-本机试讲/runtime')/n,Path('public/platform/runtime')/n)
    tree(ag10/'courses','.md .csv .sql .json .png')
    tree(ag10/'art/generated','.png')
    file(ag10/'openings/openings-data.json')
    for n in range(1,24):
        file(ag10/f'student-packages/E{n:02d}-student-package.zip')
    file('交付/第24课-备份恢复与安全管理-AG13版-学生SQL实验包-20261216.zip')
    docs = Path('交付/AG13-第24课-教师资料-20261216')
    for name in ('AG13-一页纸教师讲台速查表.md','AG13-一页纸教师讲台速查表.pdf',
                 'AG13-第24课-90分钟修订教师讲稿.md','AG13-操作路径变化对照表与应急手册.md'):
        if name.endswith('.md'):
            assert (root/docs/name).read_bytes()==(root/'work/antigravity/ag13-classroom-polish/docs'/name).read_bytes(), name
        file(docs/name,Path('教师资料')/name)
    file(ag06/'学生操作手册/第24课_SQLServer备份与还原_学生操作手册.pdf')
    add('双击启动课程大厅.cmd',win(r"""@echo off
setlocal
cd /d "%~dp0public\platform"
runtime\node.exe server\serve.mjs --port 4326 --open
if errorlevel 1 pause
endlocal"""))
    add('先读我.txt',win("""星火数科 · 课程大厅与第 24 课（教师专用，请勿整包发给学生）

1. 请先全部解压到本机短路径，双击“双击启动课程大厅.cmd”，保留命令行窗口。
   若浏览器未自动打开，在本机访问 http://127.0.0.1:4326/ 。结束后关闭启动窗口。
2. 在课程大厅选第 24 课《陆工休假的一天》。教学准备可看教师资料、发学生包或预演。
   “教师资料”文件夹里有可打印的单页 PDF、90 分钟讲稿和应急手册。正式授课默认使用教学模拟。
3. 实库演示需本机已安装并运行 SQL Server，且当前用户有相应权限。
   在“教学准备”进入环境检测，手动检测本机 SQL Server，再选择“使用真实数据库”。
   进入课程后看清当前模式。教学模拟中的 V 盘和备份只用于模拟，连接失败时请核对提示。
   已有同名实验库请保留，完整重做请使用空白教学实例或模拟。
4. Esc 打开课堂控制台。“实验环境”中的“本课工具”可开关自动剧情、查看进度或导出交接。
   F7 安静，仍可操作。F8 定格画面和计时，阻止新 SQL 提交。已提交的 SQL 继续执行，恢复后先看结果。
   要续讲，请在同一台电脑、同一浏览器和同一地址选“继续授课”。
5. 只把教学准备里的学生资料发给学生。第 24 课包含四表手册、00 到 07 脚本及记录页。
   其他课次沿用课程大厅的内容预览，完整的虚拟电脑实训在第 24 课。
   自带 Node.js 运行时，未携带本机密钥、真实数据库、备份或授课存档。"""))
unpack = stage/'unpack'
with zipfile.ZipFile(stage/'teacher.zip') as z:
    z.extractall(unpack)
for f,h in hashes.items():
    assert sha((unpack/f).read_bytes())==h,f
with target.open('xb') as output:
    output.write((stage/'teacher.zip').read_bytes())
digest = sha(target.read_bytes())
Path(str(target)+'.sha256.txt').write_text(digest+'  '+target.name+'\n',encoding='utf-8')
print(target, target.stat().st_size, digest,len(hashes),'files checked')
print(unpack)
