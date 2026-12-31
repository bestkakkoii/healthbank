// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { SupplementaryData } from '../SupplementaryData';
import { DatasetTools } from '../DatasetTools';
import { Alert } from '../ui';
import { useWorkspaceContext } from '../workspace-context';

export default function RecordsView() {
  const { archivedAttachments, auto, booting, busy, cacheWorkspace, clearReportRange, controlsBusy, dataAttachments, dataAttachmentsRef, dataCatalog, dataCatalogError, dataCatalogLoading, dataFieldTerms, dataSnapshot, datasetExportReport, datasetProducer, datasetVersion, datasetVersionRef, deviceCache, expireOfficialSession, fetchLaboratoryForWorkspace, groups, importedDatasetProducer, navigate, persisted, reloadDataCatalog, report, restorationContext, restoreDataset, retainAttachment, selectedGroup, session, setDataAttachments, setDataBatchActive, setDataBusy, setDataSnapshot, setReport, setRestorationContext, setSelectedGroupId, setYear, settingsBusy, workspaceCatalog } = useWorkspaceContext();
  return (<>
<div className="records-list">
            {dataCatalogError && <Alert tone="error">{dataCatalogError}<button className="button secondary" type="button" disabled={dataCatalogLoading} onClick={() => { void reloadDataCatalog(); }}>{dataCatalogLoading ? '重新取得中…' : '重新取得來源目錄'}</button></Alert>}
            {!booting && <>
              <SupplementaryData key={`${session.mode}:${session.csrf_token ?? ''}:${datasetVersion}`}
                authenticated={persisted && !cacheWorkspace} imported={session.mode === 'import'} cached={cacheWorkspace}
                sessionMode={session.mode}
                disabled={auto.running || settingsBusy || deviceCache.busy || busy !== '' || dataCatalog.length === 0}
                catalog={workspaceCatalog} fieldTerms={dataFieldTerms} initialDataset={dataSnapshot} archivedAttachments={archivedAttachments} laboratory={report}
                onDatasetChange={next => { if (datasetVersion === datasetVersionRef.current) setDataSnapshot(next); }}
                onAttachmentDownloaded={retainAttachment} onFetchLaboratory={fetchLaboratoryForWorkspace}
                datasetProducer={datasetProducer}
                onBatchActiveChange={value => { if (datasetVersion === datasetVersionRef.current) setDataBatchActive(value); }}
                onBeginBatch={(categories, includeLaboratory) => {
                  if (datasetVersion !== datasetVersionRef.current) return;
                  const selected = new Set(categories);
                  const nextAttachments = dataAttachmentsRef.current.filter(file => !selected.has(file.category));
                  dataAttachmentsRef.current = nextAttachments; setDataAttachments(nextAttachments);
                  if (includeLaboratory) {
                    setReport({ records: [], fetched_at: '', complete: false, warnings: ['本批檢驗尚未取得；不沿用先前期間的結果。'] });
                    clearReportRange();
                  }
                }}
                onBusyChange={value => { if (datasetVersion === datasetVersionRef.current) setDataBusy(value); }}
                onOpenTrends={date => {
                  setYear('all');
                  if (!selectedGroup?.records.some(record => record.exam_date === date)) {
                    const matching = groups.find(group => group.records.some(record => record.exam_date === date));
                    if (matching) setSelectedGroupId(matching.id);
                  }
                  navigate('trends');
                }}
                onSessionExpired={() => { void expireOfficialSession(); }}>
                <DatasetTools key={`dataset:${datasetVersion}`} report={datasetExportReport} snapshot={dataSnapshot} attachments={dataAttachments} catalog={workspaceCatalog}
                producer={datasetProducer} importedFrom={importedDatasetProducer} disabled={controlsBusy} collection={restorationContext} onImport={restoreDataset}
                onCollectionChange={next => { if (datasetVersion === datasetVersionRef.current) setRestorationContext(next); }} />
              </SupplementaryData>
            </>}
          </div>
  </>);
}
