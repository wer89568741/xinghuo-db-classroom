"""Build the semester teacher and student distributions from reviewed runtime files."""
import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GUIDES = Path('work/codex/ag16-save-system')
LESSONS = Path('public/platform/packages')
OFFICE = Path('public/e24/living')
LABEL = '20261217'
TEACHER = f'Xinghuo-Semester-Teacher-{LABEL}-R1.zip'
STUDENTS = f'Xinghuo-Semester-Students-{LABEL}.zip'
README = r"""星火数科 · 数据库原理与应用 · 全学期教师整合包

1. 完整解压到本机短路径。保存旧课进度并关闭旧版大厅后，双击“双击启动课程大厅.cmd”。
   保留命令行窗口。使用 Edge 或 Chrome 访问 http://127.0.0.1:4326/ 。
2. 选择第 1 至 24 课。课前打开“教学准备”，查阅讲稿，按班级新建或选择实验。
   开始新进度时点“开始授课”。续讲请选回原实验，点“继续授课”。预演使用独立进度。
3. 第 24 课教学模拟中按 Esc 可命名存档、读档、选章、返回检查点。第六幕可重演改价。
   使用真实 SQL Server 时，选章会另建模拟副本，保留原库。真实恢复实验请还原到新库并核对备份链。
   若旧版实库实验提示编号无效，保留原实验并新建独立实验。勿同时用多个窗口修改同一实验。
   详见根目录《教师存读档速查表》和教师资料中的实验环境管理手册。
4. 保留原平台本机数据目录 %LOCALAPPDATA%\XinghuoPlatform 和浏览器数据。
   教学模拟可离线使用。模拟档不能迁移真实 SQL Server 数据库和备份。
5. 教师包内含教学资料，勿整包发给学生。仅分发对应课次的学生 ZIP。
"""


def sha(data):
    return hashlib.sha256(data).hexdigest()


def tracked(*folders):
    raw = subprocess.check_output(['git', 'ls-files', '-z', '--', *folders])
    return [Path(p) for p in raw.decode().split('\0') if p]


def write_zip(path, files):
    with zipfile.ZipFile(path, 'x') as z:
        for name, data in sorted(files.items()):
            item = zipfile.ZipInfo(name, (2026, 12, 17, 0, 0, 0))
            z.writestr(item, data, zipfile.ZIP_DEFLATED, compresslevel=4)


def collect(node_dir, inventory):
    files = {}
    pupils = {}

    def add(p):
        name = p.as_posix()
        if p.is_absolute() or '..' in p.parts or p.name.startswith('.'):
            raise ValueError(name)
        if p.suffix.lower() in {'.key', '.sqlite', '.db', '.bak', '.trn', '.log', '.pem', '.env'}:
            raise ValueError(name)
        data = p.read_bytes()
        if inventory and name.startswith('public/') and inventory.get(name) != sha(data):
            raise ValueError(f'File differs from regression build: {name}')
        files[name] = data

    for p in tracked('public/platform', 'public/e24'):
        if p.is_relative_to(OFFICE / 'assets') or p.name.startswith('99-'):
            continue
        if p.name in {'verify.mjs', '启动第24课.cmd'}:
            continue
        add(p)
    required = {
        'public/platform/core/experiment-scope.js',
        'public/platform/core/env-center.js',
        'public/platform/server/db-adapter.mjs',
        'public/platform/server/save-store.mjs',
        'public/e24/class-saves.js',
        'public/e24/chapters.js',
    }
    if required - files.keys():
        raise ValueError(f'Missing classroom modules: {sorted(required - files.keys())}')
    host = files[(OFFICE / 'host.js').as_posix()].decode('utf8')
    assets = set(re.findall(r'assets/[\w.-]+\.(?:png|jpg|webp)', host))
    if not assets:
        raise ValueError('Office has no assets')
    for name in assets:
        add(OFFICE / name)
    for p in tracked('work/antigravity/ag10-swarm/art/generated'):
        if p.suffix == '.png':
            add(p)
    add(Path('work/antigravity/ag10-swarm/openings/openings-data.json'))
    add(Path('docs/星火数科_启动评审/课程与工单映射.json'))

    for i in range(1, 25):
        ep = f'E{i:02d}'
        name = f'{ep}-student-package.zip'
        data = files[(LESSONS / ep / name).as_posix()]
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if z.testzip() or not z.namelist():
                raise ValueError(name)
            for entry in z.namelist():
                if ('..' in Path(entry).parts or Path(entry).is_absolute()
                        or re.search(r'(^|/)(teacher/|teacher-guide|podium-cheatsheet|08-|99-|\.env|教师|参考解)', entry, re.I)):
                    raise ValueError(entry)
        pupils[name] = data
    for name in ('node.exe', 'LICENSE'):
        files['public/platform/runtime/' + name] = (node_dir / name).read_bytes()
    launcher = Path('scripts/start-ag16.cmd').read_text('ascii').replace('\n', '\r\n').encode()
    for name in ('双击启动课程大厅.cmd', '启动课程大厅.cmd', '启动第24课.cmd'):
        files[name] = launcher
    files['package.json'] = b'{"name":"xinghuo-semester","private":true,"type":"module"}\n'
    files['先读我.txt'] = README.replace('\n', '\r\n').encode('utf-8-sig')
    files['教师存读档速查表.pdf'] = (GUIDES / '教师存读档速查表.pdf').read_bytes()
    manual = '教师实验环境管理简明操作手册.md'
    files['教师资料/' + manual] = (GUIDES / manual).read_bytes()
    for guide in (LESSONS / 'E24/teacher').glob('AG13-*'):
        files['教师资料/' + guide.name] = files[guide.as_posix()]
    return files, pupils


def main():
    os.chdir(ROOT)
    parser = argparse.ArgumentParser()
    parser.add_argument('--runtime', type=Path, default=Path('交付/01-本机试讲/runtime'))
    parser.add_argument('--manifest', type=Path, help='SHA256 per public file from regression')
    parser.add_argument('--output', type=Path, default=Path('交付/全学期主线-20261217-R1'))
    parser.add_argument('--check-only', action='store_true')
    args = parser.parse_args()
    inventory = json.loads(args.manifest.read_text('utf8')) if args.manifest else None
    files, pupils = collect(args.runtime, inventory)
    print(f'{len(files)} teacher files, {len(pupils)} student packages', flush=True)
    if args.check_only:
        return
    if args.output.exists():
        raise FileExistsError(args.output)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='全学期 离线验收 ', dir=args.output.parent) as tmp:
        stage = Path(tmp) / 'release'
        stage.mkdir()
        unpack = Path(tmp) / '教师 课堂'
        write_zip(stage / TEACHER, files)
        write_zip(stage / STUDENTS, pupils)
        with zipfile.ZipFile(stage / TEACHER) as z:
            if sorted(z.namelist()) != sorted(files):
                raise ValueError('Teacher package inventory')
            z.extractall(unpack)
        for name, data in files.items():
            if (unpack / name).read_bytes() != data:
                raise ValueError(name)
        with zipfile.ZipFile(stage / STUDENTS) as z:
            if sorted(z.namelist()) != sorted(pupils) or any(z.read(n) != data for n, data in pupils.items()):
                raise ValueError('Student package mismatch')
        print('All extracted bytes match', flush=True)
        (GUIDES / 'evidence').mkdir(exist_ok=True)
        subprocess.run(['node', GUIDES / 'tests/package.mjs', unpack, '--semester'], check=True)
        (stage / f'Xinghuo-E24-Student-SQL-{LABEL}.zip').write_bytes(pupils['E24-student-package.zip'])
        (stage / f'Xinghuo-AG16-Save-Guide-{LABEL}.pdf').write_bytes(files['教师存读档速查表.pdf'])
        (stage / 'Xinghuo-E24-Quick-Reference-20261216.pdf').write_bytes(files['教师资料/AG13-一页纸教师讲台速查表.pdf'])
        sums = ''.join(f'{sha(f.read_bytes())}  {f.name}\n' for f in sorted(stage.iterdir()))
        (stage / 'SHA256SUMS.txt').write_bytes(sums.encode())
        print(sums, flush=True)
        stage.rename(args.output)


if __name__ == '__main__':
    main()
