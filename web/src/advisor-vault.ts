// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { AdvisorFault } from './advisor-operators.ts';
import { b64, unb64, random } from './advisor-provider.ts';
import { object } from './advisor-routing.ts';
import { parseStrictJSON } from './strict-json.ts';
import type { HeldCredential } from './advisor-provider.ts';

export type VaultState = 'locked' | 'unlocking' | 'unlocked' | 'unsupported' | 'error';
export const VAULT_DISCLOSURE = '預設以本裝置通行密鑰保護連線金鑰，只保存密文與必要 metadata；每次分頁重新開啟後需裝置使用者驗證（生物辨識或裝置 PIN）。不支援 PRF 時只在分頁記憶體保存，重新整理後請再次連線。刪除網站密文、移除裝置通行密鑰與撤銷 OpenRouter key 是不同操作。';
export interface VaultEnvelope {
  schema: 'healthbank.advisor-prf.v1'; credentialId: string; salt: string; iv: string; ciphertext: string;
  origin: string; expiresAt: number; revokeURL: string;
}
export interface PasskeyPort {
  create(options: CredentialCreationOptions): Promise<Credential | null>;
  get(options: CredentialRequestOptions): Promise<Credential | null>;
}
interface PRFCredential extends PublicKeyCredential { getClientExtensionResults(): AuthenticationExtensionsClientOutputs & { prf?: { enabled?: boolean; results?: { first: ArrayBuffer } } } }
const encoder = new TextEncoder();
function bytes(value: string): Uint8Array<ArrayBuffer> { return unb64(value); }
function context(origin: string, profile: string, credential: string): Uint8Array<ArrayBuffer> { return encoder.encode(`healthbank.advisor-prf.v1|${origin}|${profile}|${credential}`); }
export function validVault(value: unknown): value is VaultEnvelope {
  return object(value) && Object.keys(value).sort().join(',') === 'ciphertext,credentialId,expiresAt,iv,origin,revokeURL,salt,schema' && value['schema'] === 'healthbank.advisor-prf.v1' &&
    ['credentialId', 'salt', 'iv', 'ciphertext'].every(key => typeof value[key] === 'string' && /^[A-Za-z0-9_-]{1,4096}$/u.test(value[key])) &&
    typeof value['origin'] === 'string' && value['origin'].length < 256 && typeof value['expiresAt'] === 'number' && Number.isFinite(value['expiresAt']) &&
    typeof value['revokeURL'] === 'string' && /^https:\/\/openrouter[.]ai\/keys\/[a-f0-9]{64}$/u.test(value['revokeURL']);
}
/** Ciphertext only in storage. PRF and derived key are scoped to one verified ceremony. */
export class AdvisorPasskeyVault {
  state: VaultState = 'locked';
  #epoch = 0;
  readonly origin: string;
  readonly profile: string;
  readonly port: PasskeyPort | null;
  constructor(origin: string, profile: string, port: PasskeyPort | null = typeof navigator !== 'undefined' ? navigator.credentials : null) {
    this.origin = origin; this.profile = profile; this.port = port;
    const url = new URL(origin);
    if (!/^[a-f0-9]{64}$/u.test(profile) || url.origin !== origin || url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new AdvisorFault('invalid_call');
    if (!port || typeof PublicKeyCredential === 'undefined') this.state = 'unsupported';
  }
  lock(): void { this.#epoch++; if (this.state !== 'unsupported') this.state = 'locked'; }
  #failed(epoch: number, signal: AbortSignal): void { if (epoch === this.#epoch && this.state !== 'unsupported') this.state = signal.aborted ? 'locked' : 'error'; }
  async #prf(credentialId: string, salt: Uint8Array<ArrayBuffer>, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
    if (!this.port) throw new AdvisorFault('unsupported');
    const challenge = random(), credential = await this.port.get({ signal, publicKey: { challenge, rpId: new URL(this.origin).hostname, timeout: 60_000,
      userVerification: 'required', allowCredentials: [{ type: 'public-key', id: bytes(credentialId) }], extensions: { prf: { eval: { first: salt } } } } });
    signal.throwIfAborted();
    if (!credential || !('rawId' in credential) || !('getClientExtensionResults' in credential)) throw new AdvisorFault('auth_required');
    const result = credential as PRFCredential;
    if (b64(new Uint8Array(result.rawId)) !== credentialId || !('authenticatorData' in result.response)) throw new AdvisorFault('auth_required');
    const response = result.response as AuthenticatorAssertionResponse, auth = new Uint8Array(response.authenticatorData);
    const rpHash = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(new URL(this.origin).hostname)));
    const client = parseStrictJSON(new TextDecoder('utf-8', { fatal: true }).decode(response.clientDataJSON));
    if (auth.length < 37 || (auth[32] ?? 0) % 8 !== 5 && (auth[32] ?? 0) % 8 !== 7 || !rpHash.every((byte, index) => byte === auth[index]) ||
      !object(client) || client['type'] !== 'webauthn.get' || client['challenge'] !== b64(challenge) || client['origin'] !== this.origin || client['crossOrigin'] === true) throw new AdvisorFault('auth_required');
    const output = result.getClientExtensionResults().prf?.results?.first;
    if (!(output instanceof ArrayBuffer) || output.byteLength !== 32) { this.state = 'unsupported'; throw new AdvisorFault('unsupported'); }
    return new Uint8Array(output.slice(0));
  }
  async #key(secret: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
    try {
      const material = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
      return await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    } finally { secret.fill(0); }
  }
  async seal(held: HeldCredential, signal: AbortSignal, existing?: VaultEnvelope | null): Promise<VaultEnvelope> {
    if (!this.port || this.state === 'unsupported') throw new AdvisorFault('unsupported');
    const epoch = ++this.#epoch; this.state = 'unlocking';
    try {
      const salt = random(); let credentialId: string;
      if (existing && validVault(existing) && existing.origin === this.origin) credentialId = existing.credentialId;
      else {
      const credential = await this.port.create({ signal, publicKey: { challenge: random(), rp: { name: 'Healthbank', id: new URL(this.origin).hostname },
        user: { id: random(), name: 'Healthbank device key', displayName: 'Healthbank 裝置連線' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' }, attestation: 'none', timeout: 60_000, extensions: { prf: {} } } });
      signal.throwIfAborted();
      if (!credential || !('rawId' in credential) || !('getClientExtensionResults' in credential)) throw new AdvisorFault('unsupported');
      const pk = credential as PRFCredential; credentialId = b64(new Uint8Array(pk.rawId));
      if (!pk.getClientExtensionResults().prf?.enabled) { this.state = 'unsupported'; throw new AdvisorFault('unsupported'); }
      }
      const info = context(this.origin, this.profile, credentialId), key = await this.#key(await this.#prf(credentialId, salt, signal), salt, info);
      const iv = crypto.getRandomValues(new Uint8Array(12)), plaintext = encoder.encode(JSON.stringify(held));
      let encrypted: ArrayBuffer;
      try { encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: info }, key, plaintext); } finally { plaintext.fill(0); }
      signal.throwIfAborted(); if (epoch !== this.#epoch) throw new AdvisorFault('cancelled');
      this.state = 'unlocked'; return { schema: 'healthbank.advisor-prf.v1', credentialId, salt: b64(salt), iv: b64(iv), ciphertext: b64(new Uint8Array(encrypted)), origin: this.origin, expiresAt: held.expiresAt, revokeURL: held.revokeURL };
    } catch (error) { this.#failed(epoch, signal); throw error; }
  }
  async open(envelope: VaultEnvelope, signal: AbortSignal): Promise<HeldCredential> {
    if (!validVault(envelope) || envelope.origin !== this.origin || envelope.expiresAt <= Date.now()) throw new AdvisorFault('auth_required');
    const epoch = ++this.#epoch; this.state = 'unlocking';
    try {
      const salt = bytes(envelope.salt), iv = bytes(envelope.iv), info = context(this.origin, this.profile, envelope.credentialId);
      if (salt.length !== 32 || iv.length !== 12) throw new AdvisorFault('invalid_call');
      const key = await this.#key(await this.#prf(envelope.credentialId, salt, signal), salt, info);
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: info }, key, bytes(envelope.ciphertext)));
      let decoded: unknown;
      try { decoded = parseStrictJSON(new TextDecoder('utf-8', { fatal: true }).decode(plain)); } finally { plain.fill(0); }
      if (!object(decoded) || Object.keys(decoded).sort().join(',') !== 'expiresAt,key,revokeURL' || typeof decoded['key'] !== 'string' || decoded['expiresAt'] !== envelope.expiresAt || decoded['revokeURL'] !== envelope.revokeURL) throw new AdvisorFault('auth_required');
      signal.throwIfAborted(); if (epoch !== this.#epoch) throw new AdvisorFault('cancelled');
      this.state = 'unlocked'; return { key: decoded['key'], expiresAt: envelope.expiresAt, revokeURL: envelope.revokeURL };
    } catch (error) { this.#failed(epoch, signal); throw error; }
  }
}
