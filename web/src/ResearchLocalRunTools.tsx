// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useEffect, useRef, useState } from 'react';
import type { ResearchSnapshot } from './research-snapshot';
import { createResearchAnswerTask } from './research-answer';
import { researchModelRequest } from './research-model';
import { MAX_LOCAL_RESEARCH_RESULT_BYTES, readLocalResearchResult } from './research-result';
import { downloadText } from './model';
import { captureApiGeneration } from './api';
import { runLocalResearch } from './research-http';
import { Button } from './components/ui/button.tsx';

export function ResearchLocalRunTools({ snapshot, question, references, onInspect }: {
  snapshot: ResearchSnapshot; question: string; references: readonly string[]; onInspect: (citation: string) => void;
}) {
  const task = useRef<ReturnType<typeof createResearchAnswerTask> | null>(null);
  const file = useRef<HTMLInputElement>(null), generation = useRef(0);
  const network = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof readLocalResearchResult>> | null>(null);
  useEffect(() => () => { network.current?.abort(); task.current?.cancel(); generation.current++; }, []);
  function download() {
    task.current?.cancel(); task.current = null; generation.current++;
    setResult(null); setError(''); setBusy(false); setReady(false);
    if (file.current) file.current.value = '';
    try {
      const next = createResearchAnswerTask(snapshot, question, references);
      task.current = next;
      downloadText(researchModelRequest(next, 'healthbank-local'), `healthbank-model-request-${next.task_id}.json`, 'application/json');
      setReady(true);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '無法建立本機模型請求。'); }
  }
  async function open(selected: File) {
    const current = task.current, revision = ++generation.current;
    if (!current) return;
    const isCurrent = () => generation.current === revision && task.current === current && !current.signal.aborted;
    setResult(null); setError(''); setBusy(true);
    try {
      if (!selected.size || selected.size > MAX_LOCAL_RESEARCH_RESULT_BYTES) throw new Error('本機研究結果檔須介於 1 byte 與 256 KiB。');
      const bytes = new Uint8Array(await selected.arrayBuffer());
      if (!isCurrent()) return;
      const next = await readLocalResearchResult(current, bytes);
      if (isCurrent()) setResult(next);
    } catch (failure) {
      if (isCurrent()) setError(failure instanceof Error ? failure.message : '無法讀取本機研究結果。');
    } finally { if (generation.current === revision) setBusy(false); }
  }
  async function run() {
    network.current?.abort(); task.current?.cancel();
    const revision = ++generation.current, controller = new AbortController();
    network.current = controller;
    setResult(null); setError(''); setReady(false); setRunning(true);
    if (file.current) file.current.value = '';
    try {
      const current = createResearchAnswerTask(snapshot, question, references);
      task.current = current;
      const next = await runLocalResearch(current, captureApiGeneration(), controller.signal);
      if (generation.current === revision && !current.signal.aborted) setResult(next);
    } catch (failure) {
      if (generation.current === revision) setError(failure instanceof Error ? failure.message : '本機研究未完成，未採用回答。');
    } finally {
      if (generation.current === revision) { network.current = null; setRunning(false); }
    }
  }
  const localPage = typeof location !== 'undefined' && ['http:', 'https:'].includes(location.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  return <section aria-label="本機 AI 研究">
    <h4>使用本機研究結果</h4>
    <p>可下載本次模型請求，在自己的設備執行後讀回結果檔。請保留此頁；修改問題、選取原文或清除快照會使任務失效。檔案操作不傳送研究原文。</p>
    {localPage && <><p>若此頁服務由你在自己的設備啟動並已設定本機模型，可直接執行。只會傳送本次選取原文至此本機服務，不會嘗試其他模型服務。</p>
      <Button variant="primary" disabled={busy || running} onClick={() => { void run(); }}>在本機執行研究</Button>
      {running && <Button variant="secondary" onClick={() => network.current?.abort()}>停止本機研究</Button>}
    </>}
    <Button variant="secondary" disabled={running} onClick={download}>下載本機模型請求</Button>
    <Button variant="secondary" disabled={!ready || busy || running} onClick={() => file.current?.click()}>選擇本機研究結果</Button>
    <input ref={file} type="file" className="sr-only" accept=".json,application/json" aria-label="選擇本機研究結果檔" disabled={!ready || busy || running}
      onChange={event => { const selected = event.target.files?.[0]; if (selected) void open(selected); }} />
    {ready && <p>本次請求已建立。請以 healthbank local-research 執行；結果須對應本次下載的完整請求。</p>}
    {busy && <p role="status">正在核對本機研究結果…</p>}
    {running && <p role="status">正在本機預檢與執行研究，回答仍須核對…</p>}
    {error && <p role="alert">{error}</p>}
    {result && <section aria-label="待查核研究回答">
      <h4>模型回答：尚未驗證</h4>
      <p>引用相符不代表主張正確。以下原文由固定快照讀取，不採用模型重寫的數值。</p>
      <ol>{result.answer.claims.map((claim, index) => <li key={index}><p>{claim.text}</p>
        {claim.citations.map(citation => <Button variant="secondary" key={citation} onClick={() => onInspect(citation)}>核對回答來源：{citation}</Button>)}
      </li>)}</ol>
      <h4>模型列出的未知事項</h4><ul>{result.answer.unknowns.map((text, index) => <li key={index}>{text}</li>)}</ul>
      <details><summary>固定快照原文與執行紀錄</summary>
        <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(result.answer.originals, null, 2)}</pre>
        <p>下列模型及執行檔雜湊由研究結果宣告，可供追溯，但不是來源真實性或模型品質證明。</p>
        <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(result.execution, null, 2)}</pre>
      </details>
    </section>}
  </section>;
}
