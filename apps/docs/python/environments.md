---
title: Tested notebook environments
description: Verified local notebooks, hosted environment blockers, and editor setup checks.
status: complete
reviewed: 2026-12-07
---

<script setup>
import NotebookLinks from '../.vitepress/theme/components/NotebookLinks.vue';
</script>

# Tested notebook environments

The learning notebooks were first tested on **2026-10-09** using a development build of
`holochart-py`. Both hosts restarted the kernel, ran the downloaded learning cells and displayed
charts through their actual widget managers. These results describe the versions exercised,
rather than minimum versions or a promise about every notebook editor.

<div class="hc-table-scroll hc-environment-table" role="region" aria-label="Notebook host verification status" tabindex="0">

| Host              | Version              | Verified scope                                                                                                                              |
| ----------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| JupyterLab        | 4.6.4                | 14 learning notebooks and 24 exact gallery variants render; slider updates the existing chart; rerunning the creation cell leaves one view. |
| Jupyter Notebook  | 7.6.3                | The same 38 artifacts and update checks pass; the host emits the startup issue described below.                                             |
| VS Code notebooks | 1.149.0              | On 2026-12-07 the desktop webview drew a chart, a bar click reached Python, a restyle changed the chart, and rerunning left one view.       |
| Google Colab      | Unverified           | The signed-out service requires sign-in to run the smoke notebook. No managed runtime was tested.                                           |
| Binder            | Blocked / unverified | A public, reproducible bridge artifact and notebook revision are needed before a launch can be tested.                                      |
| JupyterLite       | 0.8.8                | On 2026-12-07 a custom Pyodide site passed the same render, click, restyle and rerun check.                                                 |

</div>

## Host theme checks

On **2026-12-07**, switching themes in JupyterLab 4.6.7 and Notebook 7.6.6 changed the
chart on the existing canvas. Streamlit 1.68.0 drew the same two configured series colors
and paper color as native `st.plotly_chart` in separate light and dark app configurations.
Typography differs when the host family is not registered as a chart font file.

On **2026-12-13**, Dash 4.5.2 followed the page's CSS color scheme and switched from light to
dark and back on the same canvas. [Dash CSS and JavaScript assets](https://dash.plotly.com/external-resources)

Panel 1.9.4 followed the `FastListTemplate` theme, and marimo 0.26.1 followed its configured
display theme. Both drew the requested mode with Chromium's preference set to the opposite
mode. The marimo widget uses the host's foreground and background colors for the chart
labels and paper. The local apps used Python 3.12.16, anywidget 0.11.0 and Chromium with software WebGL2.
[Panel template themes](https://panel.holoviz.org/en/docs/latest/how_to/templates/template_theme.html),
[marimo display configuration](https://docs.marimo.io/guides/configuration/)

The Linux VS Code 1.149.0 desktop replay switched the open notebook from Light Modern to Dark
Modern on the same canvas. It used Python extension 2026.10.0, Jupyter extension 2025.9.1, and
notebook renderer 1.3.0.

| Host             | Light                                                        | Dark                                                       |
| ---------------- | ------------------------------------------------------------ | ---------------------------------------------------------- |
| JupyterLab 4.6.7 | [Light screenshot](/python/theme-check/jupyterlab-light.png) | [Dark screenshot](/python/theme-check/jupyterlab-dark.png) |
| Notebook 7.6.6   | [Light screenshot](/python/theme-check/notebook-7-light.png) | [Dark screenshot](/python/theme-check/notebook-7-dark.png) |
| Streamlit 1.68.0 | [Light screenshot](/python/theme-check/streamlit-light.png)  | [Dark screenshot](/python/theme-check/streamlit-dark.png)  |
| Dash 4.5.2       | [Light screenshot](/python/theme-check/dash-light.png)       | [Dark screenshot](/python/theme-check/dash-dark.png)       |
| Panel 1.9.4      | [Light screenshot](/python/theme-check/panel-light.png)      | [Dark screenshot](/python/theme-check/panel-dark.png)      |
| marimo 0.26.1    | [Light screenshot](/python/theme-check/marimo-light.png)     | [Dark screenshot](/python/theme-check/marimo-dark.png)     |
| VS Code 1.149.0  | [Light screenshot](/python/theme-check/vscode-light.png)     | [Dark screenshot](/python/theme-check/vscode-dark.png)     |

## Exact test environment

- macOS 26.6.2 on Apple silicon; Chromium 153.0.8010.12 through Playwright, with software WebGL2.
- Python 3.14.8, ipykernel 7.4.0 and locally built `holochart-py` 0.0.0.
- anywidget 0.11.0 and ipywidgets 8.1.9.
- Plotly 7.1.0, pandas 3.0.6 and NumPy 2.5.3 for the examples that need them.

Python 3.10+ is the package's declared requirement; these checks exercised Python 3.14.8.
On **2026-12-07**, the first-chart and widget-controls notebooks also passed in both hosts on
Linux with Python 3.12.16 and Chromium 153.0.8010.12 using software WebGL2. CI runs those two
live checks on 3.12 and the full 38-artifact suite on 3.14. The data in the learning notebooks is
local and deterministic. The bridge bundles
its runtime and default fonts; unavailable Unicode glyphs may still require a fallback download.

The [verified dependency pins](/notebooks/requirements-verified.txt) reproduce the
Python libraries used here. Install the development bridge separately using the source setup;
these pins do not install a published bridge package or select your Python interpreter.
Repository evidence in `docs/site/wave3/notebooks/README.md` records the exact source hashes, expected output counts and real-host runs.

## Choose a host

**Use local JupyterLab or Notebook for the verified learning path.** The
[14 notebook downloads](/python/notebooks/) and
[source installation](/getting-started/installation#python-and-jupyter-from-source)
remain available independently of hosted services. There are no hosted launcher buttons yet.
The following evaluation was updated on **2026-12-07**. An unverified host may be viable, but
its documented widget support is not a Holochart rendering result.

<div class="hc-table-scroll hc-environment-table hc-environment-table--comparison" role="region" aria-label="Notebook environment setup comparison" tabindex="0">

| Environment                 | Widget manager / frontend                                                          | Graphics                                                                           | Package and notebook availability                                                                                | Data access                                                                    | Startup evidence                                                      |
| --------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Local JupyterLab / Notebook | Actual managers verified with all 38 artifacts.                                    | WebGL2 verified in the browser version above.                                      | Development wheel installed; downloads and tested pins available.                                                | All learning data is included in the cells.                                    | No startup-time benchmark recorded.                                   |
| VS Code desktop             | Holochart smoke check passed with the Python and Jupyter extensions.               | WebGL2 in the editor webview verified on Linux.                                    | Install the bridge in the selected local kernel; open a downloaded notebook.                                     | Included data works without a remote dataset account.                          | Not measured.                                                         |
| Colab                       | Custom widget manager setup needed; exact anywidget/bridge combination unverified. | Browser output must provide WebGL2; remote runtime GPU is a separate resource.     | Not on PyPI; a source install needs the Node/pnpm build, and a manually supplied built wheel would need testing. | Included data needs no Drive mount; runtime files are temporary.               | Not measured; no remote session started.                              |
| Binder                      | Pinned Jupyter/anywidget setup is a candidate, not a verified Binder image.        | Client browser must provide WebGL2; server Python execution does not establish it. | Public immutable notebook revision plus bridge wheel or complete build inputs required.                          | Included data avoids credentials; save work before the temporary session ends. | Not measured; image build, pull and server start are separate stages. |

</div>

Holochart's Python widget sends synchronized figures to its bundled JavaScript renderer.
Rendering happens in the output frontend. **Inference from the bridge implementation:** enabling
a Colab Python GPU or installing a package on a Binder server cannot repair missing WebGL2 in
the client frontend. The bridge bundles its chart runtime; the host must still load anywidget's
frontend and connect widget messages to the kernel.

## VS Code: desktop smoke check passed

VS Code's Jupyter extension supports notebook execution and kernel selection. Restricted Mode
prevents execution and rich output; review a downloaded notebook's code before deciding whether
to trust its workspace. [VS Code notebook documentation](https://code.visualstudio.com/docs/datascience/jupyter-notebooks).

For an editor check, first complete the local source installation, then:

1. Open the downloaded [first-chart notebook](/python/notebooks/) in VS Code desktop.
2. Choose **Select Kernel** and the Python environment where the development bridge is installed.
3. In a temporary code cell, run `import sys, holochart; print(sys.executable, holochart.__file__)`.
   Check that both paths belong to that environment, then restart the kernel and run all cells.
4. Check for three rendered charts, rather than only completed Python cells or widget MIME output.
5. Run [widget controls](/python/widgets): change Multiplier and confirm the chart
   updates; rerun the creation cell and check that only one control/chart view remains.

<NotebookLinks slug="first-chart" source-page />
<NotebookLinks slug="widget-controls" source-page />

Microsoft's widget documentation describes frontend script discovery and permitted CDN sources.
If the editor reports missing widget scripts, inspect its Jupyter output and the exact extension
version before changing script settings; a working local kernel alone does not prove frontend
loading. [VS Code widget architecture](https://github.com/microsoft/vscode-jupyter/wiki/Component:-IPyWidgets).

The Linux run used VS Code **1.149.0**, Python extension **2026.10.0**, Jupyter extension
**2025.9.1**, notebook renderer **1.3.0**, Python **3.14.10** and anywidget **0.11.0**.
The small smoke notebook verified a live chart, click event, in-place restyle and rerun. It did
not cover the full learning catalog, Remote/SSH, or the browser edition of VS Code.

## Colab: candidate setup, no verified launcher

Colab's own implementation exposes `output.enable_custom_widget_manager()` for custom widgets.
The candidate setup cell below has **not** been tested with Holochart in Colab.
[Colab custom widget implementation](https://github.com/googlecolab/colabtools/blob/main/google/colab/output/_widgets.py).

```python
# Colab-only candidate; run after installing a separately supplied development wheel.
from google.colab import output
output.enable_custom_widget_manager()
```

Colab can open uploaded notebooks, but each runtime still needs its packages installed. Runtime
files and availability are temporary, and sharing a notebook does not share its installed
environment. [Colab FAQ](https://research.google.com/colaboratory/faq.html).

Our current bridge is not on PyPI. Its source is in the public repository, and installing from
it needs the Node/pnpm build first. A GitHub launch badge would therefore imply an install path
that has not been established in Colab. A future check must provide a built wheel with a
recorded hash, record Colab's actual Python/library versions, enable the manager, and verify
initial render, updates and rerun cleanup.
The local pins include Jupyter host packages; they are **not a tested replacement for Colab's
managed runtime**. The 2026-12-07 signed-out check ended at sign-in. Run the smoke notebook in
a signed-in session with the development wheel to complete the managed-runtime check.

## JupyterLite: custom Pyodide site passed

The Linux browser check used JupyterLite **0.8.8**, `jupyterlite-pyodide-kernel` **0.8.7**,
WebAssembly Python **3.14.2** and Chromium **153.0.8010.12**. The site bundled the anywidget
and ipywidgets frontend extensions and indexed the development wheel for `piplite`. A stock
JupyterLite deployment does not necessarily have those extensions or the bridge wheel.
Generate static PNGs in a native kernel before using them in the browser; JupyterLite cannot
start the headless exporter. [Reproduce the host checks](https://github.com/holochart/holochart/tree/main/examples/notebooks/host-check).

## Binder: artifact and image verification pending

Binder builds an environment from a public repository containing notebooks and environment
configuration. A launcher needs an actual public revision containing both the intended notebook
and reproducible package inputs. [Binder setup requirements](https://mybinder.readthedocs.io/en/latest/introduction.html).

The candidate image would pin Python and the notebook libraries, install a versioned bridge wheel
with its bundled renderer, and select JupyterLab. Building the bridge from source instead would
also require the documented Node/pnpm workspace build inputs. Neither image has been built or
tested remotely. The checked local Python pins do not by themselves supply a bridge artifact.

Binder startup includes image build, image pull and session creation; cache state affects which
stages run. Sessions are temporary. No Holochart cold or warm launch duration has been measured.
[Binder startup and session guidance](https://mybinder.readthedocs.io/en/latest/about/user-guidelines.html#performance-and-speed).

Before enabling a launcher, test its exact immutable revision from a fresh session, verify its
intended notebook and chart, repeat the run with the pinned setup, and record cold/warm startup
conditions separately. Until then, use the downloadable notebooks locally.

## Notebook startup issue observed

Notebook 7.6.3 logs a startup exception about reading `schema` from its own core module. The
same exception occurs in an empty notebook with no Holochart imports. It did not prevent the
tested charts or slider from rendering and updating. The evidence records it as a host warning;
JupyterLab did not emit it. This distinguishes chart verification from the health of the whole
notebook application.

## Try a verified learning path

[Start with your first chart](/getting-started/python-jupyter),
[download a learning notebook](/python/notebooks/), or
[check a missing output](/python/troubleshooting).

An active widget manager and WebGL2 are required. The bridge is not on PyPI yet, so you install
it from a clone of the repository; [source installation](/getting-started/installation#python-and-jupyter-from-source)
explains the environment and kernel selection.

<style>
.vp-doc .hc-environment-table {
  width: 100%;
  min-width: 0;
  margin: 16px 0;
}
.vp-doc .hc-environment-table > table {
  display: table;
  width: 100%;
  min-width: 720px;
  margin: 0;
  overflow: visible;
}
.vp-doc .hc-environment-table--comparison > table {
  min-width: 1200px;
}
.hc-environment-table:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 3px;
}
</style>
