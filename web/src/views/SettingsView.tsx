// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { memo, useRef, useState } from 'react';
import { api, ApiError, readableError, type CatalogItem, type ItemOverride, type Settings, type Theme } from '../api';
import { useAnalysis } from '../AnalysisContext';
import { defaultAnalysis } from '../clinical-comparison';
import { clearRememberedLogin } from '../Dialogs';
import { DeviceHealthCache } from '../DeviceHealthCache';
import { groupTerminology, type TerminologyIndex } from '../terminology-display';
import { categoryLabel, downloadText, referenceLabel, referenceTemplateLabel, rulePreview, type MeasurementGroup } from '../model';
import { Icon, Modal, type IconName } from '../ui';
import { useWorkspaceContext } from '../workspace-context';

// Keep the rule explanations stable while appearance writes toggle the action buttons.
const BaselineDescription = memo(function BaselineDescription({ group, item, terminology, override }: {
  group: MeasurementGroup;
  item: CatalogItem | undefined;
  terminology: TerminologyIndex;
  override: ItemOverride | undefined;
}) {
  const { englishName } = groupTerminology(group, terminology);
  const rule = rulePreview(item?.default_rule);
  const template = item?.default_reference;
  const bounds = [...new Set(rule.bands.flatMap((band) => [band.lower, band.upper]))]
    .filter((value): value is string => value !== null);
  return <>
    <div className="configuration-name">
      <span>{categoryLabel(group.category)} · {item?.builtin ? '內建項目' : '新增項目'}</span>
      <b>{group.name}</b>
      {englishName && <span className="terminology-english" lang="en">{englishName}</span>}
      <small>
        {group.abbreviation} · {group.unit}
        {!!item?.order_codes.length && ` · ${item.order_codes.join('／')}`}
      </small>
      <div
        className={`configuration-status ${override?.enabled ? 'customized' : ''}`}
      >
        {override?.enabled ? '使用個人設定' : override ? '個人設定已停用，使用預設規則' : '使用預設規則'}
      </div>
    </div>
    <div className="configuration-reference">
      <span>
        {rule.bands.length ? '預設來源分類' : template ? '內建參考範本' : '預設判讀'}
      </span>
      <b>
        {rule.bands.length
          ? `${rule.bands.length} 個分級區間`
          : template
            ? referenceTemplateLabel(template)
            : rule.kind === 'qualitative_reference'
              ? '定性／半定量標記'
              : rule.kind === 'unclassified'
                ? '保留原始結果，不強制分級'
                : '依各筆原院參考值'}
      </b>
      {rule.bands.length > 0 && <small>分類界限：{bounds.join('、')} {rule.unit || group.unit}</small>}
      {rule.scopeLabel && <small className="grading-context-label">{rule.scopeLabel}</small>}
      {(rule.conditions.length > 0 || rule.applicabilityNote) && <details className="grading-context-notes"><summary>預設規則適用條件</summary>
        {rule.applicabilityNote && <p>{rule.applicabilityNote}</p>}
        {rule.conditions.length > 0 && <ul>{rule.conditions.map((condition, index) => <li key={index}>{condition}</li>)}</ul>}
      </details>}
      {!rule.bands.length && template && !template.automatic_fallback_allowed && (
        <small>參考範本，須確認適用條件；不自動取代原院基準。</small>
      )}
      {!!item?.alert_rules.length && <small>另有 {item.alert_rules.length} 組獨立警示</small>}
      {override?.enabled && (
        <small>
          <strong>目前個人設定：</strong>
          {override.bands?.length
            ? `${override.bands.length} 個自訂分級區間`
            : referenceLabel({
                reference_low: override.reference_low ?? null,
                reference_high: override.reference_high ?? null,
                reference_text: '',
              })}
        </small>
      )}
      <small>
        {group.records[0]
          ? `最近原院參考值：${referenceLabel(group.records[0])}`
          : '本次尚無檢驗結果'}
      </small>
    </div>
  </>;
});

function RestoreSettings() {
  const { commitSettings, controlsBusy, persisted, settings, sessionGeneration, setMessage, setError } = useWorkspaceContext();
  const analysis = useAnalysis();
  const input = useRef<HTMLInputElement>(null);
  const [candidate, setPending] = useState<{ value: Settings; generation: number } | null>(null);
  const [working, setWorking] = useState(false);
  const pending = candidate?.value;
  const [hint, setHint] = useState('');
  const wrongFile = '請選擇「匯出目前設定」產生的 JSON 檔（上限 256 KiB）。目前設定未變更。';
  async function preview(file: File) {
    const generation = sessionGeneration.current;
    setHint('');
    setError('');
    setMessage('');
    setWorking(true);
    try {
      const next = await api.previewSettings(file);
      if (!input.current?.isConnected || generation !== sessionGeneration.current) return;
      if (next) setPending({ value: next, generation });
      else setHint(wrongFile);
    } catch (error) {
      if (!input.current?.isConnected || generation !== sessionGeneration.current) return;
      if (error instanceof ApiError && error.code === 'invalid_settings') setHint(wrongFile);
      else setError(readableError(error));
    }
    finally { setWorking(false); }
  }
  async function restore(next: Settings) {
    setWorking(true);
    try {
      if (candidate?.generation !== sessionGeneration.current || settings.revision !== next.revision) throw new Error('設定已變更，請重新選擇檔案。');
      await commitSettings(next, true, saved => {
        analysis?.setPreferences(saved.analysis ?? defaultAnalysis());
        setMessage('已還原設定。');
      });
    } catch (error) { setError(readableError(error)); }
    finally { setWorking(false); setPending(null); }
  }
  return <>
    <button type="button" className="button secondary" disabled={working || controlsBusy}
      onClick={() => input.current?.click()}>還原設定</button>
    <input hidden ref={input} type="file" accept=".json,application/json" aria-label="選擇設定 JSON" onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) void preview(file);
    }} />
    {hint && <p role="status">{hint}</p>}
    {pending && <Modal title="確認還原設定" busy={working} onClose={() => setPending(null)}>
      <p>將取代目前的外觀、關注項目、個人基準與判讀條件。檢驗紀錄不會變更。</p>
      <p>外觀：{{ light: '淺色', dark: '深色', system: '跟隨系統' }[pending.theme]}、字級 {Math.round(pending.font_scale * 100)}%、關注 {pending.favorites.length} 項、個人基準 {Object.keys(pending.overrides).length} 項。</p>
      <p>{persisted ? '會同步至目前登入的帳號。' : '只在這次瀏覽期間生效。'}</p>
      <div className="button-row">
        <button type="button" className="button secondary" disabled={working} onClick={() => setPending(null)}>取消</button>
        <button type="button" className="button primary" disabled={working || controlsBusy} onClick={() => { void restore(pending); }}>確認還原</button>
      </div>
    </Modal>}
  </>;
}

export default function SettingsView() {
  const { appearanceBusy, Panel, auto, builtinCount, catalog, catalogByKey, changeAppearance, configuredGroups, controlsBusy, customBaselineCount, deviceCache, logout, persisted, resetFilters, saveOverride, setBaseline, setError, setMessage, setRestoreBaselinesError, setRestoreBaselinesOpen, settings, terminology, toolbar, visibleConfigurationGroups, workBusy } = useWorkspaceContext();
  return (<>
            <>
              <DeviceHealthCache cache={deviceCache} disabled={workBusy || auto.running} />
              <div className="panel analysis-tools"><h2>同步設定管理</h2><p>不包含原始帳密、生日、檢驗結果或個人用藥紀錄；假名化設定仍可連結同一使用者。</p>
                <button className="button secondary" onClick={() => downloadText(JSON.stringify(settings), 'healthbank-設定.json', 'application/json')}>匯出目前設定</button>
                <RestoreSettings />
                {persisted && <button className="button secondary" disabled={controlsBusy} onClick={() => {
                  if (window.confirm('刪除伺服器上此使用者的全部設定，並使本站所有裝置登出？此操作不能復原。瀏覽器記住的資料及營運者備份不會由此一併清除。')) void logout(true);
                }}>刪除伺服器設定並登出所有裝置</button>}
              </div>
              <div className="settings-columns">
                <Panel title="閱讀與外觀" subtitle="依使用裝置與閱讀習慣調整">
                  <div className="setting-block">
                    <h3>顯示模式</h3>
                    <div className="theme-choices">
                      {(
                        [
                          { value: 'light', label: '淺色', icon: 'sun' },
                          { value: 'dark', label: '深色', icon: 'moon' },
                          { value: 'system', label: '跟隨系統', icon: 'monitor' },
                        ] as { value: Theme; label: string; icon: IconName }[]
                      ).map((option) => (
                        <button
                          className={`theme-choice ${settings.theme === option.value ? 'selected' : ''}`}
                          key={option.value}
                          onClick={() => changeAppearance({ theme: option.value })}
                          aria-pressed={settings.theme === option.value}
                          disabled={appearanceBusy}
                        >
                          <Icon name={option.icon} size={24} />
                          <span>{option.label}</span>
                          {settings.theme === option.value && <Icon name="check" size={15} />}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setting-block">
                    <h3>閱讀字級</h3>
                    <div className="font-choices">
                      {[
                        { scale: 1, label: '標準' },
                        { scale: 1.1, label: '較大' },
                        { scale: 1.2, label: '加大' },
                        { scale: 1.5, label: '特大（150%）' },
                        { scale: 2, label: '最大（200%）' },
                      ].map((option) => (
                        <button
                          className={settings.font_scale === option.scale ? 'selected' : ''}
                          key={option.scale}
                          style={{ fontSize: `${option.scale}rem` }}
                          onClick={() => changeAppearance({ font_scale: option.scale })}
                          aria-pressed={settings.font_scale === option.scale}
                          disabled={appearanceBusy}
                        >
                          Aa <span>{option.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </Panel>
                <Panel title="資料與同步" subtitle="設定與檢驗結果分別處理">
                  <dl className="storage-description">
                    <div>
                      <dt>個人基準、關注與外觀</dt>
                      <dd>
                        {persisted
                          ? '已透過官網身分驗證，設定會儲存並跨裝置同步。'
                          : '尚未透過官網身分驗證，設定僅供目前使用階段。'}
                      </dd>
                    </div>
                    <div>
                      <dt>檢驗結果</dt>
                      <dd>伺服器只在目前使用階段處理。裝置健康快取須另外明確同意；已同意的本機快取會在登出後保留，可在上方個別或全部清除。</dd>
                    </div>
                    <div>
                      <dt>登入欄位</dt>
                      <dd>證號與健保卡號依您的選擇記在這部裝置；密碼由瀏覽器密碼管理器處理。</dd>
                    </div>
                  </dl>
                  <button
                    className="button secondary"
                    onClick={() => {
                      try {
                        clearRememberedLogin();
                        setMessage('這部裝置記住的證號與健保卡號已清除；密碼管理員的密碼不受影響。');
                      } catch (failure) { setError(readableError(failure)); }
                    }}
                  >
                    <Icon name="trash" size={18} />
                    清除本機記住的登入欄位
                  </button>
                </Panel>
              </div>
              <Panel
                title="個人檢驗基準"
                subtitle={`內建 ${builtinCount} 組，合計 ${configuredGroups.length} 組設定。未匯入資料也可查看與調整；新項目會自動補入。`}
                action={
                  <button
                    className="button secondary"
                    disabled={controlsBusy || customBaselineCount === 0}
                    onClick={() => {
                      setRestoreBaselinesError('');
                      setRestoreBaselinesOpen(true);
                    }}
                  >
                    還原全部預設基準
                    {customBaselineCount > 0 && <span>（{customBaselineCount} 項）</span>}
                  </button>
                }
              >
                <div className="settings-persistence">
                  <Icon name={persisted ? 'check' : 'info'} size={18} />
                  {persisted
                    ? '設定已連結已驗證的登入身分，手機與電腦共用同一套設定。'
                    : '目前設定尚未跨裝置保存。透過健康存摺登入後，可儲存個人設定。'}
                </div>
                {toolbar}
                {catalog.terminology_notice && <p className="helper-text">{catalog.terminology_notice}</p>}
                {visibleConfigurationGroups.length ? (
                  <div className="configuration-list" style={{ contentVisibility: 'auto', containIntrinsicBlockSize: `auto ${visibleConfigurationGroups.length * 290}px` }}>
                    {visibleConfigurationGroups.map((group) => {
                      const item = catalogByKey.get(group.configurationKey);
                      const override = settings.overrides[group.configurationKey];
                      return (
                        <div className="configuration-row" key={group.configurationKey}>
                          <BaselineDescription group={group} item={item} terminology={terminology} override={override} />
                          <div className="configuration-actions">
                            <button
                              className="button secondary"
                              onClick={() => setBaseline(group)}
                              disabled={controlsBusy}
                              aria-label={`檢視／編輯：${group.name}基準`}
                            >
                              <Icon name="settings" size={17} />
                              檢視／編輯
                            </button>
                            {override && (
                              <button
                                className="button quiet"
                                onClick={() => void saveOverride(group.configurationKey, null)
                                  .catch((error: unknown) => setError(readableError(error)))}
                                disabled={controlsBusy}
                                aria-label={`還原預設：${group.name}規則`}
                              >
                                還原預設
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="quiet-empty">
                    <Icon name="settings" size={30} />
                    <h3>
                      {configuredGroups.length
                        ? '沒有符合條件的項目'
                        : '內建項目目錄尚未載入'}
                    </h3>
                    <p>
                      {configuredGroups.length
                        ? '相同項目與單位沿用原設定，重新匯入不會重設您已調整的基準值。'
                        : '請查看上方錯誤訊息並重新載入網頁；顯示內建項目不需要先匯入資料。'}
                    </p>
                    {configuredGroups.length ? (
                      <button className="button secondary" onClick={resetFilters}>
                        清除篩選
                      </button>
                    ) : null}
                  </div>
                )}
              </Panel>
            </>
  </>);
}
