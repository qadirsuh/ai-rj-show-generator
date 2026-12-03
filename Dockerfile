# Awaaz.fm on Cloud Run: build the React app + server bundle, then run with production deps only.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# Songs and ads are served from dist/ (copied from public/ by Vite)
EXPOSE 8080
CMD ["node", "dist/server.cjs"]
