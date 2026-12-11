// esbuild로 core 카탈로그를 묶어 실행하고 app/src/generated/catalog.json을 쓴다.
import { build } from '../../a11ychk/node_modules/esbuild/lib/main.js';
import { writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = `${here}.gen-catalog.mjs`;
await build({ entryPoints: [`${here}gen-catalog.entry.ts`], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const { catalog } = await import(out);
rmSync(out);
writeFileSync(`${here}../app/src/generated/catalog.json`, JSON.stringify(catalog, null, 2) + '\n');
console.log('rules:', Object.keys(catalog.rules).join(', '));
