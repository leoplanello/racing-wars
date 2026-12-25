# Racing Wars em producao: servidor Node (arquivos estaticos + relay WebSocket das salas).
# Os mapas SRB2Kart (public/tracks/srb2kart) sao locais e ficam fora da imagem (.dockerignore).
# Etapa 1: versao compativel para TVs e navegadores antigos (tools/legacy.js precisa do esbuild, que e devDependency)
FROM node:26.12.1-alpine AS legacy
WORKDIR /b
COPY package.json package-lock.json ./
RUN npm ci
COPY public ./public
COPY shared ./shared
COPY sim ./sim
COPY tools/legacy.js ./tools/legacy.js
RUN node tools/legacy.js

FROM node:26.12.1-alpine

ENV NODE_ENV=production PORT=3000
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server ./server
COPY shared ./shared
COPY sim ./sim
COPY public ./public
COPY tools/page.js ./tools/page.js
COPY --from=legacy /b/public/host/legacy.js /b/public/host/legacy.css ./public/host/
COPY --from=legacy /b/public/pad/legacy.js /b/public/pad/legacy.css /b/public/pad/phone3d.js ./public/pad/

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:3000/ || exit 1
CMD ["node", "server/index.js"]
