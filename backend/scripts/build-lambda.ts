import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { zipSync } from 'fflate';

const outDir = 'lambda-dist';
const bundle = `${outDir}/index.mjs`;

mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: ['src/lambda.ts'],
  outfile: bundle,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  // The Node 20 Lambda runtime already has the AWS SDK. pg-native is an
  // optional extra of pg that is not used.
  external: ['@aws-sdk/*', 'pg-native'],
  // Some bundled packages use require(), which an ES module does not have.
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: 'warning',
});

const zip = zipSync({ 'index.mjs': readFileSync(bundle) }, { level: 9 });
writeFileSync(`${outDir}/lambda.zip`, zip);

const kilobytes = (path: string): number =>
  Math.round(statSync(path).size / 1024);
console.log(`${bundle}: ${kilobytes(bundle)} KB`);
console.log(`${outDir}/lambda.zip: ${kilobytes(`${outDir}/lambda.zip`)} KB`);
console.log('Lambda handler name: index.handler');
