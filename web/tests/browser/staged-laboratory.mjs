// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';

// Use the same session and revision for both halves of each synthetic read.
// Keep the explicit date query available to the scenario after acknowledgement.
export async function stagedLaboratory(target, guard, owner, commit) {
  const pending = new Map();
  let serial = 0;
  await target.route('**/api/reports?*', guard(async route => {
    const request = route.request(), url = new URL(request.url());
    const token = owner(), stage = (++serial).toString(16).padStart(64, '0');
    assert.equal(request.method(), 'GET');
    assert.ok(request.headers()['x-csrf-token'] === token);
    assert.equal(url.searchParams.get('stage'), '1');
    assert.match(url.searchParams.get('revision') ?? '', /^[0-9]+$/);
    pending.set(stage, { url, token });
    await route.fulfill({ json: { stage, session_token: token } });
  }));
  await target.route('**/api/reports/commit?*', guard(async route => {
    const request = route.request(), stage = request.headers()['x-report-stage'];
    const read = pending.get(stage);
    assert.equal(request.method(), 'POST');
    assert.ok(read && read.token === owner() && request.headers()['x-csrf-token'] === read.token);
    assert.equal(new URL(request.url()).searchParams.get('revision'), read.url.searchParams.get('revision'));
    pending.delete(stage);
    await commit(route, read.url);
  }));
}
