// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useEffect, useRef, useState } from 'react';
import { Input } from 'antd';
import { openResearchSnapshot, type ResearchSnapshot, type ResearchSearchResult } from './research-snapshot';
import { ResearchNotebookTools } from './ResearchNotebookTools';
import { ResearchEvidenceTools } from './ResearchEvidenceTools';
import { Button } from './components/ui/button.tsx';
import { downloadText } from './model';

export function ResearchSnapshotTools({ disabled }: { disabled: boolean }) {
  const [snapshot, setSnapshot] = useState<ResearchSnapshot | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [citation, setCitation] = useState(''), [preview, setPreview] = useState('');
  const [sourceIndex, setSourceIndex] = useState(0), [occurrence, setOccurrence] = useState('1'), [sourcePage, setSourcePage] = useState(0);
  const [query, setQuery] = useState(''), [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<ResearchSearchResult | null>(null);
  const searchController = useRef<AbortController | null>(null);
  const kinds = { laboratory: '檢驗', list: '來源清單', detail: '明細', attachment: '附件' };
  const input = useRef<HTMLInputElement>(null), controller = useRef<AbortController | null>(null);
  useEffect(() => () => { controller.current?.abort(); searchController.current?.abort(); }, []);
  function clear() {
    controller.current?.abort(); controller.current = null;
    searchController.current?.abort(); searchController.current = null;
    setQuery(''); setSearchResult(null); setSearching(false);
    setSnapshot(null); setBusy(false); setError(''); setCitation(''); setPreview('');
    setSourceIndex(0); setOccurrence('1'); setSourcePage(0);
    if (input.current) input.current.value = '';
  }
  async function open(file: File) {
    clear(); const current = new AbortController(); controller.current = current; setBusy(true);
    try {
      const next = await openResearchSnapshot(file, current.signal);
      if (controller.current === current && !current.signal.aborted) {
        setSnapshot(next);
        const first = next.manifest.sources.findIndex(source => source.occurrences > 0);
        if (first >= 0) { setSourceIndex(first); setSourcePage(Math.floor(first / 50)); }
      }
    } catch (failure) {
      if (controller.current === current && !current.signal.aborted)
        setError(failure instanceof Error ? failure.message : '研究快照無法開啟。');
    } finally { if (controller.current === current) { setBusy(false); controller.current = null; } }
  }
  async function search() {
    if (!snapshot) return;
    searchController.current?.abort();
    const current = new AbortController(); searchController.current = current;
    setSearching(true); setSearchResult(null); setError('');
    try {
      const result = await snapshot.search(query, current.signal);
      if (searchController.current === current && !current.signal.aborted) setSearchResult(result);
    } catch (failure) {
      if (searchController.current === current)
        setError(current.signal.aborted ? '搜尋已停止，未發布未完成結果。' : failure instanceof Error ? failure.message : '搜尋失敗。');
    } finally { if (searchController.current === current) { searchController.current = null; setSearching(false); } }
  }
  function inspect(reference: string) {
    setPreview(''); setError('');
    try {
      if (!snapshot) return;
      const value = snapshot.resolve(reference);
      const text = JSON.stringify(value, (key, item: unknown) => key === 'data_base64' ? '附件原始位元組保留於資料包，本檢視不展開。' : item, 2);
      setCitation(reference);
      setPreview(text.length > 65_536 ? `${text.slice(0, 65_536)}\n…本檢視超過 65,536 字元；完整原文請查看原資料包。` : text);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '引用無法核對。'); }
  }
  function inspectSelection() {
    setPreview(''); setError('');
    try {
      if (!snapshot) return;
      if (!/^[1-9][0-9]*$/.test(occurrence)) throw new Error('請輸入從 1 起算的整數筆次。');
      inspect(snapshot.citation(sourceIndex, Number(occurrence) - 1));
    } catch (failure) { setError(failure instanceof Error ? failure.message : '筆次無法核對。'); }
  }
  return <details className="dataset-comparison"><summary>建立固定版本的研究索引</summary>
    <p>選擇自行保存的完整資料包，在本機驗證並建立引用索引。索引須搭配原檔使用；不取代工作區、不上傳或自動保存，不代表官方真實性或歷史完整。</p>
    <div className="button-row">
      <Button variant="secondary" disabled={disabled || busy} onClick={() => input.current?.click()}>選擇研究資料包</Button>
      <Button variant="secondary" disabled={!snapshot && !busy} onClick={clear}>清除研究快照</Button>
      <input ref={input} type="file" className="sr-only" accept=".json,application/json" aria-label="選擇研究資料包" disabled={disabled || busy}
        onChange={event => { const file = event.target.files?.[0]; if (file) void open(file); }} />
    </div>
    {busy && <p role="status">正在驗證原檔與建立版本引用…</p>}
    {error && <p role="alert">{error}</p>}
    {snapshot && <>
      <p role="status">研究快照已建立：{snapshot.manifest.sources.reduce((sum, source) => sum + source.occurrences, 0)} 個紀錄／附件位置，重複紀錄各自保留。</p>
      <label className="field">研究原文搜尋<Input aria-label="研究原文搜尋" type="search" allowClear maxLength={200} value={query} onChange={event => {
        searchController.current?.abort(); searchController.current = null; setSearching(false); setSearchResult(null); setQuery(event.target.value);
      }} /></label>
      <p>逐欄搜尋原文文字，區分大小寫，不推測同義詞。附件僅搜尋檔名等文字描述，不搜尋 PDF、影像或附件位元組；來源未取得內容不在搜尋範圍。</p>
      <div className="button-row">
        <Button variant="secondary" disabled={disabled || searching || !query.trim()} onClick={() => { void search(); }}>搜尋固定快照</Button>
        {searching && <Button variant="secondary" onClick={() => searchController.current?.abort()}>停止研究搜尋</Button>}
      </div>
      {searching && <p role="status">正在搜尋已驗證快照…</p>}
      {searchResult && <section aria-label="研究搜尋結果">
        <p role="status">已搜尋 {searchResult.scanned} 個紀錄／附件描述，符合 {searchResult.matches} 筆；顯示前 {searchResult.hits.length} 筆。重複筆次分別計算，無符合不代表不存在其他相關資料。</p>
        <ul>{searchResult.hits.map(hit => <li key={hit.citation}>
          <Button variant="ghost" onClick={() => inspect(hit.citation)}>{kinds[hit.kind]} · {hit.category} · 核對此筆原文</Button>
          <p style={{ overflowWrap: 'anywhere' }}>{hit.excerpt}</p>
        </li>)}</ul>
      </section>}
      <details><summary>選擇來源與筆次</summary>
        <p>目前來源：{snapshot.manifest.sources[sourceIndex]?.category ?? '無'}；最多 {snapshot.manifest.sources[sourceIndex]?.occurrences ?? 0} 筆。</p>
        <div className="health-data-actions">
          <Button variant="secondary" disabled={sourcePage === 0} onClick={() => setSourcePage(value => value - 1)}>上一頁來源</Button>
          <span>來源第 {sourcePage + 1}／{Math.max(1, Math.ceil(snapshot.manifest.sources.length / 50))} 頁</span>
          <Button variant="secondary" disabled={(sourcePage + 1) * 50 >= snapshot.manifest.sources.length} onClick={() => setSourcePage(value => value + 1)}>下一頁來源</Button>
        </div>
        <ul>{snapshot.manifest.sources.slice(sourcePage * 50, (sourcePage + 1) * 50).map((source, index) => <li key={source.path}>
          <Button variant="ghost" disabled={source.occurrences === 0} aria-pressed={sourceIndex === sourcePage * 50 + index}
            onClick={() => { setSourceIndex(sourcePage * 50 + index); setOccurrence('1'); setPreview(''); }}>
            {kinds[source.kind]} · {source.category} · {source.occurrences} 筆{source.kind === 'detail' ? ` · ${source.path.split('/').at(-2) ?? ''}` : ''}
          </Button>
        </li>)}</ul>
        <label className="field">研究來源筆次（從 1 起算）<Input inputMode="numeric" maxLength={10} value={occurrence} onChange={event => setOccurrence(event.target.value)} /></label>
        <Button variant="secondary" disabled={!snapshot.manifest.sources[sourceIndex]?.occurrences} onClick={inspectSelection}>顯示原文與引用</Button>
      </details>
      <label className="field">研究引用<Input maxLength={512} value={citation} onChange={event => { setCitation(event.target.value); setPreview(''); }} /></label>
      <Button variant="secondary" disabled={!citation} onClick={() => inspect(citation)}>核對研究引用</Button>
      {preview && <section aria-label="研究引用原文"><p>以下為此檔案、此筆次的原文；不代表官方已證實或醫療判讀。</p>
        <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '28rem', overflow: 'auto' }}>{preview}</pre></section>}
      <ResearchNotebookTools key={snapshot.manifest.dataset_sha256} snapshot={snapshot} citation={citation} onInspect={inspect} />
      <ResearchEvidenceTools key={`evidence-${snapshot.manifest.dataset_sha256}`} snapshot={snapshot} citation={citation} onInspect={inspect} />
      <details><summary>檔案版本識別與引用方式</summary>
        <p>SHA-256：<code style={{ overflowWrap: 'anywhere' }}>{snapshot.manifest.dataset_sha256}</code></p>
        <p>引用格式為 sha256:檔案雜湊#/原文路徑/筆次（從 0 起算）。原檔任何位元組改變都產生不同識別。索引不含原始檢驗值，但來源分類與數量仍屬私人資訊。</p>
      </details>
      <Button variant="secondary" onClick={() => downloadText(`${JSON.stringify(snapshot.manifest, null, 2)}\n`,
        `healthbank-research-${snapshot.manifest.dataset_sha256.slice(0, 16)}.json`, 'application/json;charset=utf-8')}>下載研究引用索引</Button>
    </>}
  </details>;
}
