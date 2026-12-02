// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// apply_patch normalises new files to LF on this host. Scope this mechanical
// BOM/CRLF formatting step to the new phase-A files; never rewrite other work.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = ['advisor-domain.ts', 'advisor-exact.ts', 'advisor-operators.ts', 'advisor-tools.ts', 'advisor-outbound.ts', 'advisor-executor.ts',
  'advisor-attestation.ts', 'advisor-routing.ts', 'advisor-provider.ts', 'advisor-vault.ts', 'advisor-snapshot.ts', 'advisor-persistence.ts', 'advisor-service.ts']
  .map(name => `web/src/${name}`)
  .concat(['web/tests/advisor-operators.test.mjs', 'web/tests/advisor-outbound.test.mjs', 'web/tests/advisor-executor.test.mjs',
    'web/tests/advisor-provider.test.mjs', 'web/tests/advisor-service.test.mjs', 'web/tests/fixtures/advisor.mjs', 'web/tests/fixtures/advisor-provider.mjs', 'scripts/format-advisor-sources.mjs']);
let changed = 0;
for (const relative of files) {
  const file = path.join(root, relative), before = readFileSync(file);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(before);
  const after = Buffer.from(`\uFEFF${text.replace(/^\uFEFF/u, '').replace(/\r?\n/g, '\r\n')}`, 'utf8');
  if (before.equals(after)) continue;
  changed++;
  if (process.argv.includes('--write')) writeFileSync(file, after);
}
if (changed && !process.argv.includes('--write')) throw new Error('Phase-A sources require UTF-8 BOM and CRLF; run this formatter with --write.');
console.log(`Advisor source encoding checked: ${files.length} files; ${changed} formatted.`);
