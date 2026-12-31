// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

// Revisited views can retain an already-expanded section.
export async function openDisclosure(locator) {
  if (!await locator.evaluate(element => element.open)) await locator.locator(':scope > summary').click();
}
