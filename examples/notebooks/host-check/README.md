# Python notebook host checks

Use [smoke.ipynb](./smoke.ipynb) for a small live check. Run the setup and chart cells, click a
bar, then run the event cell. It should print `HOLOCHART_HOST_OK` on its own line and change
the bar color. Rerun the chart cell and confirm there is exactly one chart in the output.

Use [static-preview.ipynb](./static-preview.ipynb) to check a saved notebook. It has both PNG
and widget MIME data in the same output, with no saved widget state. This allows a static
reader to show the image without running the notebook.

```sh
jupyter nbconvert --to html examples/notebooks/host-check/static-preview.ipynb
```

## Results on 2026-12-07

| Host                    | Environment                                                                                                                      | Result                                                                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JupyterLab and Notebook | Linux, Python 3.12.16, JupyterLab 4.6.4, Notebook 7.6.3, Chromium 153.0.8010.12 with software WebGL2                             | Three first-chart views rendered. The widget-controls slider redrew its existing chart and rerunning the cell left one view. The known Notebook startup warning remained non-blocking. |
| VS Code desktop         | Linux, VS Code 1.149.0, Python extension 2026.10.0, Jupyter extension 2025.9.1, notebook renderer 1.3.0, Python 3.14.10          | Chart rendered in the webview, a click reached Python, the restyle changed the bar color, and a rerun replaced rather than duplicated the canvas.                                      |
| JupyterLite             | Linux, JupyterLite 0.8.8, Pyodide kernel plugin 0.8.7, Python 3.14.2 in WebAssembly, Chromium 153.0.8010.12 with software WebGL2 | Live smoke check passed with both required frontend extensions and the local wheel. No native export inside the WASM kernel.                                                           |
| Colab                   | Signed-out hosted frontend                                                                                                       | Sign-in required to test the managed runtime. No Holochart chart or kernel execution verified there.                                                                                   |
| nbconvert               | nbconvert 7.17.2, Python 3.14.10                                                                                                 | Both widget and Plotly renderer outputs saved a PNG. HTML contained the PNG by default without widget state and with PNG-first priority when state was present.                        |

The live smoke runs used `holochart-py 0.1.0a0` and anywidget 0.11.0. These results do not cover
every desktop OS, browser, GPU or VS Code extension version. GitHub's hosted viewer was not
tested against this unpublished example. GitHub documents a static HTML preview and recommends
checking it locally with nbconvert.
[GitHub notebook rendering documentation](https://docs.github.com/en/repositories/working-with-files/using-files/working-with-non-code-files#working-with-jupyter-notebook-files-on-github).

## Reproduce the live check

Build the development wheel from the repository root:

```sh
pnpm exec turbo run build --filter=@mk7s/holochart
python -m build --wheel packages/holochart-py
```

**VS Code desktop**. Install the Python and Jupyter extensions, install the development wheel
in a Python environment with `ipykernel`, and select that environment as the notebook kernel.
Open the fixture as a Jupyter Notebook, not as JSON. Check that the editor's webview has WebGL2
and that the Jupyter extension can load the widget frontend.

**Colab**. Sign in and upload the smoke notebook and the development wheel to the runtime.
Install the wheel in the runtime with `%pip install /content/<wheel filename>` and enable the
custom widget manager (`from google.colab import output` then
`output.enable_custom_widget_manager()`). Run the smoke check in the actual hosted notebook.
A server GPU is not necessary. WebGL2 must be available in the browser output. If testing
the static fixture separately, keep saved cell outputs enabled in the notebook settings.

**JupyterLite**. Build a local site with the widget extensions and development wheel. These
commands start in the repository root and use a disposable build directory:

```sh
checkout_root=$PWD
lite_root=$(mktemp -d)
python -m venv "$lite_root/venv"
"$lite_root/venv/bin/python" -m pip install jupyterlite-core==0.8.8 jupyterlite-pyodide-kernel==0.8.7 \
  jupyter-server anywidget==0.11.0 jupyterlab-widgets==3.0.17
(cd "$lite_root" && PATH="$lite_root/venv/bin:$PATH" jupyter lite build --output-dir=site \
  --contents="$checkout_root/examples/notebooks/host-check/smoke.ipynb" \
  --piplite-wheels="$checkout_root/packages/holochart-py/dist")
python -m http.server 8896 --bind 127.0.0.1 --directory "$lite_root/site"
```

From another terminal at the repository root, run:

```sh
pnpm exec playwright install chromium
node apps/docs/scripts/notebook-lite-check.mjs
```
