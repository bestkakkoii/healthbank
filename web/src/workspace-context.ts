// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { createContext, use } from 'react';
import type { useWorkspace } from './use-workspace';
export const Workspace = createContext<ReturnType<typeof useWorkspace> | null>(null);
export function useWorkspaceContext() {
  const value = use(Workspace);
  if (!value) throw new Error('Workspace missing');
  return value;
}
