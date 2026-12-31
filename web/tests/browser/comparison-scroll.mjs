// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

// The table scrolls horizontally inside a vertically scrolling document.
// WebKit's protocol scroll may leave a descendant of content-visibility:auto
// below the viewport. Scroll both ancestors before the normal action checks.
export async function revealComparisonTarget(locator) {
  await locator.evaluate(async element => {
    await globalThis.document.activeViewTransition?.finished;
    element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  });
}
