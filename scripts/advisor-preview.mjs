// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Build the 健康問答 UI review harness (synthetic data only) into a standalone
// folder, and optionally serve it on loopback. It is never part of the embedded
// production frontend. Usage:
//   node scripts/advisor-preview.mjs [--out <dir>] [--serve] [--port 4317]
// ESBUILD may point at a pinned esbuild binary for this host.
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web');
const option = (name, fallback) => { const index = process.argv.indexOf(name); return index >= 0 ? process.argv[index + 1] ?? fallback : fallback; };
const out = path.resolve(option('--out', path.join(root, '.tools/advisor-preview')));

function run(binary, args) {
  const result = spawnSync(binary, args, { cwd: web, stdio: 'inherit' });
  if (result.error) throw new Error('Cannot start build tool: ' + result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
run(process.env.ESBUILD || path.join(root, '.tools/bin/esbuild'), [
  'src/advisor-ui/preview.tsx', '--bundle', '--format=esm', '--target=es2022,safari16.4', '--jsx=automatic',
  '--define:process.env.NODE_ENV="development"', '--outfile=' + path.join(out, 'preview.js'),
]);
run(process.execPath, [path.join(web, 'node_modules/@tailwindcss/cli/dist/index.mjs'), '-i', 'src/styles/tailwind.css', '-o', path.join(out, 'tailwind.css')]);
// Same cascade-layer order as the production page (see scripts/build-web.mjs).
writeFileSync(path.join(out, 'index.html'), `<!doctype html>
<html lang="zh-Hant-TW">
  <head>
    <style data-healthbank-layer-order>@layer theme, base, antd, components, utilities;</style>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <title>健康問答 UI 預覽（合成資料）· bestkakkoii llc.</title>
  </head>
  <body>
    <div id="root"></div>
    <link rel="stylesheet" href="/tailwind.css"><link rel="stylesheet" href="/preview.css"><script type="module" src="/preview.js"></script>
  </body>
</html>
`);
console.log(`Built advisor UI preview in ${out}`);

if (process.argv.includes('--serve')) {
  const port = Number(option('--port', '4317'));
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
  const files = new Map(['index.html', 'preview.js', 'preview.css', 'tailwind.css'].map(name => [`/${name}`, name]));
  createServer((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    const name = pathname === '/' ? 'index.html' : files.get(pathname);
    if (!name) { response.writeHead(404).end(); return; }
    response.writeHead(200, {
      'Content-Type': types[path.extname(name)], 'Cache-Control': 'no-store',
      // Mirrors the product's no-external-resource rule so a stray remote load fails visibly.
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'",
    });
    response.end(readFileSync(path.join(out, name)));
  }).listen(port, '127.0.0.1', () => { console.log(`Serving http://127.0.0.1:${port}/`); });
}
