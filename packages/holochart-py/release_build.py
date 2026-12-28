"""Build and check the PyPI release from the npm tarball it embeds.

    python release_build.py --tarball release-artifacts/packages/mk7s-holochart-X.tgz --out dist

Stages the tarball's browser assets (build_assets.py), builds the sdist and a wheel from the
sdist, and checks the result: the wheel's version is the npm version in PEP 440 form, and it holds
every file the package loads. The release workflow runs this, then installs the wheel in a fresh
environment and publishes both files. Nothing here uploads anything.
"""

import argparse
import os
import runpy
import shutil
import subprocess
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WHEEL_FILES = [
    "holochart/__init__.py",
    "holochart/_version.py",
    "holochart/_plotly_hook.py",
    "holochart/py.typed",
    "holochart/static/widget.js",
    "holochart/static/index.html",
    "holochart/static/dash.js",
    *(
        f"holochart/static/addon-{name}.js"
        for name in ("stats", "sci", "carpet", "hier", "finance", "3d", "geo", "map")
    ),
    "holochart-py.pth",
]


def build(tarball: Path, out: Path, *, no_isolation: bool = False) -> tuple[Path, Path]:
    assets = runpy.run_path(str(ROOT / "build_assets.py"))
    with tempfile.TemporaryDirectory() as unpack:
        with tarfile.open(tarball) as archive:
            archive.extractall(unpack, filter="data")
        assets["build_assets"](Path(unpack) / "package")
    version = assets["staged_version"]()
    shutil.rmtree(out, ignore_errors=True)
    env = {**os.environ, "HOLOCHART_ASSETS": "staged"}
    # Without --sdist/--wheel, build makes the sdist and then the wheel from the sdist.
    command = [sys.executable, "-m", "build", "--outdir", str(out)]
    if no_isolation:
        command.append("--no-isolation")
    subprocess.run([*command, str(ROOT)], check=True, env=env)
    sdists = list(out.glob("*.tar.gz"))
    wheels = list(out.glob("*.whl"))
    if len(sdists) != 1 or len(wheels) != 1:
        raise SystemExit(f"expected one sdist and one wheel in {out}, found {sdists + wheels}")
    wheel = wheels[0]
    if f"-{version}-" not in wheel.name:
        raise SystemExit(f"{wheel.name} is not version {version}")
    with zipfile.ZipFile(wheel) as archive:
        names = set(archive.namelist())
        missing = [name for name in WHEEL_FILES if name not in names]
        licenses = [n for n in names if n.endswith(("LICENSE", "THIRD_PARTY_NOTICES.md", "-LICENSE.txt"))]
        header = archive.read("holochart/static/widget.js")[:200].decode()
    if missing:
        raise SystemExit(f"{wheel.name} is missing {missing}")
    if len(licenses) < 4:
        raise SystemExit(f"{wheel.name} is missing license files (has {licenses})")
    tag = tarball.name.removeprefix("mk7s-holochart-").removesuffix(".tgz")
    if f"@mk7s/holochart {tag}" not in header:
        raise SystemExit(f"widget.js was not generated from {tarball.name}: {header!r}")
    print(f"built {sdists[0].name} and {wheel.name} from {tarball.name}")
    return sdists[0], wheel


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--tarball", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--no-isolation", action="store_true", help="Use the already installed build tools")
    arguments = parser.parse_args()
    build(arguments.tarball.resolve(), arguments.out.resolve(), no_isolation=arguments.no_isolation)
