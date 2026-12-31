// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import type { LabRecord } from './api';
import { dateLabel, isExact } from './model';
import { recordTerminology } from './terminology-display';
import { Icon, LevelBadge } from './ui';
import { useWorkspaceContext } from './workspace-context';

export function difference(record: LabRecord, previous?: LabRecord) {
  if (!previous) return '沒有上次紀錄';
  if (!previous.exam_date || !record.exam_date || previous.exam_date >= record.exam_date ||
      previous.unit !== record.unit) return '無法直接比較';
  if (!isExact(record) || !isExact(previous)) {
    if (!record.result.trim() || !previous.result.trim()) return '無法直接比較';
    return record.result.trim() === previous.result.trim()
      ? `和上次一樣（${record.result}）` : `和上次不同（上次 ${previous.result}）`;
  }
  const delta = record.numeric_value - previous.numeric_value;
  return delta === 0 ? '→ 和上次一樣' : (delta > 0 ? '↑ 比上次多 ' : '↓ 比上次少 ') + String(Number(Math.abs(delta).toPrecision(10)));
}

export function ResultRow({record, previous, attention = false}: {
  record: LabRecord; previous?: LabRecord | undefined; attention?: boolean;
}) {
  const { terminology, setDetail } = useWorkspaceContext();
  return <button type="button" className={attention ? 'lab-row attention-row' : 'lab-row result-card'} onClick={() => setDetail(record)}>
    <strong>{recordTerminology(record, terminology).name}</strong>
    <span className="lab-reading"><b>{record.result || '—'}</b>
      {record.unit && record.unit !== '無單位' && <span>{record.unit}</span>}
      <LevelBadge level={record.level} compact />
    </span>
    <small>{dateLabel(record.exam_date)} · {difference(record, previous)}</small>
    {record.official_flag === '1' && <small>原院異常標記</small>}
    <Icon name="chevron" size={20} />
  </button>;
}

export function ResultList({ records, attention = false }: { records: LabRecord[]; attention?: boolean }) {
  const { groups } = useWorkspaceContext();
  return <div className={attention ? 'attention-list' : 'result-list'}>{records.map(record => {
    const group = groups.find(g => g.records.includes(record));
    return <ResultRow key={record.id} record={record} attention={attention}
      previous={group?.records.find(r => r.exam_date && r.exam_date < record.exam_date)} />;
  })}</div>;
}
