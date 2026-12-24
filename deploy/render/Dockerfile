# Keep this tag in sync with packages/export/package.json's pinned Playwright version.
FROM mcr.microsoft.com/playwright:v1.65.1-noble AS build
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 TURBO_TELEMETRY_DISABLED=1
COPY . .
# The image's Node has no Corepack. Install the pnpm that package.json pins.
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
    && pnpm install --frozen-lockfile --filter . --filter '@mk7s/holochart-export...' \
    && pnpm exec turbo run build --filter=@mk7s/holochart
# Keep what the server needs: production dependencies, hoisted because the packages' sources import
# their peer dependency three, and the bundle without source maps and precompressed copies.
RUN rm -rf .turbo packages/*/.turbo node_modules packages/*/node_modules \
    && pnpm install --prod --shamefully-hoist --offline --frozen-lockfile \
      --filter '@mk7s/holochart-export...' \
    && find packages/*/dist \( -name '*.map' -o -name '*.br' -o -name '*.gz' \) -delete \
    && mkdir /browsers && cp -r /ms-playwright/chromium_headless_shell-* /browsers/

# The Playwright image also holds Firefox, WebKit and a headed Chromium. Start from the Ubuntu
# release it is built on instead, and take only Node.js and the headless Chromium from it.
FROM ubuntu:24.04
ENV NODE_ENV=production PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# libatomic1 is for Node.js. The rest is what Playwright's `install-deps chromium` installs, without
# Xvfb and the X11 fonts: the libraries Chromium links to, then fonts for text outside the built-in
# ones.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      ca-certificates libatomic1 \
      libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 \
      libcairo2 libcups2t64 libdbus-1-3 libdrm2 libgbm1 libglib2.0-0t64 libnspr4 libnss3 \
      libpango-1.0-0 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 \
      libxkbcommon0 libxrandr2 \
      fontconfig fonts-freefont-ttf fonts-ipafont-gothic fonts-liberation \
      fonts-noto-color-emoji fonts-tlwg-loma-otf fonts-unifont fonts-wqy-zenhei \
    && rm -rf /var/lib/apt/lists/* \
    # The same user ID as in the Playwright image, which owns the files in existing volumes.
    && useradd --uid 1001 --create-home pwuser \
    && install --directory --owner pwuser --group pwuser --mode 700 /data
WORKDIR /app
COPY --from=build /usr/bin/node /usr/local/bin/node
COPY --from=build /browsers /ms-playwright
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/deploy ./deploy
USER pwuser
EXPOSE 5193
ENTRYPOINT ["node", "--conditions=source", "deploy/sharing/server.ts", "--store", "/data", "--render"]
CMD ["--listen", "0.0.0.0", "--self-hosted"]
