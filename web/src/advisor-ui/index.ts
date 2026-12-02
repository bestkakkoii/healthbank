// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Public surface of the 健康問答 UI. Importing this module also loads its
// stylesheet into the app bundle (esbuild emits it into app.css).
import './advisor-ui.css';

export { AdvisorAsk, ADVISOR_EXAMPLES } from './ask.tsx';
export {
  ConnectionGate, ConnectionPanel, DisconnectDialog, KeyRevocationNote, OPENROUTER_KEYS_URL,
  type ConnectionActions, type ConnectionDetails, type ConnectionErrorCode, type ConnectionState, type ProviderOption, type VaultState, type VerifyStep,
} from './connection.tsx';
export {
  AdultOptIn, AdvisorUnavailable, DeleteAllDialog, NEVER_SENT, ProviderConsentDialog, SENT_FIELDS, WikiConsentDialog,
  type DeletePhase, type ProviderConsentInfo, type UnavailableReason,
} from './consent.tsx';
export { PayloadPreviewCard } from './payload.tsx';
export { AdvisorReportView, type AdvisorRunView, type ReportActions } from './report.tsx';
export { useVoiceInput, VoiceButton, VoiceStatus, voiceAnnouncement, type VoiceViewActions } from './voice-input.tsx';
export {
  browserSpeechEnvironment, joinTranscript, VOICE_ERRORS, VoiceController,
  type RecognitionConstructor, type SpeechEnvironment, type VoiceError, type VoiceMode, type VoiceState,
} from './voice.ts';
export {
  ACCOUNT_SETTINGS, AccountSettingsCheck, OPENROUTER_SETTING_LINKS, type AccountSettingId, type AttestationActions,
} from './attestation.tsx';
export {
  attestationStatus, describeStep, formatExact, unitLabel,
  type AttestationReason, type AttestationRecord, type AttestationState, type Labels, type RunErrorCode, type RunPhase,
} from './model.ts';
