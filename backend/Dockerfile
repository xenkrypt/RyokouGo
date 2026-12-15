# Build from the repo root, because the packages are npm workspaces:
#   docker build -f backend/Dockerfile -t ryokougo-backend .

FROM node:20-alpine AS build
WORKDIR /app
# All three package files are needed so that package-lock.json matches.
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci
COPY tsconfig.base.json ./
COPY shared shared
COPY backend backend
RUN npm run build -w shared && npm run build -w backend

FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev -w shared -w backend
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/backend/dist backend/dist

# A container has to listen on all addresses to be reachable.
ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000
USER node
# Settings such as DATABASE_URL are passed in as environment variables.
CMD ["node", "backend/dist/server.js"]
