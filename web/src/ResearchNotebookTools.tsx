// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useEffect, useRef, useState } from 'react';
import { Input, Select } from 'antd';
import { openResearchSnapshot, type ResearchSnapshot } from './research-snapshot';
import { Button } from './components/ui/button.tsx';
import { deleteResearchNote, emptyResearchNotebook, MAX_RESEARCH_NOTE_BYTES, MAX_RESEARCH_NOTES, putResearchNote,
  readResearchNotebook, validateResearchNotebook, writeResearchNotebook, type ResearchNote, type ResearchNoteKind,
  type ResearchNotebook } from './research-notebook';
import { migrateResearchNotebook, writeResearchMigrationReport, type ResearchNotebookMigration } from './research_migration';
import { parseStrictJSON } from './strict-json';
import { downloadText } from './model';

const MIGRATION_LABELS = {
  carried_exact: '原文完全相同，已對應新版本',
  carried_identical_duplicate: '有多筆內容相同的紀錄，依順序對應；不能證明是同一事件',
  source_changed_or_missing: '引用原文已變更或找不到，需要重新研究',
} as const;

export function ResearchNotebookTools({ snapshot, citation, onInspect }: {
  snapshot: ResearchSnapshot; citation: string; onInspect: (citation: string) => void;
}) {
  const [book, setBook] = useState(() => emptyResearchNotebook(snapshot));
  const [text, setText] = useState(''), [reference, setReference] = useState(''), [editing, setEditing] = useState('');
  const [kind, setKind] = useState<ResearchNoteKind>('question');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [page, setPage] = useState(0);
  const input = useRef<HTMLInputElement>(null), generation = useRef(0);
  const [previousDataset, setPreviousDataset] = useState<File | null>(null), [previousNotes, setPreviousNotes] = useState<File | null>(null);
  const [migration, setMigration] = useState<{ notebook: ResearchNotebook; report: ResearchNotebookMigration } | null>(null);
  const [migrating, setMigrating] = useState(false), [reviewPage, setReviewPage] = useState(0);
  const migrationController = useRef<AbortController | null>(null);
  useEffect(() => () => { generation.current++; migrationController.current?.abort(); }, []);
  function resetMigration() {
    migrationController.current?.abort(); migrationController.current = null;
    setMigrating(false); setMigration(null); setReviewPage(0);
  }
  async function migrate() {
    if (!previousDataset || !previousNotes) return;
    resetMigration(); setError('');
    const controller = new AbortController(); migrationController.current = controller; setMigrating(true);
    try {
      if (previousNotes.size === 0 || previousNotes.size > MAX_RESEARCH_NOTE_BYTES) throw new Error('研究筆記檔須介於 1 byte 與 4 MiB。');
      const previous = await openResearchSnapshot(previousDataset, controller.signal);
      const text = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(await previousNotes.arrayBuffer()));
      controller.signal.throwIfAborted();
      const result = await migrateResearchNotebook(parseStrictJSON(text), previous, snapshot, controller.signal);
      if (migrationController.current === controller && !controller.signal.aborted) setMigration(result);
    } catch (failure) {
      if (migrationController.current === controller)
        setError(controller.signal.aborted ? '版本比對已停止，未發布部分結果。' : failure instanceof Error ? failure.message : '研究筆記無法轉移。');
    } finally { if (migrationController.current === controller) { migrationController.current = null; setMigrating(false); } }
  }
  function adoptMigration() {
    if (!migration) return;
    if (book.notes.length) { setError('請先下載並清除目前筆記，再採用轉移後的筆記。'); return; }
    try {
      const next = validateResearchNotebook(migration.notebook, snapshot);
      changed(); setBook(next); resetEditor(); setPage(0);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '轉移後的筆記未採用。'); }
  }
  const review = migration?.report.items.filter(item => item.status !== 'carried_exact') ?? [];
  const labels = { question: '待解問題', hypothesis: '待驗證假說', personal_note: '個人註記' };
  function resetEditor() { setText(''); setReference(''); setEditing(''); setKind('question'); }
  function changed() { generation.current++; setBusy(false); setError(''); }
  function save() {
    try {
      const next = putResearchNote(book, { id: editing || crypto.randomUUID(), kind, text, citation: reference }, snapshot);
      changed(); setBook(next); resetEditor(); setPage(0);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '筆記未儲存。'); }
  }
  function edit(note: ResearchNote) { changed(); setEditing(note.id); setKind(note.kind); setText(note.text); setReference(note.citation); }
  function remove(id: string) {
    try {
      const next = deleteResearchNote(book, id, snapshot); changed(); setBook(next); setPage(0);
      if (editing === id) resetEditor();
    } catch (failure) { setError(failure instanceof Error ? failure.message : '筆記未刪除。'); }
  }
  async function restore(file: File) {
    if (book.notes.length) { setError('請先下載並清除目前筆記，再還原另一份筆記檔。'); return; }
    const current = ++generation.current; setBusy(true); setError('');
    try {
      if (file.size > MAX_RESEARCH_NOTE_BYTES) throw new Error('研究筆記檔不得超過 4 MiB。');
      const next = readResearchNotebook(new Uint8Array(await file.arrayBuffer()), snapshot);
      if (current !== generation.current) return;
      setBook(next); resetEditor(); setPage(0);
    } catch (failure) { if (current === generation.current) setError(failure instanceof Error ? failure.message : '筆記未還原。'); }
    finally { if (current === generation.current) { setBusy(false); if (input.current) input.current.value = ''; } }
  }
  function download() {
    try { downloadText(writeResearchNotebook(book, snapshot), `healthbank-research-notes-${snapshot.manifest.dataset_sha256.slice(0, 16)}.json`, 'application/json;charset=utf-8'); }
    catch (failure) { setError(failure instanceof Error ? failure.message : '筆記未下載。'); }
  }
  return <details><summary>來源連結研究筆記（{book.notes.length}）</summary>
    <p>筆記是您輸入的問題、假說或註記，不會變成原始醫療事實。內容僅在本頁記憶體；請自行下載保存，離開或清除快照會釋放筆記。下載檔為未加密私人內容，須搭配相同原始資料包還原。</p>
    <label className="field">研究筆記類型<Select style={{ width: '100%' }} aria-label="研究筆記類型" value={kind} disabled={busy}
      onChange={(value: string) => { if (value === 'question' || value === 'hypothesis' || value === 'personal_note') setKind(value); }}
      options={Object.entries(labels).map(([value, label]) => ({ value, label }))} /></label>
    <label className="field">研究筆記內容<Input.TextArea aria-label="研究筆記內容" value={text} maxLength={4096} disabled={busy} onChange={event => setText(event.target.value)} /></label>
    <label className="field">研究筆記來源引用<Input aria-label="研究筆記來源引用" value={reference} maxLength={512} disabled={busy} onChange={event => setReference(event.target.value)} /></label>
    <div className="button-row">
      <Button variant="secondary" disabled={busy || !citation} onClick={() => setReference(citation)}>使用目前引用</Button>
      <Button variant="secondary" disabled={busy || !text.trim() || !reference || !editing && book.notes.length >= MAX_RESEARCH_NOTES} onClick={save}>{editing ? '更新研究筆記' : '加入研究筆記'}</Button>
      <Button variant="secondary" disabled={busy} onClick={resetEditor}>清除筆記草稿</Button>
    </div>
    <div className="button-row">
      <Button variant="secondary" disabled={busy || !book.notes.length} onClick={download}>下載研究筆記</Button>
      <Button variant="secondary" disabled={busy || book.notes.length > 0} onClick={() => input.current?.click()}>還原研究筆記</Button>
      <Button variant="secondary" onClick={() => { changed(); setBook(emptyResearchNotebook(snapshot)); resetEditor(); setPage(0); }}>清除全部研究筆記</Button>
      <input ref={input} className="sr-only" type="file" accept=".json,application/json" aria-label="選擇研究筆記檔" disabled={busy || book.notes.length > 0}
        onChange={event => { const file = event.target.files?.[0]; if (file) void restore(file); }} />
    </div>
    {busy && <p role="status">正在核對研究筆記與來源版本…</p>}{error && <p role="alert">{error}</p>}
    <p>最多 {MAX_RESEARCH_NOTES} 則，每則 4,096 字元；檔案宣告的內容不構成作者身分或醫療真實性證明。</p>
    {book.notes.length > 0 && <>
      <div className="button-row"><Button variant="secondary" disabled={page === 0} onClick={() => setPage(value => value - 1)}>上一頁筆記</Button>
        <span>筆記第 {page + 1}／{Math.ceil(book.notes.length / 20)} 頁</span>
        <Button variant="secondary" disabled={(page + 1) * 20 >= book.notes.length} onClick={() => setPage(value => value + 1)}>下一頁筆記</Button></div>
      <ul>{book.notes.slice(page * 20, (page + 1) * 20).map(note => <li key={note.id}>
        <strong>{labels[note.kind]}</strong><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{note.text}</p>
        <div className="button-row"><Button variant="ghost" onClick={() => onInspect(note.citation)}>核對筆記來源</Button>
          <Button variant="ghost" onClick={() => edit(note)}>編輯研究筆記</Button>
          <Button variant="ghost" onClick={() => remove(note.id)}>刪除研究筆記</Button></div>
      </li>)}</ul>
    </>}
    <details><summary>從舊版本資料包轉移研究筆記</summary>
      <p>新資料抵達後，選擇筆記原本綁定的舊版資料包與筆記檔。只有引用原文在目前版本逐欄完全相同的筆記會轉移；已變更或找不到的筆記保留原文字與舊引用，列為需要重新研究。比對只在本頁記憶體進行，不上傳、不修改舊檔。</p>
      <label className="field">舊版研究資料包<input type="file" accept=".json,application/json" aria-label="選擇舊版研究資料包" disabled={busy || migrating}
        onChange={event => { resetMigration(); setPreviousDataset(event.target.files?.[0] ?? null); }} /></label>
      <label className="field">舊版研究筆記檔<input type="file" accept=".json,application/json" aria-label="選擇舊版研究筆記檔" disabled={busy || migrating}
        onChange={event => { resetMigration(); setPreviousNotes(event.target.files?.[0] ?? null); }} /></label>
      <div className="button-row">
        <Button variant="secondary" disabled={busy || migrating || !previousDataset || !previousNotes} onClick={() => { void migrate(); }}>比對並轉移研究筆記</Button>
        {migrating && <Button variant="secondary" onClick={() => migrationController.current?.abort()}>停止版本比對</Button>}
      </div>
      {migrating && <p role="status">正在核對舊版資料包與引用原文…</p>}
      {migration && <section aria-label="研究筆記轉移結果">
        <p role="status">共 {migration.report.summary.notes} 則：完全相同 {migration.report.summary.carried_exact} 則、多筆相同內容依序對應 {migration.report.summary.carried_identical_duplicate} 則、需要重新研究 {migration.report.summary.review_required} 則。</p>
        <p>轉移不證明任一版本為完整病史，也不驗證筆記內容；未轉移的筆記只保留在轉移報告中。</p>
        <div className="button-row">
          <Button variant="secondary" onClick={() => downloadText(writeResearchMigrationReport(migration.report),
            `healthbank-research-notes-migration-${migration.report.dataset_sha256.slice(0, 16)}.json`, 'application/json;charset=utf-8')}>下載轉移差異報告</Button>
          <Button variant="secondary" disabled={busy || !migration.notebook.notes.length} onClick={adoptMigration}>採用可轉移的筆記</Button>
        </div>
        {review.length > 0 && <>
          <div className="button-row"><Button variant="secondary" disabled={reviewPage === 0} onClick={() => setReviewPage(value => value - 1)}>上一頁轉移結果</Button>
            <span>需留意第 {reviewPage + 1}／{Math.ceil(review.length / 20)} 頁</span>
            <Button variant="secondary" disabled={(reviewPage + 1) * 20 >= review.length} onClick={() => setReviewPage(value => value + 1)}>下一頁轉移結果</Button></div>
          <ul>{review.slice(reviewPage * 20, (reviewPage + 1) * 20).map(item => <li key={item.id}>
            <strong>{labels[item.kind]} · {MIGRATION_LABELS[item.status]}</strong>
            <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.text}</p>
            <p>舊版相同內容 {item.previous_identical_occurrences} 筆、目前 {item.current_identical_occurrences} 筆。舊引用：<code style={{ overflowWrap: 'anywhere' }}>{item.previous_citation}</code></p>
            {item.citation && <Button variant="ghost" onClick={() => { if (item.citation) onInspect(item.citation); }}>核對目前版本原文</Button>}
          </li>)}</ul>
        </>}
      </section>}
    </details>
  </details>;
}
