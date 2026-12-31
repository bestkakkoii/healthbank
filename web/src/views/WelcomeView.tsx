// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { Icon } from '../ui';
import { useWorkspaceContext } from '../workspace-context';

function WelcomeIntro() {
  return <><span className="section-kicker">一眼看懂，長期追蹤</span><h2>您的檢驗紀錄，<br/>值得更清楚的呈現。</h2><p>登入一次，資料會自動取得並整理成年度比較、個別趨勢與個人化參考基準，之後開啟就能直接看。</p></>;
}

// Public text only. Controls mount after the initial identity check.
export function WelcomePreview() {
  return <div className="app-shell" aria-busy="true">
    <div className="main-shell">
      <header className="topbar"><b role="status">正在開啟健康工作站…</b></header>
      <main className="main-content">
        <div className="page-heading">
          <div>
            <span className="eyebrow workspace-eyebrow">健康映覽 · 醫療資料工作區</span>
            <h1>檢驗總覽<span className="title-dot">.</span></h1>
            <p>將每一次檢驗，放回完整的時間脈絡。</p>
          </div>
          <div className="heading-actions" aria-hidden="true">
            <div className="sync-status"><span className="sync-status-text"><b>正在確認使用階段…</b></span></div>
          </div>
        </div>
        <section className="welcome-panel">
          <div className="welcome-copy"><WelcomeIntro /></div>
        </section>
      </main>
    </div>
  </div>;
}

export default function WelcomeView() {
  const { controlsBusy, openDemo, openImport, openLogin } = useWorkspaceContext();
  return (<>
            <section className="welcome-panel">
              <div className="welcome-copy">
                <WelcomeIntro />
                <div className="welcome-actions">
                  <button className="button primary large-button" onClick={openLogin} disabled={controlsBusy}>
                    <Icon name="login" />
                    登入健康存摺
                  </button>
                  <button
                    className="button secondary large-button"
                    onClick={openImport}
                    disabled={controlsBusy}
                  >
                    <Icon name="upload" />
                    匯入已下載網頁
                  </button>
                </div>
                <button
                  className="text-button demo-link"
                  onClick={() => void openDemo()}
                  disabled={controlsBusy}
                >
                  先看看功能示範 <span>合成資料</span>
                  <Icon name="arrow" size={17} />
                </button>
              </div>
              <div className="welcome-illustration" aria-hidden="true">
                <div className="illustration-top">
                  <div className="illustration-dot" />
                  <span>每一筆，都有脈絡</span>
                  <Icon name="trend" />
                </div>
                <div className="illustration-grid">
                  <span>檢驗項目</span>
                  <span>2024</span>
                  <span>2025</span>
                  <span>2026</span>
                  {['腎功能', '血脂', '血糖', '血液常規'].map((label, index) => (
                    <div className="illustration-row" key={label}>
                      <span>{label}</span>
                      <i className={index === 1 ? 'illustration-warm' : ''} />
                      <i className={index === 2 ? 'illustration-warm' : ''} />
                      <i />
                    </div>
                  ))}
                </div>
                <div className="illustration-bottom">
                  <Icon name="check" size={17} />
                  <span>年度比較 · 趨勢檢視 · 個人基準</span>
                </div>
              </div>
              <div className="welcome-features">
                <div>
                  <Icon name="table" />
                  <b>完整比較</b>
                  <span>同日多筆、不同院所，都保留。</span>
                </div>
                <div>
                  <Icon name="trend" />
                  <b>清晰趨勢</b>
                  <span>依實際日期，呈現數值變化。</span>
                </div>
                <div>
                  <Icon name="settings" />
                  <b>個人基準</b>
                  <span>依實際項目新增，跨裝置同步。</span>
                </div>
              </div>
            </section>
  </>);
}
