# Keep this tag in sync with packages/export/package.json's pinned Playwright version.
FROM mcr.microsoft.com/playwright:v1.65.1-noble AS build
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 TURBO_TELEMETRY_DISABLED=1
COPY . .
# The image's Node has no Corepack. Install the pnpm that package.json pins.
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
    && pnpm install --frozen-lockfile --filter . --filter '@mk7s/holochart-export...' \
    && pnpm exec turbo run build --filter=@mk7s/holochart \
    && rm -rf .turbo packages/*/.turbo

FROM mcr.microsoft.com/playwright:v1.65.1-noble
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/deploy ./deploy
RUN mkdir /data && chown pwuser:pwuser /data && chmod 700 /data
USER pwuser
EXPOSE 5193
ENTRYPOINT ["node", "--conditions=source", "deploy/sharing/server.ts", "--store", "/data", "--render"]
CMD ["--listen", "0.0.0.0", "--self-hosted"]
