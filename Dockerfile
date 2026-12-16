# CUBO — um único container: API em /api, site do cliente em / e painel em /admin.

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/site/package.json apps/site/
COPY apps/admin/package.json apps/admin/
COPY packages/core/package.json packages/core/
COPY packages/ui/package.json packages/ui/
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/site/package.json apps/site/
COPY apps/admin/package.json apps/admin/
COPY packages/core/package.json packages/core/
COPY packages/ui/package.json packages/ui/
RUN npm ci --omit=dev && npm cache clean --force
COPY packages/core packages/core
COPY apps/api apps/api
COPY --from=build /app/apps/site/dist apps/site/dist
COPY --from=build /app/apps/admin/dist apps/admin/dist
# Dados em JSON: monte um volume aqui para não perder tudo a cada deploy.
RUN mkdir -p /app/apps/api/data && chown -R node:node /app/apps/api/data
USER node
ENV PORT=3333
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Node direto como processo principal (sem npm no meio), para receber SIGTERM.
CMD ["node", "--import", "tsx", "apps/api/src/server.ts"]
