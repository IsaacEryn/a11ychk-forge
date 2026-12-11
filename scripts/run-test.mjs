// app/test/*.test.mjs를 esbuild로 묶어(JSON import 처리) node:test로 실행한다.
import { build } from '../../a11ychk/node_modules/esbuild/lib/main.js';
import { readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../app/', import.meta.url));
const files = readdirSync(`${root}test`).filter((f) => f.endsWith('.test.mjs'));
const outdir = `${root}test/.out`;
await build({ entryPoints: files.map((f) => `${root}test/${f}`), bundle: true, platform: 'node', format: 'esm', outdir, outExtension: { '.js': '.mjs' }, logLevel: 'error', external: ['node:*', '@forge/*'] });
const outs = readdirSync(outdir).map((f) => `${outdir}/${f}`);
const r = spawnSync(process.execPath, ['--test', ...outs], { stdio: 'inherit' });
rmSync(outdir, { recursive: true, force: true });
process.exit(r.status ?? 1);
