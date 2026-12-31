// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { ReportActions, ReportNotices } from '../shell/ReportTools';
import { CoverageSummary } from '../SupplementaryData';
import { recordTerminology } from '../terminology-display';
import { GradingContextLabel, GradingContextNotes } from '../GradingContextNotes';
import { categoryLabel, dateLabel, formatTime } from '../model';
import { Icon, Legend, LevelBadge } from '../ui';
import { useWorkspaceContext } from '../workspace-context';

export default function OverviewView() {
  const { Panel, attentionRecords, categories, controlsBusy, groupNames, groups, isDemo, navigate, openImport, openTrend, persisted, priorityCount, report, session, setDetail, setOnlyAbnormal, setYear, settings, terminology, uniqueDates, unknownDateCount, years } = useWorkspaceContext();
  return (<>
                <>
                  <div className="summary-grid">
                    <article className="summary-card">
                      <div className="summary-label">
                        <span>最近檢查日期</span>
                        <Icon name="calendar" />
                      </div>
                      <strong className="date-stat">{dateLabel(uniqueDates[0] ?? '')}</strong>
                      <p>共 {uniqueDates.length} 個已知檢查日期{unknownDateCount ? `；另有 ${unknownDateCount} 筆日期未提供` : ''}</p>
                    </article>
                    <article className="summary-card">
                      <div className="summary-label">
                        <span>追蹤檢驗項目</span>
                        <Icon name="file" />
                      </div>
                      <strong>
                        {groups.filter((group) => group.category !== 'metadata').length}
                        <small>項</small>
                      </strong>
                      <p>{categories.length} 個檢驗類別</p>
                    </article>
                    <article className={`summary-card ${priorityCount ? 'attention-card' : ''}`}>
                      <div className="summary-label">
                        <span>需要優先檢視</span>
                        <Icon name="alert" />
                      </div>
                      <strong>
                        {priorityCount}
                        <small>筆</small>
                      </strong>
                      <p>各項最近紀錄 · L4／L5</p>
                    </article>
                    <article className="summary-card">
                      <div className="summary-label">
                        <span>資料涵蓋年度</span>
                        <Icon name="table" />
                      </div>
                      <strong>
                        {years.length}
                        <small>年</small>
                      </strong>
                      <p>共 {report.records.length} 筆原始結果</p>
                    </article>
                  </div>
                  {report.official_query && (
                    <CoverageSummary report={report} mode={session.mode}>
                      <ReportNotices />
                    </CoverageSummary>
                  )}
                  <div className="overview-actions"><ReportActions belowCards /></div>
                  <div className="overview-columns">
                    <Panel
                      title="優先檢視"
                      subtitle="各項目最近一次的異常或原院標記"
                      action={
                        <button
                          className="text-button"
                          onClick={() => {
                            setOnlyAbnormal(true);
                            navigate('comparison');
                          }}
                        >
                          查看比較表
                          <Icon name="arrow" size={17} />
                        </button>
                      }
                      className="attention-panel"
                    >
                      {attentionRecords.length ? (
                        <><GradingContextNotes records={attentionRecords} /><div className="attention-list">
                          {attentionRecords.slice(0, 8).map((record) => (
                            <button
                              className="attention-row"
                              key={record.id}
                              onClick={() => setDetail(record)}
                            >
                              <span
                                className={`attention-marker level-surface-${record.level ?? 0}`}
                              />
                              <span className="attention-name">
                                <b>{recordTerminology(record, terminology).name}</b>
                                {recordTerminology(record, terminology).englishName && <span className="terminology-english" lang="en">{recordTerminology(record, terminology).englishName}</span>}
                                <GradingContextLabel record={record} />
                                <small>
                                  {dateLabel(record.exam_date)} ·{' '}
                                  {record.institution || categoryLabel(record.category)}
                                </small>
                              </span>
                              <span className="attention-value">
                                <strong>{record.result}</strong>
                                <small>{record.unit}</small>
                              </span>
                              <LevelBadge level={record.level} compact />
                              <Icon name="chevron" size={18} />
                            </button>
                          ))}
                        </div></>
                      ) : (
                        <div className="quiet-empty">
                          <Icon name="check" size={30} />
                          <h3>目前沒有列入優先檢視的項目</h3>
                          <p>這表示目前取得的最近紀錄未觸發上述條件，仍可在比較表查看全部結果。</p>
                        </div>
                      )}
                      {attentionRecords.length > 8 && (
                        <p className="panel-bottom-note">
                          另有 {attentionRecords.length - 8} 筆，可於年度比較中查看。
                        </p>
                      )}
                    </Panel>
                    <Panel
                      title="資料概況"
                      subtitle="目前工作階段的資料範圍"
                      className="coverage-panel"
                    >
                      <div className="coverage-years">
                        {years.map((value) => (
                          <button
                            className="coverage-year"
                            key={value}
                            onClick={() => {
                              setYear(value);
                              navigate('comparison');
                            }}
                          >
                            <div>
                              <b>
                                {value}
                                <span>年</span>
                              </b>
                              <small>民國 {Number(value) - 1911} 年</small>
                            </div>
                            <div>
                              <strong>
                                {
                                  report.records.filter((record) =>
                                    record.exam_date.startsWith(value),
                                  ).length
                                }
                              </strong>
                              <span>筆結果</span>
                            </div>
                            <Icon name="chevron" size={18} />
                          </button>
                        ))}
                      </div>
                      <div className="coverage-meta">
                        <span>資料取得時間（臺灣時間）</span>
                        <b>{formatTime(report.fetched_at)}</b>
                        <span>
                          {persisted
                            ? '健康存摺已驗證登入 · 設定同步中'
                            : isDemo
                              ? '合成示範資料 · 不屬於真實個人'
                              : '匯入資料 · 設定僅供本次使用'}
                        </span>
                      </div>
                      <button
                        className="button secondary full-width"
                        onClick={openImport}
                        disabled={controlsBusy}
                      >
                        <Icon name="upload" size={18} />
                        重新匯入已下載網頁
                      </button>
                    </Panel>
                  </div>
                  <Panel
                    title="關注項目"
                    subtitle="以星號選取需要長期追蹤的檢驗項目"
                    action={
                      <button className="text-button" onClick={() => navigate('comparison')}>
                        管理關注
                        <Icon name="arrow" size={17} />
                      </button>
                    }
                  >
                    {groups.some((group) => settings.favorites.includes(group.configurationKey)) ? (
                      <div className="favorite-grid">
                        {groups
                          .filter((group) => settings.favorites.includes(group.configurationKey))
                          .map((group) => {
                            const latest = group.records[0];
                            if (!latest) return null;
                            return (
                            <button
                              className="favorite-card"
                              key={group.id}
                              onClick={() => openTrend(group.id)}
                            >
                              <span className="favorite-card-title">
                                <Icon name="star" size={17} />
                                <b>{groupNames.get(group.id)?.name ?? group.name}</b>
                                <Icon name="trend" size={19} />
                              </span>
                              {groupNames.get(group.id)?.englishName && <span className="terminology-english" lang="en">{groupNames.get(group.id)?.englishName}</span>}
                              <span className="favorite-value">
                                {latest.result}
                                <small>{group.unit}</small>
                              </span>
                              <span className="favorite-bottom">
                                <span><LevelBadge level={latest.level} compact /><GradingContextLabel record={latest} /></span>
                                <small>
                                  {dateLabel(latest.exam_date)}
                                  {group.records.filter(
                                    (record) => record.exam_date === latest.exam_date,
                                  ).length > 1
                                    ? ' · 同日多筆'
                                    : ''}
                                </small>
                              </span>
                            </button>
                            );
                          })}
                      </div>
                    ) : (
                      <div className="favorite-empty">
                        <Icon name="star" size={27} />
                        <div>
                          <b>把重要項目放在這裡</b>
                          <p>在比較表按下項目旁的星號，下次就能快速開啟它的長期趨勢。</p>
                        </div>
                        <button className="button secondary" onClick={() => navigate('comparison')}>
                          選擇關注項目
                        </button>
                      </div>
                    )}
                  </Panel>
                  <section className="interpretation-note">
                    <Icon name="info" />
                    <div>
                      <b>理解顏色，也保留原始脈絡</b>
                      <p>
                        分級依適用來源及個人設定顯示；未具足夠依據的項目保留「未判定」。原院高低標記不因個人基準調整而消失。
                      </p>
                      <Legend />
                    </div>
                  </section>
                </>
  </>);
}
