// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useWorkspaceContext } from '../workspace-context';

function Introduction() {
  return <section className="start-page"><h1><span aria-hidden="true">♡</span>健康映覽</h1><p>看看最近的檢查，了解數值有什麼變化。</p></section>;
}

export function WelcomePreview() {
  return <main className="start" aria-busy="true"><Introduction /></main>;
}

export default function WelcomeView() {
  const { controlsBusy, openDemo, openImport, openLogin } = useWorkspaceContext();
  return <div className="start">
    <Introduction />
    <div className="welcome-actions">
      <button className="button primary" onClick={openLogin} disabled={controlsBusy}>登入健康存摺</button>
      <button className="text-button demo-link" onClick={() => void openDemo()} disabled={controlsBusy}>看示範</button>
      <button className="text-button" onClick={openImport} disabled={controlsBusy}>匯入已下載的網頁</button>
    </div>
  </div>;
}
