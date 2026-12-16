"""Package AG14-B + AG16 on the published AG13 teaching materials (Windows)."""
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'work/codex/ag16-save-system'
DIST = ROOT / '交付/AG16-20261217'
BASE_SHA = 'a8e21d659c7fb23bdcbce34e7cb783063972b12c2cb478e3c970be3ce8181f7d'
NAME = 'Xinghuo-AG16-Teacher-20261217.zip'
LAUNCH = '双击启动课程大厅.cmd'
LIVING = 'public/e24/living/'
EXTRA = (
    'public/e24/chapters.js', 'public/e24/class-saves.js', 'public/e24/env-ownership.mjs',
    'public/platform/core/env-center.js', 'public/platform/core/save-manager.js',
    'public/platform/server/save-store.mjs', 'public/platform/web/modules/env-center-ui.js',
    'public/platform/web/modules/save-console.js', 'public/platform/web/styles/env-center.css',
    'public/platform/web/styles/save-console.css',
)
README = """星火数科 · 课程大厅与第 24 课 · 教师整合包
请勿整包发给学生。学生资料请从教学准备中单独下载。

1. 全部解压至本机短路径。若有旧版大厅运行，先保存课堂并关闭旧服务。
2. 双击“双击启动课程大厅.cmd”，保留启动窗口，使用 Edge 或 Chrome 打开 http://127.0.0.1:4326/ 。
3. 选第 24 课。教学准备 → 实验环境，按班级新建或继续实验。教学模拟无需安装 SQL Server。
4. 按 Esc → 章节选择 → 第六幕。核对正常订单后按 F5 演示改价。选章会重建本幕起点，续讲请用读取存档。
5. 使用原平台数据目录 %LOCALAPPDATA%\\XinghuoPlatform。更换电脑请先导出模拟档，导入会建立副本。
6. 参阅根目录《教师存读档速查表》和教师资料中的实验环境管理手册。其他课次提供内容预览。
"""


def digest(data):
    return hashlib.sha256(data).hexdigest()


def collect(base):
    if digest(base.read_bytes()) != BASE_SHA:
        raise ValueError('Expected the published Xinghuo-AG13-Teacher-20261216.zip')
    files = {}
    with zipfile.ZipFile(base) as archive:
        for name in archive.namelist():
            if name.startswith(LIVING) or name in (LAUNCH, '先读我.txt'):
                continue
            if name.startswith(('public/e24/', 'public/platform/')) and '/runtime/' not in name:
                files[name] = (ROOT / name).read_bytes()
            else:
                files[name] = archive.read(name)
    for name in EXTRA:
        files[name] = (ROOT / name).read_bytes()

    # Include every generated office asset referenced by this specific build.
    host = LIVING + 'host.js'
    files[host] = (ROOT / host).read_bytes()
    assets = set(re.findall(r'assets/[\w.-]+\.(?:png|jpg|webp)', files[host].decode()))
    if not assets:
        raise ValueError('Missing office asset references')
    for asset in assets:
        files[LIVING + asset] = (ROOT / LIVING / asset).read_bytes()
    files[LAUNCH] = (ROOT / 'scripts/start-ag16.cmd').read_text('ascii').replace('\n', '\r\n').encode()
    files['先读我.txt'] = README.replace('\n', '\r\n').encode('utf-8-sig')
    files['教师存读档速查表.pdf'] = (OUT / '教师存读档速查表.pdf').read_bytes()
    manual = '教师实验环境管理简明操作手册.md'
    files['教师资料/' + manual] = (OUT / manual).read_bytes()
    for name in files:
        if Path(name).is_absolute() or '..' in Path(name).parts or name.endswith(
                ('.sqlite', '.env', '.trn', '.bak', 'env-center-store.json', 'HANDOFF.md')):
            raise ValueError(name)
    return files


def main():
    os.chdir(ROOT)
    base = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / '交付/星火数科-课程大厅与第24课-AG13教师整合版-20261216.zip'
    DIST.mkdir(parents=True, exist_ok=True)
    (OUT / 'evidence').mkdir(exist_ok=True)
    target = DIST / NAME
    checksum = DIST / (NAME + '.sha256.txt')
    if target.exists() or checksum.exists():
        raise FileExistsError('Keep previous release intact. Choose a new release name.')
    files = collect(base)
    with tempfile.TemporaryDirectory(prefix='ag16-check-') as tmp:
        stage = Path(tmp) / NAME
        unpack = Path(tmp) / 'unpack'
        with zipfile.ZipFile(stage, 'x') as archive:
            for name, data in sorted(files.items()):
                entry = zipfile.ZipInfo(name, (2026, 12, 17, 0, 0, 0))
                archive.writestr(entry, data, zipfile.ZIP_DEFLATED, compresslevel=4)
        with zipfile.ZipFile(stage) as archive:
            if sorted(archive.namelist()) != sorted(files):
                raise ValueError('Package file list mismatch')
            archive.extractall(unpack)
        for name, data in files.items():
            if (unpack / name).read_bytes() != data:
                raise ValueError(name)
        subprocess.run(['node', OUT / 'tests/package.mjs', unpack], check=True)
        payload = stage.read_bytes()
        with target.open('xb') as stream:
            stream.write(payload)
    sha = digest(payload)
    checksum.write_bytes(f'{sha}  {NAME}\n'.encode())
    result = dict(package=NAME, sha256=sha, bytes=len(payload), files=len(files),
                  officeAssets=sum(n.startswith(LIVING + 'assets/') for n in files),
                  allBytesMatched=True, unpackedSmoke=True)
    (OUT / 'evidence/package.json').write_text(json.dumps(result, indent=2), encoding='utf8')
    print(result)


if __name__ == '__main__':
    main()
