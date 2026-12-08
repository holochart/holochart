"""Verify and install a wheel built in the current CI run, without any registry access."""

import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile


def install(wheel: Path) -> None:
    digest = hashlib.sha256(wheel.read_bytes()).hexdigest()
    with tempfile.TemporaryDirectory(prefix="holochart-wheel-") as directory:
        locked = Path(directory) / "wheel.txt"
        locked.write_text(f"{wheel.as_uri()} --hash=sha256:{digest}\n", encoding="utf-8")
        subprocess.run(
            [
                sys.executable, "-m", "pip", "--isolated", "--disable-pip-version-check", "install",
                "--require-hashes", "--no-index", "--no-deps", "--force-reinstall", "-r", str(locked),
            ],
            check=True,
        )


if __name__ == "__main__":
    if len(sys.argv) != 2 or not sys.argv[1].endswith(".whl"):
        raise SystemExit("Usage: install-wheel.py <wheel.whl>")
    install(Path(sys.argv[1]).resolve(strict=True))
