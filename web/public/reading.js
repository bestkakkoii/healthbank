// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
try {
  const size = localStorage.getItem('reading-size');
  if (['1','1.15','1.3'].includes(size)) document.documentElement.style.setProperty('--reading', size);
} catch {}
