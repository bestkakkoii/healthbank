// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// shadcn/ui class composer: merges conditional classes and resolves Tailwind
// conflicts so per-feature shadcn components stay consistent with antd screens.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
