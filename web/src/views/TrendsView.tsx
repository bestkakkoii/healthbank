// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { TrendChart } from '../TrendChart';
import { MultiIndicator, LipidCalculation } from '../AnalysisTools';
import { categoryLabel, yearLabel } from '../model';
import { Icon } from '../ui';
import { useWorkspaceContext } from '../workspace-context';

export default function TrendsView() {
  const { Panel, categories, configurableKeys, controlsBusy, groupNames, groups, report, selectedGroup, setBaseline, setDetail, setSelectedGroupId, setYear, settings, toggleFavorite, trendGroup, year, years } = useWorkspaceContext();
  return (<>
                <><Panel
                  title="單項數值趨勢"
                  subtitle="同一項目與單位，按實際時間比較"
                  action={
                    selectedGroup &&
                    configurableKeys.includes(selectedGroup.configurationKey) && (
                      <button
                        className="button secondary"
                        onClick={() => setBaseline(selectedGroup)}
                        disabled={controlsBusy}
                      >
                        <Icon name="settings" size={18} />
                        設定此項基準
                      </button>
                    )
                  }
                >
                  <div className="trend-selectors">
                    <label className="field">
                      檢驗項目
                      <select
                        value={selectedGroup?.id ?? ''}
                        onChange={(event) => setSelectedGroupId(event.target.value)}
                      >
                        {categories.map((value) => (
                          <optgroup key={value} label={categoryLabel(value)}>
                            {groups
                              .filter((group) => group.category === value)
                              .map((group) => (
                                <option key={group.id} value={group.id}>
                                  {groupNames.get(group.id)?.name ?? group.name}{groupNames.get(group.id)?.englishName ? ` / ${groupNames.get(group.id)?.englishName}` : ''} · {group.unit}
                                </option>
                              ))}
                          </optgroup>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      顯示年度
                      <select value={year} onChange={(event) => setYear(event.target.value)}>
                        <option value="all">全部年度</option>
                        {years.map((value) => (
                          <option key={value} value={value}>
                            {yearLabel(value)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {trendGroup?.records.length ? (
                    <>
                      <div className="trend-item-heading">
                        <div>
                          <span>{categoryLabel(trendGroup.category)}</span>
                          <h3>{groupNames.get(trendGroup.id)?.name ?? trendGroup.name}</h3>
                          {groupNames.get(trendGroup.id)?.englishName && <p className="terminology-english" lang="en">{groupNames.get(trendGroup.id)?.englishName}</p>}
                          <p>
                            {trendGroup.abbreviation} · {trendGroup.unit}
                          </p>
                        </div>
                        <button
                          className={`button ${settings.favorites.includes(trendGroup.configurationKey) ? 'favorite-active' : 'secondary'}`}
                          onClick={() => toggleFavorite(trendGroup.configurationKey)}
                          disabled={
                            controlsBusy || !configurableKeys.includes(trendGroup.configurationKey)
                          }
                        >
                          <Icon name="star" size={18} />
                          {settings.favorites.includes(trendGroup.configurationKey)
                            ? '已加入關注'
                            : '加入關注'}
                        </button>
                      </div>
                      <TrendChart
                        key={trendGroup.id}
                        group={trendGroup}
                        override={settings.overrides[trendGroup.configurationKey]}
                        onDetail={setDetail}
                      />
                    </>
                  ) : (
                    <div className="quiet-empty">
                      <Icon name="calendar" size={30} />
                      <h3>選擇的年度沒有此項檢驗資料</h3>
                      <button className="button secondary" onClick={() => setYear('all')}>
                        查看全部年度
                      </button>
                    </div>
                  )}
                </Panel>
                <MultiIndicator groups={groups.map(group => ({ ...group, records: year === 'all' ? group.records : group.records.filter(record => record.exam_date.startsWith(year)) }))} settings={settings} onDetail={setDetail} />
                <LipidCalculation records={report.records} /></>
  </>);
}
