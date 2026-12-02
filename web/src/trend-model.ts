// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import type { LabRecord } from './api';
import { isExact, type ExactRecord } from './model.ts';

export type DateScale = 'elapsed' | 'ordinal';
export function dateTime(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Number.NaN;
  const time = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date ? time : Number.NaN;
}
// Round axis values (steps of 1, 2, 2.5 or 5 × 10ⁿ) read far more easily than an
// evenly divided padded range such as 68.4 / 136.8 / 205.2. The returned ticks
// cover [min, max]; callers widen the domain to them, so points keep exact positions.
export function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min;
  if (!(span > 0) || !Number.isFinite(span)) return [min, max];
  const rough = span / Math.max(1, count - 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * power).find(candidate => candidate >= rough * (1 - 1e-9)) ?? 10 * power;
  const first = Math.floor(min / step + 1e-9) * step, last = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let index = 0; first + index * step <= last + step * 1e-9 && index <= 50; index++) ticks.push(Number((first + index * step).toPrecision(12)));
  return ticks;
}
// Axis labels on year or month starts (2024, 2024/04) instead of evenly divided
// instants such as 2023/11/30. Only labels move; observations keep real dates.
export function calendarTicks(minX: number, maxX: number, maxTicks: number): { dates: string[]; yearly: boolean } {
  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || maxX <= minX) return { dates: [], yearly: false };
  const start = new Date(minX);
  for (const step of [1, 2, 3, 6, 12, 24, 60, 120]) {
    const dates: string[] = [];
    for (let month = start.getUTCFullYear() * 12 + start.getUTCMonth(); ; month++) {
      const time = Date.UTC(Math.floor(month / 12), month % 12, 1);
      if (time > maxX || dates.length > maxTicks) break;
      if (time >= minX && month % step === 0) dates.push(new Date(time).toISOString().slice(0, 10));
    }
    if (dates.length >= 2 && dates.length <= maxTicks) return { dates, yearly: step >= 12 };
  }
  return { dates: [], yearly: false };
}
export interface TrendBucket {
  date: string;
  records: LabRecord[];
  exact: ExactRecord[];
  low: number | null;
  high: number | null;
}
export interface TrendLink {
  from: string;
  to: string;
  fromValue: number;
  toValue: number;
  ambiguous: boolean;
}
// Bucket by date, NOT by record count. Identical values may share coordinates;
// all source rows remain selectable. No mean/median or intra-day order is invented.
export function trendGeometry(records: LabRecord[]): { buckets: TrendBucket[]; links: TrendLink[] } {
  const dates = new Map<string, LabRecord[]>();
  for (const record of records) {
    if (!Number.isFinite(dateTime(record.exam_date))) continue;
    const rows = dates.get(record.exam_date) ?? [];
    rows.push(record); dates.set(record.exam_date, rows);
  }
  const buckets = [...dates.entries()].toSorted(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => {
    const exact = rows.filter(isExact);
    let low: number | null = null, high: number | null = null;
    for (const row of exact) {
      low = low === null ? row.numeric_value : Math.min(low, row.numeric_value);
      high = high === null ? row.numeric_value : Math.max(high, row.numeric_value);
    }
    return { date, records: rows, exact, low, high };
  });
  const links: TrendLink[] = [];
  for (let index = 1; index < buckets.length; index++) {
    const a = buckets[index - 1], b = buckets[index];
    if (!a || !b || a.low === null || a.high === null || b.low === null || b.high === null) continue;
    const ambiguous = a.low !== a.high || b.low !== b.high || a.exact.length !== a.records.length || b.exact.length !== b.records.length;
    links.push({ from: a.date, to: b.date, fromValue: a.low, toValue: b.low, ambiguous });
    if (a.low !== a.high || b.low !== b.high)
      links.push({ from: a.date, to: b.date, fromValue: a.high, toValue: b.high, ambiguous: true });
  }
  return { buckets, links };
}
export function createDatePosition(dates: string[], domain: readonly [number, number], mode: DateScale): (date: string) => number {
  const indices = new Map(dates.map((date, index) => [date, index]));
  return (date: string) => {
    if (mode === 'ordinal') {
      const index = indices.get(date);
      return index === undefined ? Number.NaN : dates.length < 2 ? 0.5 : index / (dates.length - 1);
    }
    const [start, end] = domain;
    return start === end ? 0.5 : (dateTime(date) - start) / (end - start);
  };
}
