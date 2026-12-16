"""Stage browser assets and take the version from the npm release they come from.

Inside the repository, a built `packages/holochart` is staged first, so the wheel always matches
it. Elsewhere (an sdist, or a release job that staged an npm tarball with `build_assets.py
--package`) the already staged files are used; HOLOCHART_ASSETS=staged forces that.
"""

import os
import runpy
from pathlib import Path

from hatchling.builders.hooks.plugin.interface import BuildHookInterface
from hatchling.metadata.plugin.interface import MetadataHookInterface


def _assets(root: Path):
    return runpy.run_path(str(root / "build_assets.py"))


def _stage(root: Path) -> None:
    package = root.parent / "holochart"
    assets = _assets(root)
    if os.environ.get("HOLOCHART_ASSETS") != "staged" and (
        package / "dist/holochart.iife.min.js"
    ).exists():
        assets["build_assets"](package)
    elif not (root / "src/holochart/static/widget.js").exists():
        raise RuntimeError(
            "Missing bundled Holochart assets. Run `pnpm build:packages`, or stage an npm "
            "tarball with `python build_assets.py --package /path/to/package`."
        )


class CustomMetadataHook(MetadataHookInterface):
    def update(self, metadata):
        root = Path(self.root)
        _stage(root)
        metadata["version"] = _assets(root)["staged_version"]()


class CustomBuildHook(BuildHookInterface):
    def initialize(self, version, build_data):
        _stage(Path(self.root))
