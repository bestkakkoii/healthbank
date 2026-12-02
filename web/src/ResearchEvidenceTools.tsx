// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { useState } from 'react';
import { Input } from 'antd';
import type { ResearchSnapshot } from './research-snapshot';
import { buildResearchEvidence, MAX_RESEARCH_EVIDENCE_REFERENCES } from './research-evidence';
import { Button } from './components/ui/button.tsx';
import { downloadText } from './model';
import { ResearchLocalRunTools } from './ResearchLocalRunTools';

export function ResearchEvidenceTools({ snapshot, citation, onInspect }: {
  snapshot: ResearchSnapshot; citation: string; onInspect: (citation: string) => void;
}) {
  const [question, setQuestion] = useState(''), [references, setReferences] = useState<string[]>([]);
  const [preview, setPreview] = useState(''), [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  function invalidate() { setPreview(''); setError(''); setRevision(value => value + 1); }
  function add() {
    invalidate();
    try {
      snapshot.validateCitation(citation);
      if (references.includes(citation)) throw new Error('這筆引用已選取。');
      // The same contract rejects unsupported attachment sources before selection.
      buildResearchEvidence(snapshot, '選取原文驗證', [...references, citation]);
      setReferences([...references, citation]);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '無法加入引用。'); }
  }
  function prepare() {
    invalidate();
    try { setPreview(buildResearchEvidence(snapshot, question, references)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : '無法建立研究輸入。'); }
  }
  return <details className="dataset-comparison"><summary>準備 AI 研究輸入</summary>
    <p>僅包含選取原文，最多 20 筆、64 KiB。附件內容尚未擷取；這不是完整病史。預覽與檔案操作不會呼叫模型；直接本機研究須另按執行按鈕。</p>
    <label>研究問題<Input.TextArea aria-label="研究問題" maxLength={4096} value={question}
      onChange={event => { invalidate(); setQuestion(event.target.value); }} /></label>
    <Button variant="secondary" disabled={!citation || references.length >= MAX_RESEARCH_EVIDENCE_REFERENCES}
      onClick={add}>加入目前引用至研究輸入</Button>
    <ol aria-label="研究輸入選取原文">{references.map(reference => <li key={reference}>
      <code>{reference}</code>
      <Button variant="secondary" onClick={() => onInspect(reference)}>核對選取原文</Button>
      <Button variant="secondary" onClick={() => { invalidate(); setReferences(references.filter(value => value !== reference)); }}>移除選取原文</Button>
    </li>)}</ol>
    <Button variant="secondary" disabled={!references.length || !question.trim()} onClick={prepare}>預覽研究輸入</Button>
    <Button variant="secondary" onClick={() => { invalidate(); setQuestion(''); setReferences([]); }}>清除研究輸入</Button>
    {error && <p role="alert">{error}</p>}
    {preview && <section aria-label="研究輸入預覽"><p>以下為完整輸入。下載檔包含私人原文且未加密，請自行妥善保管。</p>
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{preview}</pre>
      <Button variant="secondary" onClick={() => downloadText(preview,
        `healthbank-research-evidence-${snapshot.manifest.dataset_sha256.slice(0, 16)}.json`, 'application/json')}>下載研究輸入</Button>
      <ResearchLocalRunTools key={revision} snapshot={snapshot} question={question} references={references} onInspect={onInspect} />
    </section>}
  </details>;
}
