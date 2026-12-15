.PHONY: install build lint test format clean db-up db-down migrate ingest data verify-data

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
