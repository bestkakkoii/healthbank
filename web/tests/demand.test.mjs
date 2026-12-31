// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { cancelOnActivity, neededSource } from '../src/auto-sync.ts';
import { acquireHealthData } from '../src/data-acquisition.ts';
import { emptyHealthData } from '../src/health-data.ts';

test('overview, analysis and settings need no source; data needs only stale medicine', async () => {
  const now = Date.now();
  for (const view of ['overview','comparison','trends','settings']) assert.equal(neededSource(view,'',now),'');
  assert.equal(neededSource('data',new Date(now).toISOString(),now),'');
  const calls = [];
  const result = await acquireHealthData({
    categories:[neededSource('data','',now)],snapshot:emptyHealthData(),mode:'refresh',listsOnly:true,
    query:{from:'',to:''},signal:new AbortController().signal,
    fetchReport:async (category,ref) => {
      calls.push([category,ref]);
      return {category,entries:[{detail_id:'a'.repeat(48)}]};
    },
    onUpdate(){},onProgress(){},classifyFailure:assert.fail,
  });
  assert.deepEqual(calls,[['medicine','']]);
  assert.equal(result.snapshot.states.medicine.status,'ready');
});
test('quiet request stops on input, hiding, offline or session cancellation',()=>{
  for(const type of ['pointerdown','keydown','visibilitychange','offline','pagehide']){
    const c=new AbortController(),target=new EventTarget();
    cancelOnActivity(target,c);
    target.dispatchEvent(new Event(type));
    assert.ok(c.signal.aborted);
  }
});

test('rapid appearance edits use the previous acknowledgement and never cross a session', async () => {
  const { appearanceWriter } = await import('../src/auto-sync.ts');
  const enqueue = appearanceWriter();
  const start = {revision: 1, theme:'system',font_scale:1};
  const writes = [];
  const save = async value => { writes.push(value); return {...value, revision:value.revision + 1}; };
  await Promise.all([{theme:'light'},{font_scale:2},{theme:'dark'}].map(patch => enqueue(1,start,patch,()=>true,save)));
  assert.deepEqual(writes.map(x=>x.revision),[1,2,3]);
  assert.deepEqual(writes[2],{revision:3,theme:'dark',font_scale:2});
  await enqueue(2,start,{theme:'dark'},()=>true,save);
  assert.equal(writes[3].font_scale,1);
  await enqueue(2,start,{theme:'light'},()=>false,save);
  assert.equal(writes.length,4);
});
