// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { object } from './advisor-routing.ts';
export interface AccountPrivacyChecks { inputOutputLoggingOff: boolean; inputsOutputsUseOff: boolean; broadcastOff: boolean }
export interface AccountPrivacyAttestation {
  kind: 'user-confirmed'; keyHash: string; confirmedAt: string;
  checks: { inputOutputLoggingOff: true; inputsOutputsUseOff: true; broadcastOff: true };
}
export const ACCOUNT_ATTESTATION_LABEL = '帳戶設定由使用者確認，Healthbank 無法查核';
export const ACCOUNT_CHECKLIST = [
  { id: 'inputOutputLoggingOff', label: '我已確認這把金鑰所屬帳戶／workspace 的 Input & Output Logging 已關閉',
    settingsURL: 'https://openrouter.ai/settings/observability', documentationURL: 'https://openrouter.ai/docs/guides/features/input-output-logging',
    documentedDefault: 'off', defaultExplanation: '官方資料收集文件明載預設關閉；已有帳戶仍須自行確認。' },
  { id: 'inputsOutputsUseOff', label: '我已確認 Inputs/Outputs Use（資料使用折扣）已關閉',
    settingsURL: 'https://openrouter.ai/workspaces/default/settings', documentationURL: 'https://openrouter.ai/docs/guides/privacy/data-collection',
    documentedDefault: 'off', defaultExplanation: '官方明載預設關閉；開啟會允許平台使用內容並提供折扣。請切換至這把金鑰所屬的 workspace。' },
  { id: 'broadcastOff', label: '我已確認 Broadcast 已關閉，不會傳送至觀測或分析目的地',
    settingsURL: 'https://openrouter.ai/settings/observability', documentationURL: 'https://openrouter.ai/docs/guides/features/broadcast',
    documentedDefault: 'requires-explicit-enable', defaultExplanation: '官方記載須開啟 Enable Broadcast 並新增目的地，沒有明述新帳戶的預設布林值；不能把未查核當成已關閉。' },
] as const;
export function isAccountAttestation(value: unknown): value is AccountPrivacyAttestation {
  if (!object(value) || Object.keys(value).sort().join(',') !== 'checks,confirmedAt,keyHash,kind' || value['kind'] !== 'user-confirmed' ||
    typeof value['keyHash'] !== 'string' || !/^[a-f0-9]{64}$/u.test(value['keyHash']) || typeof value['confirmedAt'] !== 'string' || !Number.isFinite(Date.parse(value['confirmedAt'])) ||
    Date.parse(value['confirmedAt']) > Date.now() + 60_000 || !object(value['checks'])) return false;
  const checks = value['checks'];
  return Object.keys(checks).sort().join(',') === 'broadcastOff,inputOutputLoggingOff,inputsOutputsUseOff' && checks['inputOutputLoggingOff'] === true && checks['inputsOutputsUseOff'] === true && checks['broadcastOff'] === true;
}
// TODO: replace user attestation with an official request override/readable policy
// when documented. Do not silently treat this as verified account state:
// https://openrouter.ai/docs/guides/features/input-output-logging
// https://openrouter.ai/docs/guides/privacy/data-collection
// https://openrouter.ai/docs/guides/features/broadcast
