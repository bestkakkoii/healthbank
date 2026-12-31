// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { useId, useState } from 'react';
import { difference } from '../ResultList';
import { TrendChart } from '../TrendChart';
import { MultiIndicator, LipidCalculation } from '../AnalysisTools';
import { yearLabel } from '../model';
import { Icon, Modal } from '../ui';
import { useWorkspaceContext } from '../workspace-context';

export default function TrendsView() {
  const { Panel, configurableKeys, controlsBusy, groupNames, groups, report, setDetail, setSelectedGroupId, setYear, settings, toggleFavorite, trendGroup, year, years } = useWorkspaceContext();
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(0);
  const [filter, setFilter] = useState(false);
  const list = useId();
  function choose(id: string) {
    setSelectedGroupId(id);
    setSearch('');
    setExpanded(false);
  }
  const latest = trendGroup?.records[0];
  const matches = groups.filter(g => [g.name, g.abbreviation, groupNames.get(g.id)?.name, groupNames.get(g.id)?.englishName].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return (<>
                <><Panel
                  title="單項數值趨勢"
                  subtitle="同一項目與單位，按實際時間比較"
                  className="trend-panel"
                >
                  <div className="trend-picker">
                    <div className="item-picker" onBlur={event => {
                      if (!event.currentTarget.contains(event.relatedTarget)) { setExpanded(false); setSearch(''); }
                    }}>
                      <input type="search" role="combobox" aria-label="選擇檢查項目" placeholder="選擇檢查項目"
                        aria-expanded={expanded} aria-controls={list} aria-autocomplete="list"
                        aria-activedescendant={expanded && matches[active] ? list + '-' + String(active) : undefined}
                        value={search} onFocus={() => { setExpanded(true); setActive(0); }} onClick={() => setExpanded(true)}
                        onChange={e => { setSearch(e.target.value); setActive(0); setExpanded(true); }}
                        onKeyDown={event => {
                          if (event.nativeEvent.isComposing) return;
                          if (event.key === 'Escape') { event.preventDefault(); setExpanded(false); setSearch(''); }
                          if (event.key === 'Enter' && expanded && matches[active]) { event.preventDefault(); choose(matches[active].id); }
                          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                            event.preventDefault();
                            const next = expanded ? Math.max(0, Math.min(matches.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))) : 0;
                            setActive(next); setExpanded(true);
                            requestAnimationFrame(() => document.getElementById(list + '-' + String(next))?.scrollIntoView({ block: 'nearest' }));
                          }
                        }} />
                      <div className="item-options" role="listbox" id={list} hidden={!expanded}>
                        {matches.map((g, index) => <button type="button" role="option" tabIndex={-1} key={g.id}
                          id={list + '-' + String(index)} aria-selected={index === active}
                          onMouseDown={event => event.preventDefault()} onClick={() => choose(g.id)}>
                          {groupNames.get(g.id)?.name ?? g.name} · {g.unit}
                        </button>)}
                        {!matches.length && <p>找不到這個項目</p>}
                      </div>
                    </div>
                    <button className="button secondary" onClick={() => setFilter(true)}>篩選</button>
                  </div>
                  {year !== 'all' && <button className="filter-chip" onClick={() => setYear('all')}>{yearLabel(year)} ×</button>}
                  {filter && <Modal title="篩選" onClose={() => setFilter(false)}>
                    <form className="form-stack" onSubmit={e => {
                      e.preventDefault();
                      const choice = new FormData(e.currentTarget).get('year');
                      if (typeof choice === 'string') setYear(choice);
                      setFilter(false);
                    }}>
                      <label className="field">年份<select name="year" defaultValue={year}><option value="all">全部年度</option>
                        {years.map(y => <option key={y} value={y}>{yearLabel(y)}</option>)}</select></label>
                      <button className="button primary">套用</button>
                      <button type="button" className="button secondary" onClick={() => { setYear('all'); setFilter(false); }}>還原預設</button>
                    </form>
                  </Modal>}
                  {trendGroup?.records.length ? (
                    <>
                      <div className="trend-item-heading">
                        <h3>{groupNames.get(trendGroup.id)?.name ?? trendGroup.name}</h3>
                        {latest && <p className="trend-change">最近一次 {latest.result} {latest.unit === '無單位' ? '' : latest.unit}，{difference(latest, trendGroup.records.find(r => r.exam_date && r.exam_date < latest.exam_date))}{latest.reference_status === 'within' ? '，在原院參考範圍內' : latest.reference_status === 'high' ? '，高於原院參考範圍' : latest.reference_status === 'low' ? '，低於原院參考範圍' : ''}。</p>}
                      </div>
                      <TrendChart
                        key={trendGroup.id}
                        group={trendGroup}
                        override={settings.overrides[trendGroup.configurationKey]}
                        onDetail={setDetail}
                      />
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
