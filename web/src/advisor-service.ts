// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { AdvisorFault } from './advisor-operators.ts';
import { OpenRouterConnection, RETENTION_DISCLOSURE, REVOKE_TEXT } from './advisor-provider.ts';
import { AdvisorPasskeyVault, VAULT_DISCLOSURE } from './advisor-vault.ts';
import { DEFAULT_ADVISOR_MODEL } from './advisor-routing.ts';
import { adaptAdvisorSnapshot } from './advisor-snapshot.ts';
import { createAdvisorExecutor } from './advisor-executor.ts';
import { emptyAdvisorStored, wikiProgram } from './advisor-persistence.ts';
import { readDeviceAdvisor, writeDeviceAdvisor, clearAllDeviceCaches, watchDeviceCache } from './device-health-cache.ts';
import { STATUS_LABELS } from './advisor-domain.ts';
import { ACCOUNT_CHECKLIST, ACCOUNT_ATTESTATION_LABEL, isAccountAttestation } from './advisor-attestation.ts';
import type { AccountPrivacyAttestation, AccountPrivacyChecks } from './advisor-attestation.ts';
import type { AdvisorDeviceState } from './device-health-cache.ts';
import type { AdvisorStored } from './advisor-persistence.ts';
import type { CatalogItem, ReportResponse } from './api';
import type { HealthDataSnapshot } from './health-data.ts';
import type { AdvisorSnapshot } from './advisor-snapshot.ts';
import type { AdvisorExecution } from './advisor-executor.ts';
import type { ConnectionState } from './advisor-provider.ts';
import type { PasskeyPort, VaultState } from './advisor-vault.ts';
import type { DatasetVersion, Status, AdvisorReport } from './advisor-domain.ts';
import type { PayloadPreview } from './advisor-outbound.ts';
import type { Scenario } from './advisor-tools.ts';

export const ADVISOR_CONSENT_REVISION = '2026-12-03.prf.zdr.v1';
export interface AdvisorServiceState {
  connection: ConnectionState; vault: VaultState; hasKey: boolean; needsReconnect: boolean; canUnlock: boolean;
  adultOptIn: boolean; providerConsent: boolean; consentRevision: string; disclosure: string;
  model: string; busy: boolean; missingSources: string[]; wikiConsent: boolean; wikiPages: number;
  error: { code: Status; label: string } | null; revokeURL: string; revokeText: string;
  accountAttestation: AccountPrivacyAttestation | null; needsAccountConfirmation: boolean;
  accountChecklist: typeof ACCOUNT_CHECKLIST; accountConfirmationLabel: string;
}
export interface AdvisorStoragePort {
  read(profile: string): Promise<AdvisorDeviceState>;
  write(lease: AdvisorDeviceState['lease'], content: AdvisorStored): Promise<AdvisorDeviceState>;
  clearAll(): Promise<void>;
  watch(listener: (event: { kind: 'all' } | { kind: 'profile'; profile_key: string }) => void): () => void;
}
export interface AdvisorServiceOptions {
  profile: string; origin: string; fetcher?: typeof fetch; passkeys?: PasskeyPort | null; storage?: AdvisorStoragePort;
  readSource?: (source: string, signal: AbortSignal) => Promise<void>;
}
export type AdvisorAskOutcome = { kind: 'report'; execution: AdvisorExecution } | { kind: 'blocked'; code: Status; label: string };
/** Headless UI facade. No rendering, arbitrary networking, or automatic official reads. */
export function createAdvisorService(options: AdvisorServiceOptions) {
  const connection = new OpenRouterConnection(options.fetcher), vault = new AdvisorPasskeyVault(options.origin, options.profile, options.passkeys);
  const storage = options.storage ?? { read: readDeviceAdvisor, write: writeDeviceAdvisor, clearAll: clearAllDeviceCaches, watch: watchDeviceCache };
  const listeners = new Set<(state: AdvisorServiceState) => void>();
  let device: AdvisorDeviceState | null = null, snapshot: AdvisorSnapshot | null = null, last: AdvisorExecution | null = null, anchor = '';
  let epoch = 0, disposed = false, active: AbortController | null = null, popup: Window | null = null, auth: AbortController | null = null;
  let removeMessages: (() => void) | null = null;
  const state: AdvisorServiceState = { connection: 'disconnected', vault: vault.state, hasKey: false, needsReconnect: true, canUnlock: false, adultOptIn: false, providerConsent: false,
    consentRevision: ADVISOR_CONSENT_REVISION, disclosure: `${RETENTION_DISCLOSURE} ${VAULT_DISCLOSURE}`, model: DEFAULT_ADVISOR_MODEL, busy: false, missingSources: [], wikiConsent: false, wikiPages: 0,
    error: null, revokeURL: 'https://openrouter.ai/keys', revokeText: REVOKE_TEXT,
    accountAttestation: null, needsAccountConfirmation: true, accountChecklist: ACCOUNT_CHECKLIST, accountConfirmationLabel: ACCOUNT_ATTESTATION_LABEL };
  const emit = (notify = true): void => {
    state.hasKey = connection.hasKey(); state.canUnlock = !state.hasKey && !!device?.data.vault && device.data.vault.expiresAt > Date.now() && vault.state !== 'unsupported'; state.needsReconnect = !state.hasKey && !state.canUnlock;
    state.revokeURL = connection.revokeURL();
    state.accountAttestation = device?.data.accountAttestation ?? null;
    state.needsAccountConfirmation = !state.hasKey || state.accountAttestation?.keyHash !== state.revokeURL.split('/').at(-1);
    state.connection = connection.state; state.vault = vault.state;
    if (notify) for (const listener of listeners) listener(structuredClone(state));
  };
  const fail = (error: unknown): Status => { const code = error instanceof AdvisorFault ? error.status : 'unavailable'; state.error = { code, label: STATUS_LABELS[code] }; emit(); return code; };
  const cancel = (): void => { epoch++; active?.abort(); auth?.abort(); connection.cancel(); removeMessages?.(); removeMessages = null; popup?.close(); popup = null; last = null; state.busy = false; emit(); };
  const guard = (): void => { if (disposed) throw new AdvisorFault('stale'); if (!state.adultOptIn || !state.providerConsent) throw new AdvisorFault('auth_required'); };
  const save = async (data: AdvisorStored): Promise<void> => {
    const started = epoch, lease = device?.lease ?? (await storage.read(options.profile)).lease;
    if (disposed || started !== epoch) throw new AdvisorFault('stale');
    const saved = await storage.write(lease, data);
    if (started !== epoch) throw new AdvisorFault('stale'); // dispose also advances the epoch.
    device = saved; state.wikiConsent = device.data.wikiConsent; state.wikiPages = device.data.pages.length;
  };
  const unwatch = storage.watch(change => {
    if (change.kind !== 'all' && change.profile_key !== options.profile) return;
    void storage.read(options.profile).then(latest => {
      if (disposed) return;
      if (device && (latest.lease.global_epoch !== device.lease.global_epoch || latest.lease.revision !== device.lease.revision)) {
        cancel(); connection.disconnect(); vault.lock(); device = latest; snapshot = null; state.wikiConsent = latest.data.wikiConsent; state.wikiPages = latest.data.pages.length; emit();
      }
    }).catch((error: unknown) => { cancel(); connection.disconnect(); vault.lock(); fail(error); });
  });
  const api = {
    getState: (): AdvisorServiceState => { emit(false); return structuredClone(state); },
    subscribe(listener: (value: AdvisorServiceState) => void): () => void { listeners.add(listener); listener(api.getState()); return () => { listeners.delete(listener); }; },
    async init(): Promise<void> {
      const started = epoch;
      try {
        const loaded = await storage.read(options.profile); if (disposed || started !== epoch) return;
        device = loaded;
        state.wikiConsent = device.data.wikiConsent; state.wikiPages = device.data.pages.length; emit();
      } catch (error) { fail(error); }
    },
    async consent(adultConfirmed: boolean, providerRevision: string | null): Promise<void> {
      state.adultOptIn = adultConfirmed; state.providerConsent = adultConfirmed && providerRevision === ADVISOR_CONSENT_REVISION; state.error = null;
      if (!state.providerConsent) await api.disconnect(); emit();
    },
    async connect(openPopup: () => Window | null = () => window.open('about:blank', '_blank', 'popup')): Promise<void> {
      guard(); cancel(); const controller = new AbortController(); auth = controller;
      popup = openPopup(); if (!popup) { fail(new AdvisorFault('unavailable')); return; }
      const source = popup;
      try {
        const url = await connection.begin(`${options.origin}/`); controller.signal.throwIfAborted();
        const message = (event: MessageEvent<unknown>): void => {
          if (event.origin !== options.origin || event.source !== source || typeof event.data !== 'object' || event.data === null) return;
          const data = event.data as Record<string, unknown>;
          if (Object.keys(data).sort().join(',') === 'error,type' && data['type'] === 'healthbank.openrouter.callback' && data['error'] === 'denied') { cancel(); fail(new AdvisorFault('provider_refusal')); return; }
          if (Object.keys(data).sort().join(',') !== 'code,state,type' || data['type'] !== 'healthbank.openrouter.callback' || typeof data['code'] !== 'string' || typeof data['state'] !== 'string') return;
          removeMessages?.(); removeMessages = null;
          void api.acceptCallback(data['code'], data['state'], event.origin).catch(fail);
        };
        const expires = Date.now() + 600_000;
        const monitor = setInterval(() => { if (source.closed || Date.now() >= expires) cancel(); }, 500);
        window.addEventListener('message', message); removeMessages = () => { clearInterval(monitor); window.removeEventListener('message', message); };
        source.location.replace(url); state.error = null; emit();
      } catch (error) { source.close(); fail(error); }
    },
    async beginAuthorization(): Promise<string> { guard(); auth?.abort(); auth = new AbortController(); const url = await connection.begin(`${options.origin}/`); emit(); return url; },
    async acceptCallback(code: string, csrfState: string, origin: string): Promise<void> {
      guard(); const controller = auth ?? new AbortController(); auth = controller;
      await connection.accept(code, csrfState, origin, controller.signal); state.error = null; emit();
      if (vault.state !== 'unsupported') await api.protectKey();
    },
    async protectKey(): Promise<void> {
      guard(); const started = epoch, controller = new AbortController(); auth = controller;
      try {
        const pending = vault.seal(connection.forVault(), controller.signal, device?.data.vault); emit(); const envelope = await pending;
        if (started !== epoch || disposed) throw new AdvisorFault('stale');
        await save({ ...(device?.data ?? emptyAdvisorStored()), vault: envelope }); emit();
      } catch (error) { fail(error); }
    },
    async unlock(): Promise<void> {
      guard(); const started = epoch, controller = new AbortController(); auth = controller;
      try {
        if (!device?.data.vault) throw new AdvisorFault('auth_required');
        const pending = vault.open(device.data.vault, controller.signal); emit(); const held = await pending;
        if (started !== epoch || disposed) throw new AdvisorFault('stale');
        await connection.restore(held, controller.signal); state.error = null; emit();
      } catch (error) { fail(error); }
    },
    lock(): void { cancel(); connection.disconnect(); vault.lock(); emit(); },
    async disconnect(): Promise<void> {
      cancel(); state.revokeURL = connection.disconnect(); vault.lock();
      if (device) await save({ ...device.data, vault: null }); emit();
    },
    async attestAccountSettings(checks: AccountPrivacyChecks): Promise<void> {
      guard(); if (!connection.hasKey()) throw new AdvisorFault('auth_required');
      const attestation = { kind: 'user-confirmed', keyHash: connection.revokeURL().split('/').at(-1), confirmedAt: new Date().toISOString(), checks };
      if (!isAccountAttestation(attestation)) throw new AdvisorFault('privacy_attestation_required');
      await save({ ...(device?.data ?? emptyAdvisorStored()), accountAttestation: structuredClone(attestation) }); state.error = null; emit();
    },
    async withdrawAccountAttestation(): Promise<void> {
      cancel(); await save({ ...(device?.data ?? emptyAdvisorStored()), accountAttestation: null }); emit();
    },
    async deleteAll(): Promise<void> { cancel(); state.revokeURL = connection.disconnect(); vault.lock(); device = null; snapshot = null; state.wikiConsent = false; state.wikiPages = 0; state.providerConsent = false; await storage.clearAll(); emit(); },
    async setSnapshot(lab: ReportResponse | null, data: HealthDataSnapshot, catalog: readonly CatalogItem[], version: DatasetVersion, anchorDate: string): Promise<AdvisorSnapshot> {
      cancel(); const started = epoch;
      const adapted = adaptAdvisorSnapshot(lab, data, catalog, version);
      const bytes = new TextEncoder().encode(JSON.stringify({ records: adapted.dataset.records, coverage: adapted.dataset.coverage, cached: adapted.cacheProvenance, fetched: lab?.fetched_at,
        sources: Object.values(data.reports).map(report => [report.fetched_at, report.cache_provenance]) }));
      if (bytes.length > 8 * 1024 * 1024) throw new AdvisorFault('budget_exceeded');
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      if (started !== epoch || disposed) throw new AdvisorFault('stale');
      adapted.dataset.version.dataset = Array.from(hash, value => value.toString(16).padStart(2, '0')).join('');
      snapshot = adapted; anchor = anchorDate; state.missingSources = [...adapted.missingSources];
      if (device?.data.pages.some(page => page.version.dataset !== adapted.dataset.version.dataset || page.version.cache !== version.cache || page.version.epoch !== version.epoch || page.anchorDate !== anchorDate)) await save({ ...device.data, pages: [] });
      emit(); return structuredClone(adapted);
    },
    async requestSource(source: string, signal: AbortSignal): Promise<void> {
      guard(); if (!snapshot?.missingSources.includes(source) || !options.readSource) throw new AdvisorFault('not_acquired');
      await options.readSource(source, signal); // Caller must supply and bind the newly read snapshot explicitly.
    },
    async setWikiConsent(enabled: boolean): Promise<void> { guard(); await save({ ...(device?.data ?? emptyAdvisorStored()), wikiConsent: enabled, ...(enabled ? {} : { pages: [] }) }); emit(); },
    async saveWiki(): Promise<void> {
      guard(); if (!device?.data.wikiConsent || !last?.report.complete || !snapshot || last.report.version.dataset !== snapshot.dataset.version.dataset) throw new AdvisorFault('stale');
      if (device.data.pages.length >= 3) throw new AdvisorFault('budget_exceeded');
      await save({ ...device.data, pages: [...device.data.pages, wikiProgram(last.report, `W${device.data.pages.length + 1}`, anchor)] }); emit();
    },
    setModel(model: string): void { guard(); cancel(); if (!/^[a-z0-9._-]+\/[a-z0-9._-]+$/u.test(model)) throw new AdvisorFault('invalid_call'); state.model = model; emit(); },
    async ask(question: string, input: { scenario?: Scenario; signal?: AbortSignal; preview?: (payload: PayloadPreview, signal: AbortSignal) => Promise<void>; progress?: (report: AdvisorReport) => void } = {}): Promise<AdvisorAskOutcome> {
      try {
        guard(); if (!connection.hasKey()) { emit(); return { kind: 'blocked', code: 'auth_required', label: STATUS_LABELS.auth_required }; }
        emit(); if (state.needsAccountConfirmation) throw new AdvisorFault('privacy_attestation_required');
        if (!state.accountAttestation) throw new AdvisorFault('privacy_attestation_required');
        const accountAttestation = structuredClone(state.accountAttestation);
        if (!snapshot) throw new AdvisorFault('not_acquired'); if (active || connection.isBusy()) throw new AdvisorFault('unavailable');
        const selected = snapshot, started = epoch, controller = new AbortController(), began = performance.now(); active = controller;
        const abort = (): void => { controller.abort(); }; input.signal?.addEventListener('abort', abort, { once: true }); if (input.signal?.aborted) abort();
        const timer = setTimeout(abort, 5000); state.busy = true; state.error = null; emit();
        try {
          const route = await connection.routing(state.model, controller.signal); const remaining = 5000 - (performance.now() - began);
          if (remaining < 1) throw new AdvisorFault('budget_exceeded');
          let projectedQuestion = question;
          for (const [name, concept] of Object.entries(selected.aliases).sort((a, b) => b[0].length - a[0].length)) projectedQuestion = projectedQuestion.replaceAll(name, concept);
          const model = connection.model(route);
          const checkedModel = { kind: model.kind, next: async (payload: import('./advisor-outbound.ts').ApprovedPayload, signal: AbortSignal): Promise<unknown> => {
            const current = await storage.read(options.profile);
            signal.throwIfAborted();
            if (!device || current.lease.global_epoch !== device.lease.global_epoch || current.lease.revision !== device.lease.revision || started !== epoch || disposed) throw new AdvisorFault('stale');
            return model.next(payload, signal);
          } };
          const execution = await createAdvisorExecutor(checkedModel, { budgetMs: remaining })({ dataset: selected.dataset, anchorDate: anchor, question: projectedQuestion, scenario: input.scenario ?? 'comparisons',
            policy: { mode: 'openrouter', adultConsent: true, adultAge: 18, zdrOnly: true, accountAttestation,
              upstreams: route.tags.map(id => ({ id, retention: 'zdr' })), routing: route }, signal: controller.signal, isCurrent: () => !disposed && epoch === started && snapshot === selected,
            ...(input.preview ? { preview: input.preview } : {}), ...(input.progress ? { onStep: input.progress } : {}), wiki: device?.data.pages ?? [] });
          if (started !== epoch || disposed) throw new AdvisorFault('stale');
          if (execution.report.refusal?.status === 'auth_required') { state.revokeURL = connection.disconnect(); state.error = { code: 'auth_required', label: STATUS_LABELS.auth_required }; }
          for (const source of execution.report.sources) source.label = selected.labels[source.concept] ?? source.label;
          last = execution; return { kind: 'report', execution: structuredClone(execution) };
        } finally { clearTimeout(timer); input.signal?.removeEventListener('abort', abort); active = null; state.busy = false; emit(); }
      } catch (error) { const code = fail(error); return { kind: 'blocked', code, label: STATUS_LABELS[code] }; }
    },
    cancel,
    dispose(): void { cancel(); disposed = true; connection.disconnect(); vault.lock(); unwatch(); listeners.clear(); device = null; snapshot = null; },
  };
  return api;
}
export type AdvisorService = ReturnType<typeof createAdvisorService>;
