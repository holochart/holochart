# The learning notebooks in JupyterLab, for mybinder.org (which looks for this file) or any Docker:
#   docker build -f .binder/Dockerfile -t holochart-binder .
#   docker run --rm -p 8888:8888 holochart-binder
# holochart-py is built from this revision, so the image needs no published package.
FROM node:22-trixie-slim AS assets
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 TURBO_TELEMETRY_DISABLED=1
COPY . .
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
    && pnpm install --frozen-lockfile --filter . --filter '@mk7s/holochart...' \
    && pnpm exec turbo run build --filter=@mk7s/holochart

FROM python:3.14-slim-trixie AS wheel
WORKDIR /app
COPY --from=assets /app/packages/holochart ./packages/holochart
COPY --from=assets /app/packages/holochart-py ./packages/holochart-py
RUN pip install --no-cache-dir --require-hashes --only-binary=:all: \
      -r packages/holochart-py/ci/release-build.txt \
    && python -m build --no-isolation --wheel --outdir /wheel packages/holochart-py

FROM python:3.14-slim-trixie
# Binder runs the image as this user, from its home folder.
ENV NB_USER=jovyan NB_UID=1000 HOME=/home/jovyan
RUN useradd --uid ${NB_UID} --create-home ${NB_USER}
COPY packages/holochart-py/ci/notebook.txt /tmp/notebook.txt
COPY --from=wheel /wheel /tmp/wheel
RUN pip install --no-cache-dir --require-hashes --only-binary=:all: -r /tmp/notebook.txt \
    && pip install --no-cache-dir --no-index --no-deps /tmp/wheel/*.whl \
    && rm -r /tmp/notebook.txt /tmp/wheel
WORKDIR ${HOME}
COPY --chown=1000:1000 examples/notebooks/*.ipynb ./
USER ${NB_USER}
EXPOSE 8888
CMD ["jupyter", "lab", "--ip=0.0.0.0", "--no-browser"]
