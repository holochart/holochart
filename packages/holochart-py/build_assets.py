"""Embed a built npm package's IIFEs and fonts in an anywidget ES module."""

import argparse
import base64
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "src/holochart/static/widget.js"
VERSION_FILE = ROOT / "src/holochart/_version.py"

_PRERELEASE = {"alpha": "a", "beta": "b", "rc": "rc"}


def pep440_version(npm_version: str) -> str:
    """The wheel's version for the npm release it embeds: 0.1.0-alpha.3 -> 0.1.0a3.

    Only the prerelease tags changesets uses are accepted, so every npm version maps to one
    Python version and back.
    """
    match = re.fullmatch(r"(\d+\.\d+\.\d+)(?:-(alpha|beta|rc)\.(\d+))?", npm_version)
    if match is None:
        raise ValueError(
            f"Cannot version the wheel from npm version {npm_version!r}: expected X.Y.Z "
            "or X.Y.Z-alpha.N, -beta.N or -rc.N."
        )
    release, tag, number = match.groups()
    return release if tag is None else f"{release}{_PRERELEASE[tag]}{number}"


def staged_version() -> str:
    """The version build_assets wrote last; hatch reads it for the wheel and sdist metadata."""
    try:
        text = VERSION_FILE.read_text(encoding="utf-8")
    except FileNotFoundError as error:
        raise RuntimeError(
            "No staged version. Run `python build_assets.py` (or build from an sdist)."
        ) from error
    match = re.search(r'^__version__ = "([^"]+)"$', text, re.MULTILINE)
    if match is None:
        raise RuntimeError(f"{VERSION_FILE} has no __version__ line.")
    return match.group(1)


def build_assets(package: Path) -> None:
    """Accept packages/holochart or the root of an unpacked npm tarball."""
    dist = package / "dist"
    try:
        scripts = [
            (dist / name).read_text(encoding="utf-8")
            for name in (
                "holochart.iife.min.js", "holochart-3d.iife.min.js",
                "holochart-share.iife.min.js", "holochart-a11y.iife.min.js",
                "holochart-slides.iife.min.js",
            )
        ]
        fonts = {
            face: "data:font/otf;base64,"
            + base64.b64encode(
                (dist / f"fonts/texgyreheros-{file}.otf").read_bytes()
            ).decode("ascii")
            for face, file in (
                ("regular", "regular"),
                ("bold", "bold"),
                ("italic", "italic"),
                ("boldItalic", "bolditalic"),
            )
        }
        metadata = json.loads((package / "package.json").read_text(encoding="utf-8"))
        licenses = {
            "LICENSE": (package / "LICENSE")
            if (package / "LICENSE").exists()
            else ROOT.parent.parent / "LICENSE",
            "THIRD_PARTY_NOTICES.md": package / "THIRD_PARTY_NOTICES.md",
            "GUST-FONT-LICENSE.txt": dist / "fonts/GUST-FONT-LICENSE.txt",
        }
        license_text = {name: path.read_bytes() for name, path in licenses.items()}
    except FileNotFoundError as error:
        raise RuntimeError(
            "Holochart browser assets are missing. Run `pnpm build:packages`, "
            "or `python build_assets.py --package /path/to/unpacked/npm/package`."
        ) from error

    # Keep the IIFE's `var Holochart` and the add-on in the same local scope. No eval,
    # script injection, CDN, or window.Holochart collision with other notebook outputs.
    scripts = [
        "\n".join(line for line in script.splitlines() if not line.startswith("//# sourceMappingURL="))
        for script in scripts
    ]
    families = ""
    # Chart families the core script loads on demand (SPLIT-2); statistics before scientific.
    for family in ("stats", "sci", "hier", "finance", "express"):
        entry = dist / f"holochart-{family}.iife.min.js"
        if entry.is_file():
            families += "\n" + "\n".join(
                line
                for line in entry.read_text(encoding="utf-8").splitlines()
                if not line.startswith("//# sourceMappingURL=")
            )
    offline_extras = ""
    # Keep available classic companions local to the widget so its features work offline.
    for chunk, hook, global_name in (
        ("raster", "provideRasterExport", "HolochartRaster"),
        ("selection", "provideSelectionView", "HolochartSelection"),
        ("colorbar", "provideColorbarView", "HolochartColorbar"),
        ("legend", "provideLegendView", "HolochartLegend"),
        ("keyboard", "provideTraceKeyboard", "HolochartKeyboard"),
        ("table", "provideTableView", "HolochartTable"),
    ):
        entry = dist / f"holochart-{chunk}.iife.min.js"
        if entry.is_file():
            offline_extras += "\n" + entry.read_text(encoding="utf-8") + (
                f"\nHolochart.__iife.{hook}({global_name});\n"
            )
    source = (
        f"// Generated from @mk7s/holochart {metadata['version']}. See THIRD_PARTY_NOTICES.md.\n"
        "const holochart = (() => {\n"
        + scripts[0]
        # The add-on uses both `Holochart` and `globalThis.Holochart`. Give it a
        # scoped global reference without changing the notebook's actual global.
        + "\n((globalThis) => {\n"
        + scripts[1]
        + "\n})(Object.assign(Object.create(globalThis), { Holochart }));\n"
        + scripts[2]
        + "\n"
        + scripts[4]
        + "\nHolochartShare.provideSlideControls(HolochartSlides);\n"
        + "Holochart.__iife.provideShareMenu(HolochartShare.openChartShare);\n"
        + scripts[3]
        + "\nHolochart.__iife.provideA11yFeatures(HolochartA11y);\n"
        # The chart families the core script loads on demand, inlined for offline use. One scope,
        # since the scientific script reads `HolochartStats`; `installFamily` reads
        # `globalThis.Holochart`, as the 3D add-on does.
        + "((globalThis) => {\n"
        + families
        + "\n})(Object.assign(Object.create(globalThis), { Holochart }));\n"
        + offline_extras
        + f"\nHolochart.render.configureText({{ defaultFontFaces: {json.dumps(fonts)} }});\n"
        + "return Holochart;\n})();\n"
        + (ROOT / "frontend/theme.js").read_text(encoding="utf-8")
        + "\n"
        + (ROOT / "frontend/widget.js").read_text(encoding="utf-8")
        + "\n"
        + (ROOT / "frontend/host.js").read_text(encoding="utf-8")
        + "\nexport default createWidget(holochart);\n"
    )
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    _write(OUTPUT, source)
    # The Streamlit page and the Dash script load widget.js from the same folder.
    _write(OUTPUT.parent / "index.html", (ROOT / "frontend/streamlit.html").read_text(encoding="utf-8"))
    _write(OUTPUT.parent / "dash.js", (ROOT / "frontend/dash.js").read_text(encoding="utf-8"))
    _write(
        VERSION_FILE,
        "# Generated by build_assets.py from the embedded @mk7s/holochart release.\n"
        f'__version__ = "{pep440_version(metadata["version"])}"\n'
        f'npm_version = "{metadata["version"]}"\n',
    )
    for name, content in license_text.items():
        (ROOT / name).write_bytes(content)


def _write(path: Path, text: str) -> None:
    """Replace a file in one step, so a concurrent reader (a parallel test) never sees half."""
    temporary = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    temporary.write_text(text, encoding="utf-8")
    os.replace(temporary, path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", type=Path, default=ROOT.parent / "holochart")
    build_assets(parser.parse_args().package)
