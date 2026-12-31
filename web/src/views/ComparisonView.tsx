// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { useState, useSyncExternalStore, useTransition } from 'react';
import { ResultRow } from '../ResultList';
import { ComparisonTable } from '../ComparisonTable';
import { Copyright, Icon, Legend } from '../ui';
import { useWorkspaceContext } from '../workspace-context';

const desktop = matchMedia('(min-width: 900px)');
function subscribe(fn: () => void) {
  desktop.addEventListener('change', fn);
  return () => desktop.removeEventListener('change', fn);
}

export default function ComparisonView() {
  const large = useSyncExternalStore(subscribe, () => desktop.matches);
  const [override, setOverride] = useState<boolean>();
  const table = override ?? large;
  const [switching, switchMode] = useTransition();
  const { Panel, configurableKeys, controlsBusy, filteredGroups, granularity, openTrend, resetFilters, setBaseline, setDetail, setGranularity, settings, terminology, toggleFavorite, toolbar } = useWorkspaceContext();
  return (<>
                <Panel
                  title="歷年檢驗數值"
                  subtitle={`${filteredGroups.length} 個項目 · ${filteredGroups.reduce((sum, group) => sum + group.records.length, 0)} 筆結果 · 日期為列，檢驗項目為欄`}
                  className="comparison-panel"
                >
                  {toolbar(<div className="mode-switch" role="group" aria-label="顯示方式">
                    <button aria-pressed={!table} onClick={() => switchMode(() => setOverride(false))}>卡片</button>
                    <button aria-pressed={table} onClick={() => switchMode(() => setOverride(true))}>表格</button>
                  </div>)}
                  <div className="table-switch">
                    {table && (                    <div className="segmented-control" role="group" aria-label="日期列分組方式">
                      <button
                        aria-pressed={granularity === 'year'}
                        className={granularity === 'year' ? 'selected' : ''}
                        onClick={() => setGranularity('year')}
                      >
                        年度分組
                      </button>
                      <button
                        aria-pressed={granularity === 'date'}
                        className={granularity === 'date' ? 'selected' : ''}
                        onClick={() => setGranularity('date')}
                      >
                        日期清單
                      </button>
                    </div>
)}
                  </div>
                  {switching && <p role="status">正在整理檢查結果，請稍候。</p>}
                  {table && <>
                  <div className="table-meta">
                    <Legend />
                    <span>↑／↓ 為參考區間比較；「原院異常」保留官網標記</span>
                  </div>
                  </>}
                  {filteredGroups.length && !table ? <div className="result-list">{filteredGroups.map(group => {
                    const latest = group.records[0];
                    if (!latest) return null;
                    const previous = group.records.find(r => r.exam_date && r.exam_date < latest.exam_date);
                    return <ResultRow key={group.id} record={latest} previous={previous} />;
                  })}</div> : filteredGroups.length ? (
                    <ComparisonTable
                      groups={filteredGroups}
                      terminology={terminology}
                      favorites={settings.favorites}
                      granularity={granularity}
                      saving={controlsBusy}
                      configurableKeys={configurableKeys}
                      onFavorite={toggleFavorite}
                      onDetail={setDetail}
                      onTrend={openTrend}
                      onConfigure={setBaseline}
                    />
                  ) : (
                    <div className="quiet-empty">
                      <Icon name="search" size={30} />
                      <h3>沒有符合條件的檢驗項目</h3>
                      <button className="button secondary" onClick={resetFilters}>
                        清除篩選條件
                      </button>
                    </div>
                  )}
                  <div className="table-footer">
                    <span>「—」表示未取得資料；不同日期、同日多筆結果皆分開保留。</span>
                    <Copyright />
                    <span id="comparison-print-tip">
                      列印時每段最多 4 個檢驗項目欄，分段換頁並重複日期與欄名；可先篩選類別或關注項目。
                    </span>
                  </div>
                </Panel>
  </>);
}
