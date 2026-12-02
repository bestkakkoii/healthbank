// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// antd v6 Select is a custom combobox, not a native <select>, so Playwright's
// selectOption() and inputValue() can neither drive nor read it. These helpers act
// like a user: open the named combobox, pick the option by its visible label in the
// open dropdown (scrolling a virtualised list until that option renders), and read
// the chosen label from the select's own value element (.ant-select-content, whose
// title is the selected label in antd v6). Verified against the deployed antd DOM.

const ancestorSelect = 'xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " ant-select ")][1]';

export async function antdSelectedLabel(combobox) {
  const value = combobox.locator(ancestorSelect).locator('.ant-select-content');
  return ((await value.getAttribute('title')) ?? (await value.innerText())).trim();
}

export async function chooseAntdOption(combobox, label) {
  const page = combobox.page();
  const quoted = JSON.stringify(label);
  await combobox.click();
  await combobox.and(page.locator('[aria-expanded="true"]')).waitFor();
  // Long lists are virtualised: scroll the open dropdown until the option exists.
  await page.waitForFunction(text => {
    for (const dropdown of globalThis.document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')) {
      if ([...dropdown.querySelectorAll('.ant-select-item-option')].some(option => option.getAttribute('title') === text)) return true;
      const scroller = [...dropdown.querySelectorAll('*')].find(node => node.scrollHeight > node.clientHeight + 1);
      if (scroller) scroller.scrollTop += Math.max(24, scroller.clientHeight / 2);
    }
    return false;
  }, label, { polling: 50, timeout: 10000 });
  await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .locator(`.ant-select-item-option[title=${quoted}]`).filter({ visible: true }).first().click();
  // Confirm THIS combobox now shows the label (also catches a wrong-dropdown pick).
  await combobox.locator(ancestorSelect).locator(`.ant-select-content[title=${quoted}]`).waitFor();
}
