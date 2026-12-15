import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/lambda-dist/',
    '**/node_modules/',
    '**/coverage/',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
);
