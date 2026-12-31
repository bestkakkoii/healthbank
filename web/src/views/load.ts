// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import {lazy} from 'react';
import type {View} from '../use-workspace';
const loaders = {
  data: () => import('./RecordsView'),
  comparison: () => import('./ComparisonView'),
  trends: () => import('./TrendsView'),
  settings: () => import('./SettingsView'),
};
export function preload(view: View) {
  if (view !== 'overview') void loaders[view]().catch(() => undefined);
}
export const Records = lazy(loaders.data), Comparison = lazy(loaders.comparison),
  Trends = lazy(loaders.trends), Settings = lazy(loaders.settings);
