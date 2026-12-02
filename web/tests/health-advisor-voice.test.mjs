// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Voice input state logic with a mocked SpeechRecognition: on-device preference,
// explanation before the first permission prompt, and never sending by itself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { joinTranscript, VoiceController } from '../src/advisor-ui/voice.ts';

const flush = () => new Promise(resolve => { setImmediate(resolve); });

function mockEnvironment({ availability, install = true, permission = 'prompt', throwOnStart = false } = {}) {
  const instances = [];
  const calls = { available: [], install: [] };
  class Recognition {
    lang = ''; interimResults = false; continuous = true; maxAlternatives = 5; processLocally = false;
    onresult = null; onerror = null; onend = null; started = false; stopped = false; aborted = false;
    constructor() { instances.push(this); }
    start() { if (throwOnStart) throw new Error('InvalidStateError'); this.started = true; }
    stop() { this.stopped = true; }
    abort() { this.aborted = true; }
    result(text, isFinal) { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] }); }
    fail(error) { this.onerror?.({ error }); this.onend?.(); }
    end() { this.onend?.(); }
  }
  if (availability !== undefined) {
    Recognition.available = async options => { calls.available.push(options); return availability; };
    Recognition.install = async options => { calls.install.push(options); return install; };
  }
  return { env: { Recognition, queryMicrophone: async () => permission }, instances, calls };
}

function harness(env) {
  const states = [], transcripts = [];
  const controller = new VoiceController(env, text => { transcripts.push(text); }, state => { states.push(state); });
  return { controller, states, transcripts };
}

test('without a recognizer the mic is unsupported and taps do nothing', async () => {
  const { controller, states } = harness({ Recognition: null });
  assert.deepEqual(controller.state, { kind: 'unsupported' });
  assert.equal(await controller.probe(), null);
  await controller.tap();
  assert.deepEqual(controller.state, { kind: 'unsupported' });
  assert.equal(states.length, 0);
});

test('probe prefers on-device recognition and asks with processLocally for zh-TW', async () => {
  for (const [availability, mode] of [['available', 'local'], ['downloadable', 'installable'], ['downloading', 'installable'], ['unavailable', 'cloud']]) {
    const { env, calls } = mockEnvironment({ availability });
    const { controller } = harness(env);
    assert.equal(await controller.probe(), mode, availability);
    assert.deepEqual(calls.available, [{ langs: ['zh-TW'], processLocally: true }]);
  }
  const { env } = mockEnvironment();
  assert.equal(await harness(env).controller.probe(), 'cloud', 'browsers without available() disclose cloud recognition');
});

test('the first tap explains before any recognizer starts; confirm listens on device', async () => {
  const { env, instances } = mockEnvironment({ availability: 'available' });
  const { controller } = harness(env);
  await controller.probe();
  await controller.tap();
  assert.deepEqual(controller.state, { kind: 'prompt', mode: 'local' });
  assert.equal(instances.length, 0, 'no permission prompt before the explanation');
  await controller.confirm();
  assert.equal(instances.length, 1);
  const [recognition] = instances;
  assert.equal(recognition.lang, 'zh-TW');
  assert.equal(recognition.interimResults, true);
  assert.equal(recognition.continuous, false);
  assert.equal(recognition.processLocally, true);
  assert.equal(recognition.started, true);
  assert.equal(controller.state.kind, 'listening');
});

test('interim then final text fills the box once and never submits', async () => {
  const { env, instances } = mockEnvironment({});
  const { controller, transcripts } = harness(env);
  await controller.tap();
  assert.deepEqual(controller.state, { kind: 'prompt', mode: 'cloud' });
  await controller.confirm();
  const [recognition] = instances;
  assert.equal(recognition.processLocally, false, 'cloud mode is disclosed, not forced local');
  recognition.result('我的 LDL', false);
  assert.deepEqual(controller.state, { kind: 'listening', mode: 'cloud', interim: '我的 LDL', final: '' });
  assert.deepEqual(transcripts, [], 'interim text is never inserted');
  recognition.result('我的 LDL 平均多少？', true);
  recognition.end();
  assert.deepEqual(transcripts, ['我的 LDL 平均多少？']);
  assert.deepEqual(controller.state, { kind: 'stopped', transcript: '我的 LDL 平均多少？' });
  // Later taps start again without repeating the explanation.
  controller.dismiss();
  await controller.tap();
  assert.equal(instances.length, 2);
  assert.equal(controller.state.kind, 'listening');
});

test('tapping while listening stops and keeps the recognised text', async () => {
  const { env, instances } = mockEnvironment({});
  const { controller } = harness(env);
  await controller.tap(); await controller.confirm();
  await controller.tap();
  assert.equal(instances[0].stopped, true);
  assert.equal(instances[0].aborted, false);
});

test('a blocked microphone shows re-enable guidance without starting', async () => {
  const { env, instances } = mockEnvironment({ permission: 'denied' });
  const { controller } = harness(env);
  await controller.tap(); await controller.confirm();
  assert.deepEqual(controller.state, { kind: 'error', code: 'denied' });
  assert.equal(instances.length, 0);
  const prompt = mockEnvironment({});
  const second = harness(prompt.env);
  await second.controller.tap(); await second.controller.confirm();
  prompt.instances[0].fail('not-allowed');
  assert.deepEqual(second.controller.state, { kind: 'error', code: 'denied' });
});

test('an unavailable on-device engine is reported, not silently sent to the cloud', async () => {
  const { env, instances } = mockEnvironment({ availability: 'available' });
  const { controller, transcripts } = harness(env);
  await controller.tap(); await controller.confirm();
  instances[0].fail('service-not-allowed');
  assert.deepEqual(controller.state, { kind: 'error', code: 'local-unavailable' });
  assert.deepEqual(transcripts, []);
  const cloud = mockEnvironment({});
  const other = harness(cloud.env);
  await other.controller.tap(); await other.controller.confirm();
  cloud.instances[0].fail('service-not-allowed');
  assert.deepEqual(other.controller.state, { kind: 'error', code: 'service' });
});

test('install runs from the confirm tap; a failed install asks again with the cloud disclosure', async () => {
  const ok = mockEnvironment({ availability: 'downloadable' });
  const first = harness(ok.env);
  await first.controller.tap();
  assert.deepEqual(first.controller.state, { kind: 'prompt', mode: 'installable' });
  const confirming = first.controller.confirm();
  assert.deepEqual(first.controller.state, { kind: 'preparing' }, 'install starts synchronously inside the tap');
  assert.equal(ok.calls.install.length, 1);
  await confirming;
  assert.equal(ok.instances[0].processLocally, true);

  const failing = mockEnvironment({ availability: 'downloadable', install: false });
  const second = harness(failing.env);
  await second.controller.tap(); await second.controller.confirm();
  assert.deepEqual(second.controller.state, { kind: 'prompt', mode: 'cloud' });
  assert.equal(failing.instances.length, 0);
});

test('cancel aborts and ignores late events from the old session', async () => {
  const { env, instances } = mockEnvironment({});
  const { controller, transcripts } = harness(env);
  await controller.tap(); await controller.confirm();
  controller.cancel();
  assert.equal(instances[0].aborted, true);
  instances[0].result('太晚的文字', true);
  instances[0].fail('aborted');
  await flush();
  assert.deepEqual(transcripts, []);
  assert.deepEqual(controller.state, { kind: 'idle', mode: 'cloud' });
});

test('silence ends quietly or with a retry hint; a start failure is an error', async () => {
  const quiet = mockEnvironment({});
  const first = harness(quiet.env);
  await first.controller.tap(); await first.controller.confirm();
  quiet.instances[0].end();
  assert.deepEqual(first.controller.state, { kind: 'idle', mode: 'cloud' });
  await first.controller.tap();
  quiet.instances[1].fail('no-speech');
  assert.deepEqual(first.controller.state, { kind: 'error', code: 'no-speech' });
  quiet.instances[1].onerror?.({ error: 'aborted' });

  const broken = mockEnvironment({ throwOnStart: true });
  const second = harness(broken.env);
  await second.controller.tap(); await second.controller.confirm();
  assert.deepEqual(second.controller.state, { kind: 'error', code: 'failed' });
});

test('transcripts append to an existing question with one space', () => {
  assert.equal(joinTranscript('', '  我的 LDL  '), '我的 LDL');
  assert.equal(joinTranscript('最近三次', '糖化血色素'), '最近三次 糖化血色素');
  assert.equal(joinTranscript('最近三次  \n', '糖化血色素'), '最近三次 糖化血色素');
  assert.equal(joinTranscript('原本的問題', '   '), '原本的問題');
});
