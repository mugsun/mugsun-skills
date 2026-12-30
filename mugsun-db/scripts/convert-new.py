#!/usr/bin/env python3
"""在 mugsun-boot 根目录为一份新增、未发布的 PG 迁移生成五份方言脚本。"""

import re
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory


DB = Path("mugsun-boot-core/src/main/resources/db")
JAVA = Path("mugsun-boot-core/src/main/java/db/migration")
BATCH = ("mysql", "dm", "oracle", "sqlserver")
ENTRY = re.compile(r"[0-9a-f]{64}\s+(?:\S+/)?([VT])([0-9]+(?:_[0-9]+)*)__[A-Za-z0-9_]+\.sql")
HEAD_MIGRATION = re.compile(r"V([0-9]+(?:_[0-9]+)*)__.*\.(?:sql|java)")
NEW_SQL = re.compile(r"V([1-9][0-9]*(?:_[0-9]+)*)__[A-Za-z0-9_]+\.sql")


def parse_version(raw):
    return tuple(int(part) for part in raw.split("_"))


def check_unreleased(version):
    manifests = list(Path("db").glob("RELEASED-*.sha256"))
    if not manifests:
        sys.exit("缺少发布清单，停止转换")
    for manifest in manifests:
        entries = 0
        for line in manifest.read_text(encoding="utf-8").splitlines():
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            entry = ENTRY.fullmatch(line.strip())
            if not entry:
                sys.exit(f"无法解析发布清单 {manifest}")
            if entry[1] == "V" and parse_version(entry[2]) >= version:
                sys.exit(f"版本未超过 {manifest} 中的 V{entry[2]}")
            entries += 1
        if not entries:
            sys.exit(f"发布清单为空 {manifest}")


def check_new(version, source, targets):
    # 相对 HEAD 判断新增，兼容已暂存的文件，也拦截改名复用旧版本号。
    directories = [source.parent, JAVA, *(p.parent for p in targets)]
    tracked = subprocess.check_output(
        ["git", "ls-tree", "-r", "--name-only", "HEAD", "--", *directories], text=True
    )
    for path in tracked.splitlines():
        match = HEAD_MIGRATION.fullmatch(Path(path).name)
        if match and parse_version(match[1]) >= version:
            sys.exit(f"版本未超过 HEAD 中的 {path}")
    check_unreleased(version)

    for path in (source, *targets):
        if not path.parent.is_dir():
            sys.exit(f"缺少迁移目录 {path.parent}")
        if path.parent.resolve() != path.parent.absolute() or path.is_symlink():
            sys.exit(f"拒绝通过符号链接读写迁移 {path}")
        if path != source and path.exists():
            sys.exit(f"目标已存在，请手工核对 {path}")


def convert(name):
    match = NEW_SQL.fullmatch(name)
    if not match:
        sys.exit("只接受单个主库迁移文件名 Vn__description.sql")
    version = parse_version(match[1])
    source = DB / "migration" / name
    og = DB / "migration-og" / name
    targets = [DB / f"migration-{dialect}" / name for dialect in BATCH] + [og]
    check_new(version, source, targets)
    if not source.is_file() or not source.stat().st_size:
        sys.exit(f"PG 源文件缺失或为空 {source}")
    original = source.read_bytes()

    with TemporaryDirectory(prefix="mugsun-db-") as tmp:
        root = Path(tmp)
        (root / source.parent).mkdir(parents=True)
        (root / source).write_bytes(original)
        (root / "scripts").mkdir()
        # 批量转换器按 __file__ 定位数据库目录，必须复制脚本本身。
        for dialect in (*BATCH, "opengauss"):
            script = Path("scripts") / f"pg_to_{dialect}.py"
            shutil.copyfile(script, root / script)
            args = [source, og] if dialect == "opengauss" else []
            subprocess.run([sys.executable, script, *args], cwd=root, check=True)

        outputs = [(root / path).read_bytes() for path in targets]
        if not all(outputs) or source.read_bytes() != original:
            sys.exit("方言产物为空或 PG 源已变更，停止回写")
        check_new(version, source, targets)
        for path, data in zip(targets, outputs):
            with path.open("xb") as output:
                output.write(data)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("用法：python3 convert-new.py Vn__description.sql")
    try:
        convert(sys.argv[1])
    except subprocess.CalledProcessError as exc:
        sys.exit(exc.returncode)
    except OSError as exc:
        sys.exit(str(exc))
