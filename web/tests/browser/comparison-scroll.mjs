// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

// WebKit can skip scrollIntoView on a cell while its containing table is
// still outside the viewport with content-visibility:auto. Scroll the page to
// the table first, then use the laid-out cell rect. Keep normal pointer checks.
export async function showComparisonTable(page) {
  const table = page.locator('.comparison-panel .mode-switch').getByRole('button', { name: '表格', exact: true });
  await table.waitFor();
  if (await table.getAttribute('aria-pressed') !== 'true') await table.click();
  await page.locator('.comparison-screen .comparison-table').waitFor();
}

export async function revealComparisonTarget(locator) {
  await locator.evaluate(async element => {
    await globalThis.document.activeViewTransition?.finished;
    const table = element.closest('.comparison-screen');
    const frame = () => new Promise(resolve => globalThis.requestAnimationFrame(resolve));
    globalThis.scrollBy(0, table.getBoundingClientRect().top - globalThis.innerHeight / 3);
    await frame();
    await frame();
    element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const target = element.getBoundingClientRect();
    globalThis.scrollBy(0, target.top + (target.height - globalThis.innerHeight) / 2);
    await frame();
    const { top, bottom } = element.getBoundingClientRect();
    if (bottom <= 0 || top >= globalThis.innerHeight) {
      throw new Error(`Comparison target outside viewport after scroll: ${top}..${bottom}, height ${globalThis.innerHeight}, scrollY ${globalThis.scrollY}`);
    }
  });
}
