// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { runInNewContext } from 'node:vm';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web');
const out = path.join(root, 'internal/webui/dist');
const manifestName = 'frontend-build.json';
const digest = (value) => createHash('sha256').update(value).digest('hex');

function inputDigest() {
  const files = ['scripts/build-web.mjs', 'dependencies.lock.json', 'web/index.html',
    'web/package.json', 'web/package-lock.json', 'web/tsconfig.json'];
  function collect(directory) {
    for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true })) {
      const relative = `${directory}/${entry.name}`;
      if (entry.isSymbolicLink()) throw new Error(`Frontend build input must not be a symlink: ${relative}`);
      if (entry.isDirectory()) collect(relative);
      else if (entry.isFile()) files.push(relative);
    }
  }
  for (const directory of ['web/src', 'web/public', 'web/vendor']) collect(directory);
  return digest(files.sort().map(file => `${file}\0${digest(readFileSync(path.join(root, file)))}\n`).join(''));
}

function artifactDigests() {
  return readdirSync(out, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory())
    .map(entry => {
      if (!entry.isFile()) throw new Error(`Unexpected frontend artifact: ${entry.name}`);
      return path.relative(out, path.join(entry.parentPath, entry.name)).split(path.sep).join('/');
    })
    .filter(file => file !== manifestName).sort()
    .map(file => ({ file, sha256: digest(readFileSync(path.join(out, file))) }));
}

const tool = name => process.env[name.toUpperCase()] || path.join(root, '.tools/bin', name + (process.platform === 'win32' ? '.exe' : ''));
const target = '--target=esnext,safari27,ios27,chrome161,firefox162';

function checkWorker() {
  const handlers = new Map();
  runInNewContext(readFileSync(path.join(out, 'sw.js'), 'utf8'), {
    URL, location: { origin: 'https://example.test' },
    addEventListener: (name, handler) => handlers.set(name, handler),
  });
  for (const route of ['/api/session', '/api/reports/attachments/test', '/api/']) {
    handlers.get('fetch')({
      request: { method: 'GET', mode: 'navigate', url: 'https://example.test' + route },
      respondWith() { throw new Error('Worker intercepted ' + route); },
    });
  }
}

function verifyBuild() {
  const manifest = JSON.parse(readFileSync(path.join(out, manifestName), 'utf8'));
  const pinned = JSON.parse(readFileSync(path.join(root, 'dependencies.lock.json'), 'utf8'));
  if (manifest.schema_version !== 1 || manifest.input_sha256 !== inputDigest())
    throw new Error('Compiled frontend does not match its current source/dependency inputs. Rebuild before releasing.');
  if (manifest.node_version !== `v${pinned.build_runtime.node}`)
    throw new Error('Frontend was not built with the pinned Node.js runtime. Bootstrap the tools and rebuild.');
  if (JSON.stringify(manifest.artifacts) !== JSON.stringify(artifactDigests()))
    throw new Error('Compiled frontend artifacts changed after the build. Rebuild before releasing.');
  console.log('Verified compiled frontend source and artifact hashes.');
}

function run(binary, args) {
  const result = spawnSync(binary, args, { cwd: web, stdio: 'inherit' });
  if (result.error) throw new Error('Cannot start build tool: ' + result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (process.argv.includes('--verify')) {
  verifyBuild();
} else {
  const inputsBeforeBuild = inputDigest();
  run(tool('tsc'), ['--project', 'tsconfig.json']);
  if (!process.argv.includes('--check')) {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    cpSync(path.join(web, 'public'), out, { recursive: true });
    const meta = path.join(out, 'build-meta.json');
    run(tool('esbuild'), [
      'src/main.tsx', '--bundle', '--minify', '--format=esm', '--splitting', target,
      '--supported:nesting=true', '--jsx=automatic', '--define:process.env.NODE_ENV="production"',
      '--legal-comments=linked', '--metafile=' + meta, '--outdir=' + out,
      '--entry-names=assets/[name]-[hash]', '--chunk-names=assets/chunk-[hash]',
      '--asset-names=assets/[name]-[hash]', '--loader:.svg=file', '--loader:.png=file', '--loader:.woff2=file',
    ]);
    const { outputs } = JSON.parse(readFileSync(meta, 'utf8'));
    rmSync(meta);
    const entry = Object.keys(outputs).find(key => outputs[key].entryPoint === 'src/main.tsx');
    const url = key => '/' + path.relative(out, path.resolve(web, key)).split(path.sep).join('/');
    const chunks = new Set();
    function visit(key) {
      for (const item of outputs[key].imports) {
        if (item.kind !== 'import-statement' || item.external || chunks.has(item.path)) continue;
        chunks.add(item.path);
        visit(item.path);
      }
    }
    visit(entry);
    const links = [`<link rel="stylesheet" href="${url(outputs[entry].cssBundle)}">`,
      ...Array.from(chunks, key => `<link rel="modulepreload" href="${url(key)}">`)];
    const source = readFileSync(path.join(web, 'index.html'), 'utf8');
    // JSX ignores indentation between elements. Hydration requires the same
    // DOM, including text nodes, in the static application root.
    const preview = source.slice(source.indexOf('<div id="root">'), source.indexOf('<noscript')).trim();
    const compact = preview.replace(/>\s+</g, '><');
    const welcome = readFileSync(path.join(web, 'src/views/WelcomeView.tsx'), 'utf8');
    for (const text of compact.matchAll(/>([^<]+)</g)) {
      if (!welcome.includes(text[1])) throw new Error('Welcome preview copy differs from React');
    }
    const html = source.replace(preview, () => compact).replace('</head>', links.join('\n    ') + '\n  </head>')
      .replace('src="/src/main.tsx"', `src="${url(entry)}"`);
    if (!html.includes(url(entry)) || !html.includes(links[0])) throw new Error('Missing HTML entry');
    writeFileSync(path.join(out, 'index.html'), html);
    const assets = artifactDigests();
    const precache = assets.filter(({ file }) => !file.endsWith('.LEGAL.txt')).map(({ file }) => '/' + file);
    if (precache.some(file => /^\/api(?:\/|$)/.test(file))) throw new Error('Reserved API path');
    run(tool('esbuild'), ['src/service-worker.ts', '--bundle', '--minify', target,
      '--define:PRECACHE=' + JSON.stringify(precache),
      '--define:REVISION=' + JSON.stringify(digest(inputsBeforeBuild + JSON.stringify(assets))),
      '--define:INDEX_INTEGRITY=' + JSON.stringify('sha256-' + createHash('sha256').update(html).digest('base64')),
      '--outfile=' + path.join(out, 'sw.js')]);
    checkWorker();
    for (const { file } of [...assets, { file: 'sw.js' }]) {
      if (!/\.(html|css|js|svg|json|webmanifest|txt)$/i.test(file)) continue;
      const name = path.join(out, file);
      const data = readFileSync(name);
      writeFileSync(name + '.br', brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }));
      writeFileSync(name + '.gz', gzipSync(data, { level: 9 }));
    }
    if (inputDigest() !== inputsBeforeBuild)
      throw new Error('Frontend source/dependency inputs changed during compilation. Rebuild before releasing.');
    writeFileSync(path.join(out, manifestName), JSON.stringify({
      schema_version: 1,
      input_sha256: inputsBeforeBuild,
      node_version: process.version,
      artifacts: artifactDigests(),
    }, null, 2) + '\n');
    console.log('Built embedded production frontend.');
  }
}
