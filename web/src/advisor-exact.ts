// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Bounded exact arithmetic. No measurement is rounded before comparison.
export interface Exact { numerator: string; denominator: string }
export interface Fraction { n: bigint; d: bigint }
function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  while (b) { const rest = a % b; a = b; b = rest; }
  return a || 1n;
}
export function fraction(n: bigint, d = 1n): Fraction {
  if (d === 0n) throw new Error('zero_denominator');
  if (d < 0n) { n = -n; d = -d; }
  const divisor = gcd(n, d);
  return { n: n / divisor, d: d / divisor };
}
export function decimal(text: string): Fraction {
  if (typeof text !== 'string' || text.length > 96) throw new Error('invalid_decimal');
  const match = /^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d{1,2}))?$/.exec(text);
  if (!match) throw new Error('invalid_decimal');
  const places = match[3] ?? '', power = Number(match[4] ?? 0) - places.length;
  if (Math.abs(power) > 80) throw new Error('invalid_decimal');
  const n = BigInt(`${match[1] === '-' ? '-' : ''}${match[2] ?? ''}${places}`);
  return power >= 0 ? fraction(n * 10n ** BigInt(power)) : fraction(n, 10n ** BigInt(-power));
}
export function add(a: Fraction, b: Fraction): Fraction { return fraction(a.n * b.d + b.n * a.d, a.d * b.d); }
export function subtract(a: Fraction, b: Fraction): Fraction { return fraction(a.n * b.d - b.n * a.d, a.d * b.d); }
export function multiply(a: Fraction, b: Fraction): Fraction { return fraction(a.n * b.n, a.d * b.d); }
export function divide(a: Fraction, b: Fraction): Fraction { return fraction(a.n * b.d, a.d * b.n); }
export function order(a: Fraction, b: Fraction): number { const n = a.n * b.d - b.n * a.d; return n < 0n ? -1 : n > 0n ? 1 : 0; }
export function exact(value: Fraction): Exact { return { numerator: String(value.n), denominator: String(value.d) }; }
export function readExact(value: Exact): Fraction { return fraction(BigInt(value.numerator), BigInt(value.denominator)); }
/** ISO civil day, independent of host timezone and DST. Unknown remains null. */
export function civilDay(value: string | null): number | null {
  if (value === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1912-01-01' || value > '2200-12-31') throw new Error('invalid_date');
  const milliseconds = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 10) !== value) throw new Error('invalid_date');
  return milliseconds / 86_400_000;
}
