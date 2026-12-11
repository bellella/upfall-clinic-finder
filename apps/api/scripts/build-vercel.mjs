// Vercel Build Output API(v3)로 API 함수를 만든다.
// nest build 결과(dist)를 esbuild로 한 파일에 묶어 워크스페이스 패키지(@upfall/core)까지 포함시킨다.
// 결과: apps/api/.vercel/output/{config.json, functions/index.func/}
import { build } from 'esbuild';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.vercel/output');
const fn = path.join(out, 'functions/index.func');

await rm(out, { recursive: true, force: true });
await mkdir(fn, { recursive: true });

await build({
  entryPoints: [path.join(root, 'dist/serverless.js')],
  outfile: path.join(fn, 'index.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: true,
  // Nest가 선택적으로 require하는 패키지(설치하지 않음). 없으면 Nest가 건너뛴다.
  external: [
    '@nestjs/microservices',
    '@nestjs/microservices/*',
    '@nestjs/websockets',
    '@nestjs/websockets/*',
    'class-validator',
    'class-transformer',
    'class-transformer/*',
  ],
  // CJS 의존성(express 등)의 require()를 ESM 번들에서 쓰기 위한 shim
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'warning',
});

await writeFile(
  path.join(fn, '.vc-config.json'),
  JSON.stringify(
    { runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 10 },
    null,
    2,
  ),
);
await writeFile(path.join(fn, 'package.json'), JSON.stringify({ type: 'module' }));
await writeFile(
  path.join(out, 'config.json'),
  JSON.stringify({ version: 3, routes: [{ src: '/(.*)', dest: '/index' }] }, null, 2),
);
console.log('Vercel output written to', path.relative(process.cwd(), out));
