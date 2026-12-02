// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarTicks, dateTime, niceTicks } from '../src/trend-model.ts';

test('value axes use round steps that cover the padded range', () => {
  // Previously an evenly divided padded range: 68.4, 136.8, 205.2, 273.6.
  assert.deepEqual(niceTicks(0, 273.6, 5), [0, 100, 200, 300]);
  assert.deepEqual(niceTicks(118.7, 254.6, 5), [100, 150, 200, 250, 300]);
  assert.deepEqual(niceTicks(5.5, 7.1, 5), [5.5, 6, 6.5, 7, 7.5]);
  assert.deepEqual(niceTicks(-12, 18, 5), [-20, -10, 0, 10, 20]);
  const ticks = niceTicks(0.0123, 0.0456, 5);
  assert.ok(ticks[0] <= 0.0123 && ticks.at(-1) >= 0.0456 && ticks.length <= 8, 'Small ranges keep exact coverage without float noise.');
  assert.ok(ticks.every(value => String(value).length <= 6), `Labels stay short: ${ticks.join(', ')}`);
  assert.deepEqual(niceTicks(5, 5, 5), [5, 5], 'A degenerate range does not loop or invent ticks.');
});

test('date axes label year or month starts instead of arbitrary instants', () => {
  const years = calendarTicks(dateTime('2023-03-14'), dateTime('2026-10-13'), 6);
  assert.deepEqual(years, { dates: ['2024-01-01', '2025-01-01', '2026-01-01'], yearly: true });
  const months = calendarTicks(dateTime('2025-01-10'), dateTime('2025-06-20'), 6);
  assert.deepEqual(months, { dates: ['2025-02-01', '2025-03-01', '2025-04-01', '2025-05-01', '2025-06-01'], yearly: false });
  const decades = calendarTicks(dateTime('1990-05-01'), dateTime('2026-01-01'), 6);
  assert.ok(decades.yearly && decades.dates.length >= 2 && decades.dates.length <= 6 && decades.dates.every(date => date.endsWith('-01-01')));
  assert.deepEqual(calendarTicks(dateTime('2025-01-01'), dateTime('2025-01-01'), 6), { dates: [], yearly: false });
});
