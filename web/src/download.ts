// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

function showDownloadError() {
  // A modal makes the rest of the document inert, including global notices.
  const host = document.querySelector('dialog[open]') ?? document.body;
  const notice = document.createElement('div');
  notice.className = 'notice notice-error download-notice';
  notice.setAttribute('role', 'alert');
  const trigger = document.activeElement;
  if (trigger && trigger.getBoundingClientRect().top > window.innerHeight / 2)
    notice.classList.add('download-notice-top');
  host.append(notice);
  notice.textContent = '無法建立下載檔案，請再試一次。';
  window.setTimeout(() => notice.remove(), 10000);
}

// True only means the browser accepted the link activation, not that it saved the file.
export function downloadBlob(create: () => Blob, filename: string): boolean {
  document.querySelector('.download-notice')?.remove();
  let url: string | undefined;
  let anchor: HTMLAnchorElement | undefined;
  try {
    const blob = create();
    url = URL.createObjectURL(blob);
    anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    const accepted = anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    if (!accepted) return false;
    // Delay cleanup only for a started download so the browser can consume it.
    const started = url;
    window.setTimeout(() => URL.revokeObjectURL(started), 60000);
    url = undefined;
    return true;
  } catch {
    showDownloadError();
    return false;
  } finally {
    anchor?.remove();
    if (url !== undefined) URL.revokeObjectURL(url);
  }
}

export function downloadBytes(bytes: Uint8Array, filename: string, type: string): boolean {
  return downloadBlob(() => new Blob([new Uint8Array(bytes)], { type }), filename);
}

export function downloadText(text: string, filename: string, mime: string): boolean {
  const type = /charset=/i.test(mime) ? mime : `${mime};charset=utf-8`;
  return downloadBlob(() => new Blob([text], { type }), filename);
}
