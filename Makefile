.PHONY: install build lint test format clean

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
