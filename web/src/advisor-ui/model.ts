// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Presentational view-model for the 健康問答 UI. Pure functions only: no fetch,
// storage, timers or model text. Every visible string here is a fixed program
// constant or a formatted program value from AdvisorReport.
import type { Exact } from '../advisor-exact.ts';
import { STATUS_LABELS } from '../advisor-domain.ts';
import type {
  AdvisorReport, AggregateOp, Bound, CallArgs, Category, DateRole, FilterArgs, Layout, LocalResult, Measurement, Status, Sufficiency, ToolName,
} from '../advisor-domain.ts';

/* ---------------------------------------------------------------- labels */

export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  lab: '檢驗', prescription: '處方', dispensing: '調劑', use: '實際使用紀錄', visit: '就醫', procedure: '處置', condition: '診斷',
};
export const DATE_ROLE_LABELS: Readonly<Record<DateRole, string>> = {
  collection: '採檢日', reported: '報告日', visit: '就醫日', prescribed: '處方日', dispensed: '調劑日', recorded_use: '使用紀錄日', procedure: '處置日',
};
export const OP_LABELS: Readonly<Record<AggregateOp, string>> = {
  count: '筆數', mean: '平均', median: '中位數', min: '最低', max: '最高', first: '最早一筆', last: '最近一筆',
  delta: '變化量', percent_change: '變化百分比', rate: '發生率', slope: '趨勢斜率',
};
export const LAYOUT_LABELS: Readonly<Record<Layout, string>> = {
  summary: '摘要', table: '表格', series: '趨勢', comparison: '比較', timeline: '時間軸',
};
export const RESULT_KIND_LABELS: Readonly<Record<LocalResult['kind'], string>> = {
  set: '紀錄集合', groups: '分組', statistic: '統計值', comparison: '比較', alignment: '時間對齊',
};
export const COVERAGE_LABELS: Readonly<Record<Sufficiency['coverage'], string>> = {
  complete: '已取得範圍內完整', partial: '只取得部分來源', not_acquired: '尚未取得來源',
};
export const REFERENCE_LABELS = { low: '低於原院範圍', within: '在原院範圍內', high: '高於原院範圍', uncertain: '無法判定', unknown: '無原院範圍' } as const;
/** Table cells under a 判讀 header next to the 原院範圍 column; fits a 320px phone. */
export const REFERENCE_SHORT = { low: '偏低', within: '範圍內', high: '偏高', uncertain: '無法判定', unknown: '無範圍' } as const;

/** Tone drives colour and icon only; meaning is always also in text. */
export type Tone = 'ok' | 'info' | 'caution' | 'stop' | 'muted';
export function statusTone(status: Status): Tone {
  switch (status) {
    case 'ok': return 'ok';
    case 'insufficient': case 'not_acquired': case 'ambiguous': case 'budget_exceeded': return 'caution';
    case 'unit_mismatch': case 'concept_mismatch': case 'invalid_call': case 'unsafe_payload': return 'stop';
    case 'unsupported': case 'stale': case 'cancelled': case 'unavailable': return 'muted';
  }
}

/** Fixed, plain-language explanation and next step for each refusal status. */
export const REFUSAL_GUIDANCE: Readonly<Record<Status, { body: string; action: string | null }>> = {
  ok: { body: '', action: null },
  not_acquired: { body: '這個問題需要的來源還沒有讀取，所以沒有計算。沒有紀錄不代表沒有就醫或檢查。', action: '讀取需要的來源' },
  insufficient: { body: '符合條件的紀錄太少，無法可靠地計算。下方列出實際找到的筆數與缺口。', action: null },
  unit_mismatch: { body: '紀錄的單位彼此不相容，為避免錯誤換算，沒有合併計算。', action: null },
  concept_mismatch: { body: '問題涉及的項目不能放在一起計算。', action: null },
  ambiguous: { body: '資料有無法判定的先後或對應關係（例如同一天有多筆），所以沒有計算。', action: null },
  unsupported: { body: '目前的計算工具還不能回答這類問題。可以換個說法，或直接到醫療紀錄頁查看原始紀錄。', action: null },
  stale: { body: '計算期間資料已經更新，這份結果作廢。請重新提問。', action: '重新提問' },
  cancelled: { body: '已停止。已完成的步驟保留在下方，但這不是完整結果。', action: '重新提問' },
  budget_exceeded: { body: '超過單題的執行上限（回合數或時間），沒有完成。已驗證的步驟保留在下方。', action: '把問題問得更具體' },
  invalid_call: { body: '模型提出的計算步驟不符合規格，程式已拒絕，沒有採用任何結果。', action: '重新提問' },
  unsafe_payload: { body: '即將送出的資料沒有通過隱私檢查，已在送出前攔下，沒有任何資料離開這部裝置。', action: null },
  unavailable: { body: '模型沒有完成這次計算。原始紀錄仍可在醫療紀錄頁查看。', action: '重試' },
};

/* ------------------------------------------------------------ exact values */

function bigAbs(value: bigint): bigint { return value < 0n ? -value : value; }
function onlyTwosAndFives(value: bigint): boolean {
  let rest = value;
  while (rest % 2n === 0n) rest /= 2n;
  while (rest % 5n === 0n) rest /= 5n;
  return rest === 1n;
}
function groupDigits(integer: string): string { return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

export interface FormattedExact {
  /** Visible text, e.g. "128.5" or "≈ 33.333". */
  text: string;
  /** true when `text` is the exact value; false when display rounding was needed. */
  exact: boolean;
  /** Always-exact form for a tooltip or screen reader, e.g. "100/3". */
  fraction: string;
}

/**
 * Display an exact rational without pretending rounding is exact. Terminating
 * decimals up to `maxDecimals` print exactly; anything else is rounded half away
 * from zero at `roundDecimals` and marked with "≈". Never uses floating point.
 */
export function formatExact(value: Exact, roundDecimals = 3, maxDecimals = 8): FormattedExact {
  let n = BigInt(value.numerator), d = BigInt(value.denominator);
  if (d === 0n) throw new Error('zero_denominator');
  if (d < 0n) { n = -n; d = -d; }
  const fraction = d === 1n ? String(n) : `${n}/${d}`;
  const negative = n < 0n, magnitude = bigAbs(n);
  const sign = negative ? '-' : '';
  if (onlyTwosAndFives(d)) {
    let places = 0, scale = 1n;
    while ((magnitude * scale) % d !== 0n && places < maxDecimals) { places++; scale *= 10n; }
    if ((magnitude * scale) % d === 0n) {
      const scaled = (magnitude * scale) / d, digits = scaled.toString().padStart(places + 1, '0');
      const integer = digits.slice(0, digits.length - places), decimals = digits.slice(digits.length - places);
      return { text: `${sign}${groupDigits(integer)}${places ? `.${decimals}` : ''}`, exact: true, fraction };
    }
  }
  const scale = 10n ** BigInt(roundDecimals);
  const twice = (magnitude * scale * 2n) / d, rounded = (twice + 1n) / 2n;
  const digits = rounded.toString().padStart(roundDecimals + 1, '0');
  const integer = digits.slice(0, digits.length - roundDecimals);
  const decimals = digits.slice(digits.length - roundDecimals).replace(/0+$/, '');
  const zero = rounded === 0n;
  return { text: `≈ ${zero || !negative ? '' : '-'}${groupDigits(integer)}${decimals ? `.${decimals}` : ''}`, exact: false, fraction };
}

/** A measurement is a scalar only when both bounds are the same inclusive value. */
export function formatMeasurement(value: Measurement | null): string {
  if (!value) return '無數值';
  const { low, high } = value;
  const text = (bound: Bound) => bound.value;
  if (low && high) {
    if (low.value === high.value && low.inclusive && high.inclusive) return text(low);
    return `${low.inclusive ? '' : '>'}${text(low)}–${high.inclusive ? '' : '<'}${text(high)}`;
  }
  if (low) return `${low.inclusive ? '≥' : '>'} ${text(low)}`;
  if (high) return `${high.inclusive ? '≤' : '<'} ${text(high)}`;
  return '無數值';
}
/** Exact numeric point for charts; intervals never become fabricated points. */
export function measurementPoint(value: Measurement | null): number | null {
  if (!value?.low || !value.high) return null;
  if (value.low.value !== value.high.value || !value.low.inclusive || !value.high.inclusive) return null;
  const number = Number(value.low.value);
  return Number.isFinite(number) ? number : null;
}

/* ------------------------------------------------------------------ dates */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Civil-day arithmetic in UTC, independent of the host timezone. */
export function addDays(anchor: string, days: number): string {
  const match = ISO.exec(anchor);
  if (!match || !Number.isInteger(days)) throw new Error('invalid_date');
  const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) + days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}
export function formatDate(value: string | null): string {
  if (!value) return '日期未提供';
  const match = ISO.exec(value);
  return match ? `${match[1]}/${match[2]}/${match[3]}` : value;
}
/** Relative day window (relative to the local anchor) as readable local dates. */
export function formatDayWindow(anchor: string, fromDay: number | null, toDay: number | null): string {
  if (fromDay === null && toDay === null) return '全部已取得期間';
  if (fromDay !== null && toDay !== null) {
    const span = toDay - fromDay + 1;
    return `${formatDate(addDays(anchor, fromDay))} 至 ${formatDate(addDays(anchor, toDay))}（共 ${span} 日）`;
  }
  if (fromDay !== null) return `${formatDate(addDays(anchor, fromDay))} 起`;
  return `至 ${formatDate(addDays(anchor, toDay ?? 0))}`;
}

/* ------------------------------------------------------------ sufficiency */

export interface SufficiencyFact { label: string; value: string; attention: boolean }
export function sufficiencyFacts(value: Sufficiency): SufficiencyFact[] {
  const facts: SufficiencyFact[] = [
    { label: '符合條件', value: `${value.n} 筆`, attention: false },
    { label: '可計算', value: `${value.validN} 筆`, attention: value.validN < value.n },
  ];
  if (value.missingDates) facts.push({ label: '缺日期', value: `${value.missingDates} 筆`, attention: true });
  if (value.missingValues) facts.push({ label: '缺數值', value: `${value.missingValues} 筆`, attention: true });
  if (value.duplicateDays) facts.push({ label: '同日多筆', value: `${value.duplicateDays} 日`, attention: false });
  if (value.gaps.length) {
    const longest = value.gaps.reduce((max, gap) => Math.max(max, gap.days), 0);
    facts.push({ label: '時間缺口', value: `${value.gaps.length} 段，最長 ${longest} 日`, attention: true });
  }
  return facts;
}

/* -------------------------------------------------------------- run phase */

/** UI phase of one question. `report` carries steps rendered so far. */
export type RunPhase = 'idle' | 'warming' | 'running' | 'review' | 'done' | 'cancelled' | 'error' | 'unavailable';
export type RunErrorCode = 'timeout' | 'network' | 'rate_limited' | 'quota' | 'reconnect' | 'stale' | 'provider';
export const RUN_ERROR_TEXT: Readonly<Record<RunErrorCode, { title: string; body: string; action: string }>> = {
  timeout: { title: '超過時間上限', body: '這次計算超過 5 秒上限，沒有採用任何未完成的結果。', action: '重試' },
  network: { title: '連線中斷', body: '無法連到 AI 服務。資料沒有送出，或送出後沒有收到回覆。', action: '重試' },
  rate_limited: { title: 'AI 服務暫時忙碌', body: 'OpenRouter 回覆請求過多，請稍候再試。', action: '稍後重試' },
  quota: { title: '額度不足', body: '你的 OpenRouter 帳戶額度不足或已達上限，請到 OpenRouter 帳戶確認。', action: '前往 OpenRouter 帳戶' },
  reconnect: { title: '需要重新連線', body: '為了安全，連線只保存在這個分頁；重新整理或開新分頁後需要再連線一次。', action: '重新連線' },
  stale: { title: '資料已更新', body: '計算期間資料或登入狀態已改變，這次結果作廢。', action: '重新提問' },
  provider: { title: 'AI 服務沒有完成', body: 'AI 服務回覆錯誤，沒有採用任何結果。原始紀錄仍可查看。', action: '重試' },
};

export type ReportOutcome = 'complete' | 'partial' | 'refused';
/** Derive the final outcome from program fields only. */
export function reportOutcome(report: AdvisorReport): ReportOutcome {
  if (report.refusal && report.refusal.status !== 'ok') return report.results.length && !report.complete ? 'partial' : 'refused';
  return report.complete ? 'complete' : 'partial';
}

/** Short, low-frequency live-region text: one update per completed step. */
export function progressAnnouncement(phase: RunPhase, stepsDone: number, currentLabel: string | null): string {
  switch (phase) {
    case 'idle': return '';
    case 'warming': return '已收到問題，正在準備。';
    case 'running': return currentLabel ? `已完成 ${stepsDone} 個步驟，進行中：${currentLabel}。` : `已完成 ${stepsDone} 個步驟。`;
    case 'review': return '等待你確認即將送出的內容。';
    case 'done': return '報表已完成。';
    case 'cancelled': return '已停止。';
    case 'error': return '這次沒有完成。';
    case 'unavailable': return '健康問答目前無法使用。';
  }
}

export function formatElapsed(milliseconds: number): string {
  return `${(Math.max(0, Math.round(milliseconds / 100)) / 10).toFixed(1)} 秒`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  return `${(Math.round(bytes / 102.4) / 10).toFixed(1)} KiB`;
}

/* ---------------------------------------------------------- tool labels */

export const GROUP_BY = { month: '月份', year: '年度', institution: '院所', drug: '藥物', concept: '項目' } as const;
export const COMPARE_MODE = { difference: '差值', percent_change: '變化百分比', reference: '對照原院參考範圍', crossings: '跨越參考範圍次數' } as const;
export const ALIGN_MODE = { before: '事件前', after: '事件後', nearest: '最接近事件', interval: '兩事件間隔' } as const;
const PREDICATE = { lt: '<', lte: '≤', eq: '=', gte: '≥', gt: '>' } as const;

/** Readable unit for program units such as count, day, count/30day or x/day. */
export function unitLabel(unit: string | null): string {
  if (!unit) return '';
  if (unit === 'count') return '筆';
  if (unit === 'day') return '日';
  const rate = /^count\/(\d+)day$/.exec(unit);
  if (rate) return `次／${rate[1] ?? ''} 日`;
  if (unit.endsWith('/day')) return `${unit.slice(0, -4)}／日`;
  return unit;
}

/** Product-catalog concept labels keyed by concept id (never record text). */
export type Labels = Readonly<Record<string, string>>;
export function conceptLabel(labels: Labels, id: string | null): string { return id ? labels[id] ?? id : ''; }

function describeFilter(args: FilterArgs, labels: Labels, anchor: string): string {
  const parts = [`${CATEGORY_LABELS[args.category]}${args.concept ? `・${conceptLabel(labels, args.concept)}` : ''}`,
    `依${DATE_ROLE_LABELS[args.date_role]}`, formatDayWindow(anchor, args.from_day, args.to_day)];
  if (args.institution) parts.push(args.institution);
  if (args.drug_class) parts.push(`藥類 ${args.drug_class}`);
  if (args.predicate) parts.push(`數值 ${PREDICATE[args.predicate.op]} ${args.predicate.value} ${args.predicate.unit}`);
  return parts.join('・');
}

/** Fixed template per tool; arguments are program-validated values, never prose. */
export function describeStep(tool: ToolName, args: CallArgs[ToolName], labels: Labels, anchor: string, stepOf: (id: string) => string): string {
  switch (tool) {
    case 'filter': return describeFilter(args as FilterArgs, labels, anchor);
    case 'group': { const a = args as CallArgs['group']; return `依${GROUP_BY[a.by]}分組，取用${stepOf(a.input_id)}`; }
    case 'aggregate': {
      const a = args as CallArgs['aggregate'];
      return `${OP_LABELS[a.op]}${a.period_days ? `（每 ${a.period_days} 日）` : ''}，取用${stepOf(a.input_id)}${a.group_id ? `的 ${a.group_id} 組` : ''}`;
    }
    case 'compare': { const a = args as CallArgs['compare']; return `${COMPARE_MODE[a.mode]}，取用${stepOf(a.left_id)}${a.right_id ? `與${stepOf(a.right_id)}` : ''}`; }
    case 'align': { const a = args as CallArgs['align']; return `${ALIGN_MODE[a.mode]} ${a.window_days} 日內，取 ${a.take} 筆，取用${stepOf(a.input_id)}與${stepOf(a.events_id)}`; }
    case 'summary': { const a = args as CallArgs['summary']; return `${describeFilter(a.filter, labels, anchor)} → ${OP_LABELS[a.op]}`; }
    case 'before_after': {
      const a = args as CallArgs['before_after'];
      return `${describeFilter(a.series, labels, anchor)}；以「${describeFilter(a.event, labels, anchor)}」為事件，前後各取 ${a.take} 筆（${a.window_days} 日內）`;
    }
    case 'finish': { const a = args as CallArgs['finish']; return `採用 ${a.result_ids.length} 個結果，以「${LAYOUT_LABELS[a.layout_enum]}」呈現`; }
    case 'wiki_read': { const a = args as CallArgs['wiki_read']; return `已驗證頁面 ${a.page_id}`; }
  }
}

/** One-line program result for a step receipt. */
export function outputSummary(result: LocalResult): string {
  if (result.status !== 'ok') return STATUS_LABELS[result.status];
  switch (result.kind) {
    case 'set': return `${result.recordIds.length} 筆紀錄`;
    case 'groups': return `${result.groups.length} 組`;
    case 'alignment': return `${result.pairs.length} 組配對`;
    case 'statistic': case 'comparison':
      if (result.value) return `${formatExact(result.value).text} ${unitLabel(result.unit)}`.trim();
      if (result.referenceRows.length) return `${result.referenceRows.filter(row => row.status === 'high' || row.status === 'low').length}／${result.referenceRows.length} 筆超出範圍`;
      return '無數值';
  }
}

/** first: before the first live question; withdrawn: the person withdrew it;
 * new_key: reconnected with a different key, which may be another account. */
export type AttestationReason = 'first' | 'withdrawn' | 'new_key';
export type AttestationState =
  | { kind: 'needed'; reason: AttestationReason }
  | { kind: 'confirmed'; confirmedAt: string };
/** What the caller stores locally after the person confirms the account settings. */
export interface AttestationRecord { keyId: string; confirmedAt: string; withdrawn: boolean }

/** AI questions are allowed only in the confirmed state. Re-asks only after a
 * withdrawal or when the connected key differs from the one confirmed. */
export function attestationStatus(record: AttestationRecord | null, currentKeyId: string): AttestationState {
  if (!record) return { kind: 'needed', reason: 'first' };
  if (record.withdrawn) return { kind: 'needed', reason: 'withdrawn' };
  if (record.keyId !== currentKeyId) return { kind: 'needed', reason: 'new_key' };
  return { kind: 'confirmed', confirmedAt: record.confirmedAt };
}
