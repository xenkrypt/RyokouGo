.PHONY: install build lint test format clean db-up db-down migrate ingest data verify-data solve-demo travel-check dev dev-web start bench load-test lambda-build docker-build

install:
	npm install

build:
	npm run build

lint:
	npm run lint

# Backend and frontend import the built output of shared, so build first.
test: build
	npm run test

format:
	npm run format

clean:
	rm -rf node_modules shared/dist backend/dist frontend/dist

db-up:
	docker compose up -d --wait

db-down:
	docker compose down

migrate:
	npm run migrate -w backend

ingest:
	npm run ingest -w backend

data: db-up migrate ingest

verify-data:
	npm run verify-data -w backend

solve-demo:
	npm run solve-demo -w backend

travel-check:
	npm run travel-check -w backend

dev:
	npm run dev -w backend

# Run this and make dev in two terminals.
dev-web:
	npm run dev -w frontend

# Runs the compiled server, so it builds first.
start: build
	npm run start -w backend

bench:
	npm run bench -w backend

load-test:
	npm run load-test -w backend

# Bundles the backend into backend/lambda-dist/lambda.zip for AWS Lambda.
lambda-build:
	npm run build -w shared
	npm run lambda-build -w backend

# Builds the backend image. The build context is the repo root.
docker-build:
	docker build -f backend/Dockerfile -t ryokougo-backend .
