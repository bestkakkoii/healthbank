// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
export function due(mode: string, acquired: string, now: number, retryAt: number) {
  const time = Date.parse(acquired);
  return mode === 'official' && now >= retryAt && (!Number.isFinite(time) || now - time >= 900_000);
}

export function shouldWakeSync(cached: boolean, resume: boolean, started: boolean) {
  return !cached && (resume || !started);
}

export function createSyncGate() {
  let active: AbortController | undefined;
  let failures = 0, retryAt = 0;
  return {
    cancel: () => active?.abort(),
    async run<T>(mode: string, acquired: string, fetch: (signal: AbortSignal) => Promise<T>,
      current: () => boolean, publish: (result: T) => void, manual = false) {
      if (active || !due(mode, acquired, Date.now(), manual ? 0 : retryAt)) return;
      const controller = active = new AbortController();
      try {
        const result = await fetch(controller.signal);
        controller.signal.throwIfAborted();
        if (current()) publish(result);
        failures = retryAt = 0;
      } catch (error) {
        retryAt = Date.now() + Math.min(900_000, 60_000 * 2 ** failures++);
        throw error;
      } finally { active = undefined; }
    },
  };
}

export function neededSource(view: string, fetched: string, now: number, cached = false) {
  if (cached) return '';
  return view === 'data' && due('official', fetched, now, 0) ? 'medicine' : '';
}

export function cancelOnActivity(target: EventTarget, controller: AbortController) {
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'visibilitychange', 'pagehide', 'offline']) {
    target.addEventListener(type, () => controller.abort(), {capture: true, signal: controller.signal});
  }
}

// Only locally acknowledged settings may advance the revision of a queued edit.
// An external revision conflict still reaches the caller without an automatic retry.
export function appearanceWriter<T extends {revision: number; theme: string; font_scale: number}>() {
  let latest: Pick<T, 'theme' | 'font_scale' | 'revision'> | undefined;
  let owner = -1;
  let queue = Promise.resolve();
  return (generation: number, base: T, patch: Partial<T>, current: () => boolean, save: (value: T) => Promise<T | undefined>) => {
    const job = queue.then(async () => {
      if (!current()) return;
      const source = owner === generation && latest && latest.revision > base.revision ? {...base, ...latest} : base;
      const result = await save({...source, ...patch});
      if (result && current()) { latest = { revision: result.revision, theme: result.theme, font_scale: result.font_scale }; owner = generation; }
    });
    queue = job.catch(() => undefined);
    return job;
  };
}
