// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import { useEffectEvent, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, defaultSettings, isSessionInvalidation, readableError, setCsrfToken, type CatalogResponse, type DataFieldTerm, type ItemOverride, type LabRecord, type LiveReportResponse, type ReportQueryMode, type ReportResponse, type Session, type Settings } from './api';
import { useDeviceHealthCache } from './use-device-health-cache';
import { preload } from './views/load';
import { inspectDeviceCache, sameDeviceCacheLease, verifiedCacheProfile, type DeviceCacheLease, type DeviceCacheMetadata } from './device-health-cache';
import { cachedSourceSnapshot } from './cache-provenance';
import { acquireHealthData } from './data-acquisition';
import { createTerminologyIndex, groupTerminology, groupTerminologySearchText } from './terminology-display';
import type { CollectionRestoration } from './collection-restoration';
import type { ImportedDataset, LaboratoryMetadata, DatasetProducer } from './health-dataset';
import { emptyHealthData, type HealthDataSnapshot, type DownloadedAttachment, type DataCategory } from './health-data';
import { categoryLabel, downloadText, groupRecords, isObject, toCsv, yearLabel, type MeasurementGroup } from './model';
import { Icon, type IconName } from './ui';
import { useActionState, useDeferredValue, useOptimistic, useTransition, addTransitionType, startTransition } from 'react';
import { appearanceWriter, cancelOnActivity, neededSource } from './auto-sync';
import { useAutoSync } from './use-auto-sync';
import { readRememberedLogins } from './remembered-login';


export type View = 'overview' | 'data' | 'comparison' | 'trends' | 'settings';
const NAV: { id: View; label: string; short: string; icon: IconName; eyebrow: string }[] = [
  {
    id: 'overview',
    label: '檢驗總覽',
    short: '總覽',
    icon: 'overview',
    eyebrow: 'YOUR HEALTH, IN PERSPECTIVE',
  },
  {
    id: 'data',
    label: '醫療紀錄',
    short: '紀錄',
    icon: 'file',
    eyebrow: 'YOUR RECORDS, YOUR PERSPECTIVE',
  },
  {
    id: 'comparison',
    label: '年度比較',
    short: '比較',
    icon: 'table',
    eyebrow: 'EVERY RESULT, SIDE BY SIDE',
  },
  {
    id: 'trends',
    label: '數值趨勢',
    short: '趨勢',
    icon: 'trend',
    eyebrow: 'A CLEARER VIEW OVER TIME',
  },
  {
    id: 'settings',
    label: '個人設定',
    short: '設定',
    icon: 'settings',
    eyebrow: 'YOUR PERSONAL REFERENCE',
  },
];
const EMPTY_REPORT: ReportResponse = { records: [], fetched_at: '', complete: true, warnings: [] };
const EMPTY_CATALOG: CatalogResponse = { items: [], sources: [] };
const APPEARANCE_KEY = 'bestkakkoi.healthbank.appearance';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' });
const sessionKey = (value: Session) => `${value.mode}:${value.csrf_token ?? ''}`;
const SESSION_CHANGED_MESSAGE = '使用階段已到期或更換，先前報告與醫療資料已清除。請確認目前使用者後重新取得資料。';
function viewFromURL(): View {
  const requested = new URL(window.location.href).searchParams.get('view');
  return NAV.find(item => item.id === requested)?.id ?? 'overview';
}

function initialSettings(): Settings {
  const settings = defaultSettings();
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (raw) {
      const value: unknown = JSON.parse(raw);
      if (isObject(value)) {
        const theme = value['theme'];
        const scale = value['font_scale'];
        if (theme === 'light' || theme === 'dark' || theme === 'system') settings.theme = theme;
        if (typeof scale === 'number' && [1, 1.1, 1.2, 1.5, 2].includes(scale)) settings.font_scale = scale;
      }
    }
  } catch {
    /* Storage is optional. */
  }
  return settings;
}

function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function useWorkspace() {
  const [session, setSession] = useState<Session>(() => ({
    authenticated: false,
    mode: 'anonymous',
    settings: initialSettings(),
    version: '',
  }));
  const [report, setReport] = useState<ReportResponse>(EMPTY_REPORT);
  const [catalog, setCatalog] = useState<CatalogResponse>(EMPTY_CATALOG);
  const [dataCatalog, setDataCatalog] = useState<DataCategory[]>([]);
  const [dataFieldTerms, setDataFieldTerms] = useState<DataFieldTerm[]>([]);
  const [dataCatalogError, setDataCatalogError] = useState('');
  const [dataCatalogLoading, setDataCatalogLoading] = useState(false);
  const [dataSnapshot, setDataSnapshot] = useState<HealthDataSnapshot>(emptyHealthData);
  const [dataAttachments, setDataAttachments] = useState<DownloadedAttachment[]>([]);
  const dataAttachmentsRef = useRef<DownloadedAttachment[]>([]);
  const [importedDataCatalog, setImportedDataCatalog] = useState<DataCategory[]>([]);
  const [importedLaboratoryMetadata, setImportedLaboratoryMetadata] = useState<LaboratoryMetadata | null>(null);
  const [importedDatasetProducer, setImportedDatasetProducer] = useState<DatasetProducer | null>(null);
  const [restorationContext, setRestorationContext] = useState<CollectionRestoration | null>(null);
  const [cacheWorkspace, setCacheWorkspace] = useState(false);
  const [cacheLoginRequest, setCacheLoginRequest] = useState(0);
  const [datasetVersion, setDatasetVersion] = useState(0);
  const datasetVersionRef = useRef(0);
  const sessionIdentity = useRef('anonymous:');
  const [dataBusy, setDataBusy] = useState(false);
  const [dataBatchActive, setDataBatchActive] = useState(false);
  const [view, setView] = useState<View>(viewFromURL);
  const [booting, setBooting] = useState(true);
  const [busy, setBusy] = useState('');
  const [settingsBusy, setSettingsBusy] = useState(false);
  const settingsLock = useRef(false);
  const [writeAppearance] = useState(() => appearanceWriter<Settings>());
  const sessionGeneration = useRef(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [assessmentStale, setAssessmentStale] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [detail, setDetail] = useState<LabRecord | null>(null);
  const [baseline, setBaseline] = useState<MeasurementGroup | null>(null);
  const [restoreBaselinesOpen, setRestoreBaselinesOpen] = useState(false);
  const [restoreBaselinesError, setRestoreBaselinesError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [year, setYear] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyAbnormal, setOnlyAbnormal] = useState(false);
  const [granularity, setGranularity] = useState<'date' | 'year'>('year');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [rangeOpen, setRangeOpen] = useState(false);
  const mainHeading = useRef<HTMLHeadingElement>(null);
  const [settings, preview] = useOptimistic(session.settings, (base, patch: Partial<Settings>) => ({ ...base, ...patch }));
  const [, transition] = useTransition();
  const deferredQuery = useDeferredValue(query);

  const [consentFor, setConsentFor] = useState('');
  const [syncBlocked, setSyncBlocked] = useState(false);
  const persisted = session.authenticated && session.mode === 'official';
  const isDemo = session.mode === 'demo';
  const workBusy = booting || settingsBusy || dataBusy || dataBatchActive || busy !== '';
  const workspaceCatalog = useMemo(() => {
    const combined = new Map(dataCatalog.map(item => [item.id, item]));
    for (const item of importedDataCatalog) if (!combined.has(item.id)) combined.set(item.id, item);
    for (const id of Object.keys(dataSnapshot.reports)) {
      if (!combined.has(id)) combined.set(id, { id, label: id, group: '資料包其他來源', range_mode: 'source' });
    }
    return [...combined.values()];
  }, [dataCatalog, importedDataCatalog, dataSnapshot.reports]);
  const archivedAttachments = useMemo(() => Object.fromEntries(dataAttachments.map(attachment =>
    [`${attachment.category}:${attachment.id}`, { name: attachment.name, content_type: attachment.content_type, bytes: attachment.bytes }])), [dataAttachments]);
  const datasetExportReport = importedLaboratoryMetadata
    ? { ...report, ...importedLaboratoryMetadata, records: report.records }
    : report;
  const datasetProducer = useMemo<DatasetProducer>(() => ({
    application: 'Healthbank', version: session.version || 'unknown', connector_revision: 'nhi-spa.2026-10-28.3',
    clinical_catalog_id: catalog.provenance?.catalog_id ?? 'unknown',
    clinical_catalog_revision: catalog.provenance?.catalog_revision ?? 'unknown',
    clinical_evidence_revision: catalog.provenance?.evidence_revision ?? 'unknown',
  }), [session.version, catalog.provenance]);
  const deviceCache = useDeviceHealthCache({ session, ready: !booting, blocked: workBusy || syncBlocked, cacheView: cacheWorkspace,
    loginRequest: cacheLoginRequest, report: datasetExportReport, snapshot: dataSnapshot, attachments: dataAttachments,
    categories: workspaceCatalog, producer: datasetProducer, restore: restoreCachedWorkspace, clearWorkspace: clearCachedWorkspace,
    consent: consentFor === sessionKey(session), refresh: refreshAllWorkspace });
  const auto = useAutoSync(sessionKey(session), persisted ? 'official' : session.mode === 'official' ? 'anonymous' : session.mode,
    booting || deviceCache.busy, workBusy || loginOpen || importOpen,
    cacheWorkspace, report.cache_provenance?.source_fetched_at ?? report.fetched_at, acquireAutomatic,
    () => sessionIdentity.current === sessionKey(session), publishAutomatic);
  function publishAutomatic({ labs, catalog }: Awaited<ReturnType<typeof acquireAutomatic>>) {
    const { committed_settings: saved, ...report } = labs;
    if (saved) setSession(current => current.csrf_token === labs.session_token && current.settings.revision <= saved.revision
      ? { ...current, settings: saved } : current);
    setReport(report);
    setAssessmentStale(false);
    setCatalog(catalog);
    setCacheWorkspace(false);
    setDetail(null);
    setSyncBlocked(false);
  }
  const appearanceBusy = booting || dataBusy || dataBatchActive || busy !== '' || deviceCache.busy || auto.running;
  const controlsBusy = appearanceBusy || settingsBusy;

  async function acquireAutomatic(signal: AbortSignal) {
    const generation = sessionGeneration.current;
    setSyncBlocked(true);
    try {
      const verified = await api.session(signal);
      signal.throwIfAborted();
      if (generation !== sessionGeneration.current || sessionKey(verified) !== sessionKey(session)) {
        if (generation === sessionGeneration.current) reconcileObservedSession(verified);
        throw new Error(SESSION_CHANGED_MESSAGE);
      }
      const catalog = await api.catalog(signal);
      signal.throwIfAborted();
      if (verified.report_revision === undefined) throw new Error(SESSION_CHANGED_MESSAGE);
      const labs = await api.automaticReports(verified.report_revision, signal);
      if (labs.session_token !== verified.csrf_token) throw new Error(SESSION_CHANGED_MESSAGE);
      return { labs, catalog };
    } catch (failure) {
      if (generation === sessionGeneration.current && isSessionInvalidation(failure)) await expireOfficialSession();
      throw failure;
    }
  }

  useEffect(() => {
    const restoreView = () => {
      setView(viewFromURL());
      setRangeOpen(false);
      window.requestAnimationFrame(() => mainHeading.current?.focus({ preventScroll: true }));
    };
    window.addEventListener('popstate', restoreView);
    return () => window.removeEventListener('popstate', restoreView);
  }, []);

  useEffect(() => {
    const preparePrint = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p' && !controlsBusy &&
        (report.records.length || Object.keys(dataSnapshot.reports).length)) {
        event.preventDefault(); setPrintOpen(true);
      }
    };
    window.addEventListener('keydown', preparePrint);
    return () => window.removeEventListener('keydown', preparePrint);
  }, [controlsBusy, report.records.length, dataSnapshot.reports]);

  useEffect(() => {
    const controller = new AbortController();
    async function initialize() {
      // The URL already identifies the requested view. Fetch its code while
      // reconciling the session, without starting any medical source reads.
      preload(viewFromURL());
      try {
        // Establish the session cookie before issuing other session-bearing requests.
        const fetched = await api.session(controller.signal);
        controller.signal.throwIfAborted();
        sessionIdentity.current = `${fetched.mode}:${fetched.csrf_token ?? ''}`;
        setCsrfToken(fetched.csrf_token);
        setSession(
          fetched.mode !== 'official'
            ? {
                ...fetched,
                settings: {
                  ...fetched.settings,
                  theme: initialSettings().theme,
                  font_scale: initialSettings().font_scale,
                },
              }
            : fetched,
        );
        if (fetched.mode === 'anonymous') {
          try { if (readRememberedLogins(localStorage).users.length) setLoginOpen(true); }
          catch { /* Browser storage may be unavailable. */ }
        }
        const results = await Promise.allSettled([
          api.catalog(controller.signal),
          fetched.mode !== 'anonymous'
            ? api.currentReports(controller.signal)
            : Promise.resolve(EMPTY_REPORT),
          api.dataCatalog(controller.signal),
        ]);
        controller.signal.throwIfAborted();
        // Initial parallel reads may straddle expiry or another tab's login.
        // Even an anonymous catalog can become session-derived during that gap.
        const verified = await api.session(controller.signal);
        controller.signal.throwIfAborted();
        if (sessionKey(verified) !== sessionKey(fetched) ||
          results[0].status === 'rejected' && isSessionInvalidation(results[0].reason) ||
          results[1].status === 'rejected' && isSessionInvalidation(results[1].reason) ||
          fetched.mode !== 'anonymous' && results[1].status === 'fulfilled' && results[1].value.session_token !== verified.csrf_token) {
          sessionIdentity.current = sessionKey(verified);
          setCsrfToken(verified.csrf_token);
          setSession(verified.mode === 'official' ? verified : { ...verified,
            settings: { ...verified.settings, theme: initialSettings().theme, font_scale: initialSettings().font_scale } });
          setError(SESSION_CHANGED_MESSAGE);
          if (results[2].status === 'fulfilled') { setDataCatalog(results[2].value.categories); setDataFieldTerms(results[2].value.field_terms ?? []); }
          else setDataCatalogError(`醫療資料來源目錄無法載入。${readableError(results[2].reason)}`);
          return;
        }
        if (results[0].status === 'fulfilled') setCatalog(results[0].value);
        else setError(`參考項目目錄暫時無法載入。${readableError(results[0].reason)}`);
        if (results[1].status === 'fulfilled') {
          const current = results[1].value;
          // A retained server copy of a device cache is not redisplayed before
          // the current device consent/lease has been checked again.
          setReport(current.cache_provenance ? EMPTY_REPORT : current);
          if (current.official_query) {
            setDateFrom(current.official_query.start_date);
            setDateTo(current.official_query.end_date);
          }
        } else setError(readableError(results[1].reason));
        if (results[2].status === 'fulfilled') { setDataCatalog(results[2].value.categories); setDataFieldTerms(results[2].value.field_terms ?? []); }
        else setDataCatalogError(`醫療資料來源目錄無法載入。${readableError(results[2].reason)}`);
      } catch (error) {
        if (!controller.signal.aborted) setError(readableError(error));
      } finally {
        if (!controller.signal.aborted) setBooting(false);
      }
    }
    void initialize();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const activeTheme =
        settings.theme === 'system' ? (media.matches ? 'dark' : 'light') : settings.theme;
      document.documentElement.dataset['theme'] = activeTheme;
      document.documentElement.style.colorScheme = activeTheme;
      document.documentElement.style.setProperty('--font-scale', String(settings.font_scale || 1));
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', activeTheme === 'dark' ? '#131316' : '#f3f3f4');
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    try {
      localStorage.setItem(
        APPEARANCE_KEY,
        JSON.stringify({ theme: settings.theme, font_scale: settings.font_scale }),
      );
    } catch {
      /* The application works without local storage. */
    }
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.theme, settings.font_scale]);

  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 6500);
    return () => window.clearTimeout(timeout);
  }, [message]);

  const groups = useMemo(() => groupRecords(report.records), [report.records]);
  const terminology = useMemo(() => createTerminologyIndex(catalog), [catalog]);
  const groupNames = useMemo(() => new Map(groups.map(group => [group.id, groupTerminology(group, terminology)])), [groups, terminology]);
  const years = useMemo(
    () =>
      [...new Set(report.records.map((record) => record.exam_date.slice(0, 4)).filter(Boolean))]
        .sort()
        .reverse(),
    [report.records],
  );
  const datedGroups = useMemo(() => groups.map((group) => ({
        ...group,
        records: group.records.filter(
          (record) => year === 'all' || record.exam_date.startsWith(`${year}-`),
        ),
      })), [groups, year]);
  const groupSearch = useMemo(() => new Map(datedGroups.map(group => [group.id, groupTerminologySearchText(group, terminology)])), [datedGroups, terminology]);
  const filteredGroups = useMemo(() => {
    const normalized = deferredQuery.trim().toLocaleLowerCase();
    return datedGroups.filter(
        (group) =>
          group.records.length &&
          (category === 'all' || group.category === category) &&
          (!onlyFavorites || settings.favorites.includes(group.configurationKey)) &&
          (!onlyAbnormal ||
            group.records.some(
              (record) =>
                (record.level !== null && record.level >= 3) ||
                record.reference_status === 'high' ||
                record.reference_status === 'low' ||
                record.official_flag === '1',
            )) &&
          (!normalized ||
            groupSearch.get(group.id)?.includes(normalized)),
      );
  }, [datedGroups, category, onlyFavorites, onlyAbnormal, settings.favorites, deferredQuery, groupSearch]);
  const selectedGroup = groups.find((group) => group.id === selectedGroupId) ?? groups[0];
  const selectedExportRecords = useMemo(() => view === 'trends' && selectedGroup
    ? selectedGroup.records.filter(record => year === 'all' || record.exam_date.startsWith(`${year}-`))
    : filteredGroups.flatMap(group => group.records), [view, selectedGroup, year, filteredGroups]);
  const trendGroup = selectedGroup
    ? {
        ...selectedGroup,
        records: selectedGroup.records.filter(
          (record) => year === 'all' || record.exam_date.startsWith(`${year}-`),
        ),
      }
    : undefined;
  const uniqueDates = [...new Set(report.records.map((record) => record.exam_date).filter(Boolean))]
    .sort()
    .reverse();
  const unknownDateCount = report.records.filter(record => !record.exam_date).length;
  const latestRecords = groups.flatMap((group) => {
    const latest = group.records[0];
    return latest ? group.records.filter((record) => record.exam_date === latest.exam_date) : [];
  });
  const attentionRecords = latestRecords
    .filter(
      (record) =>
        (record.level && record.level >= 3) ||
        record.reference_status === 'high' ||
        record.reference_status === 'low' ||
        record.official_flag === '1',
    )
    .sort((a, b) => (b.level ?? 0) - (a.level ?? 0) || b.exam_date.localeCompare(a.exam_date));
  const priorityCount = latestRecords.filter((record) => record.level && record.level >= 4).length;
  const catalogByKey = useMemo(
    () => new Map(catalog.items.map((item) => [item.configuration_key, item])),
    [catalog.items],
  );
  const configuredGroups = useMemo(() => {
    // The catalog owns defaults. Observations add real history, never placeholder results.
    const configured = new Map<string, MeasurementGroup>();
    for (const item of catalog.items) {
      if (!item.configuration_key || item.category === 'metadata') continue;
      configured.set(item.configuration_key, {
        id: `${item.id}\u0001${item.unit}`,
        configurationKey: item.configuration_key,
        name: item.display_name,
        abbreviation: item.aliases.find((alias) => alias !== item.display_name) || item.display_name,
        unit: item.unit || '無單位',
        category: item.category || 'other',
        records: [],
      });
    }
    for (const item of Object.values(settings.known_items ?? {})) {
      if (!item.configuration_key || item.category === 'metadata' || configured.has(item.configuration_key))
        continue;
      configured.set(item.configuration_key, {
        id: `${item.id}\u0001${item.unit}`,
        configurationKey: item.configuration_key,
        name: item.name,
        abbreviation: item.name,
        unit: item.unit || '無單位',
        category: item.category || 'other',
        records: [],
      });
    }
    for (const group of groups) {
      if (!group.configurationKey || group.category === 'metadata') continue;
      const current = configured.get(group.configurationKey);
      if (current) current.records.push(...group.records);
      else if (group.records.some((record) => !['missing', 'metadata'].includes(record.value_kind)))
        configured.set(group.configurationKey, { ...group, records: [...group.records] });
    }
    for (const group of configured.values())
      group.records.sort((a, b) => b.exam_date.localeCompare(a.exam_date) || a.id.localeCompare(b.id));
    return [...configured.values()].sort(
      (a, b) =>
        categoryLabel(a.category).localeCompare(categoryLabel(b.category), 'zh-Hant') ||
        a.name.localeCompare(b.name, 'zh-Hant'),
    );
  }, [catalog.items, groups, settings.known_items]);
  const categories = useMemo(
    () =>
      [...new Set((view === 'settings' ? configuredGroups : groups).map((group) => group.category))]
        .sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b), 'zh-Hant')),
    [view, configuredGroups, groups],
  );
  const configurableKeys = configuredGroups.map((group) => group.configurationKey);
  const customBaselineCount = Object.keys(settings.overrides).length;
  const builtinCount = configuredGroups.filter((group) => catalogByKey.get(group.configurationKey)?.builtin).length;
  const configurationSearch = useMemo(() => new Map(configuredGroups.map(group => [group.id,
    `${groupTerminologySearchText(group, terminology)} ${catalogByKey.get(group.configurationKey)?.aliases.join(' ') ?? ''} ${catalogByKey.get(group.configurationKey)?.order_codes.join(' ') ?? ''}`.toLocaleLowerCase(),
  ])), [configuredGroups, terminology, catalogByKey]);
  const visibleConfigurationGroups = configuredGroups.filter(
    (group) =>
      (category === 'all' || group.category === category) &&
      configurationSearch.get(group.id)?.includes(deferredQuery.trim().toLocaleLowerCase()),
  );
  const nav = NAV.find((item) => item.id === view);
  if (!nav) throw new Error('Unknown application view.');

  function navigate(next: View) {
    if (next !== view) {
      const url = new URL(window.location.href);
      url.searchParams.set('view', next);
      url.hash = '';
      window.history.pushState(null, '', url);
    }
    transition(() => {
      addTransitionType(NAV.findIndex(item => item.id === next) > NAV.findIndex(item => item.id === view) ? 'forward' : 'backward');
      setView(next);
    });
    setRangeOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.requestAnimationFrame(() => mainHeading.current?.focus({ preventScroll: true }));
  }
  function resetFilters() {
    setQuery('');
    setCategory('all');
    setYear('all');
    setOnlyFavorites(false);
    setOnlyAbnormal(false);
  }
  function openTrend(id: string) {
    setSelectedGroupId(id);
    setYear('all');
    setDetail(null);
    navigate('trends');
  }

  function invalidateDatasetOperations() {
    setPrintOpen(false);
    setDataBatchActive(false);
    // Retire captured archive callbacks before any session-changing request can
    // await. Keep successful data available if that request subsequently fails.
    datasetVersionRef.current += 1;
    setDatasetVersion(datasetVersionRef.current);
  }

  function clearMedicalDataset() {
    setPrintOpen(false);
    invalidateDatasetOperations();
    setDataSnapshot(emptyHealthData());
    dataAttachmentsRef.current = [];
    setDataAttachments([]);
    setImportedDataCatalog([]);
    setImportedLaboratoryMetadata(null);
    setImportedDatasetProducer(null);
    setRestorationContext(null);
    setCacheWorkspace(false);
    setSyncBlocked(false);
    setDataBusy(false);
  }

  function clearSessionRecords() {
    clearMedicalDataset();
    setReport(EMPTY_REPORT);
    setDetail(null);
    setBaseline(null);
    clearSessionCatalog();
    clearReportRange();
    resetFilters();
    setAssessmentStale(false);
  }

  function installSession(next: Session) {
    sessionIdentity.current = sessionKey(next);
    setCsrfToken(next.csrf_token);
    setSession(next.mode === 'official' ? next : {
      ...next,
      settings: { ...next.settings, theme: initialSettings().theme, font_scale: initialSettings().font_scale },
    });
  }

  function reconcileObservedSession(next: Session) {
    // The login dialog refreshes CAPTCHA sessions too. It must not replace the
    // shared request token while leaving this page's medical identity unchanged.
    if (sessionKey(next) !== sessionIdentity.current) {
      sessionGeneration.current += 1;
      clearSessionRecords();
      setBusy('');
      setError(SESSION_CHANGED_MESSAGE);
    }
    installSession(next);
  }

  function enterUnverifiedMode(mode: 'import' | 'demo', token: string) {
    // A successful import/demo request has already ended official auth on the
    // server. A failed follow-up session GET must not leave the UI claiming it.
    sessionIdentity.current = `${mode}:${token}`;
    setCsrfToken(token);
    setSession(current => ({ authenticated: false, mode, csrf_token: token, version: current.version,
      settings: { ...defaultSettings(), theme: current.settings.theme, font_scale: current.settings.font_scale } }));
  }

  function openLogin() {
    invalidateDatasetOperations();
    setLoginOpen(true);
  }

  function openImport() {
    invalidateDatasetOperations();
    setImportOpen(true);
  }

  async function reloadDataCatalog() {
    setDataCatalogLoading(true); setDataCatalogError('');
    try { const next = await api.dataCatalog(); setDataCatalog(next.categories); setDataFieldTerms(next.field_terms ?? []); }
    catch (failure) {
      if (isSessionInvalidation(failure)) await expireOfficialSession();
      setDataCatalogError(`醫療資料來源目錄無法載入。${readableError(failure)}`);
    }
    finally { setDataCatalogLoading(false); }
  }

  function retainAttachment(attachment: DownloadedAttachment) {
    if (datasetVersion !== datasetVersionRef.current) throw new Error('使用階段已變更，這份附件不會加入新的使用者資料。');
    const others = dataAttachmentsRef.current.filter(value => value.category !== attachment.category || value.id !== attachment.id);
    if (others.reduce((sum, value) => sum + value.bytes.byteLength, 0) + attachment.bytes.byteLength > 32 * 1024 * 1024)
      throw new Error('資料包內的附件合計已達 32 MiB 上限；請使用「另存原始檔」下載這份附件。');
    const next = [...others, { ...attachment, bytes: new Uint8Array(attachment.bytes) }];
    dataAttachmentsRef.current = next;
    setDataAttachments(next);
  }

  async function fetchLaboratoryForWorkspace(signal: AbortSignal, query = { from: '', to: '' }): Promise<ReportResponse> {
    const generation = sessionGeneration.current;
    const result = await api.reports(query.from, query.to, signal);
    signal.throwIfAborted();
    if (generation !== sessionGeneration.current) throw new DOMException('使用階段已變更。', 'AbortError');
    await receiveReports(result, generation, undefined, signal);
    signal.throwIfAborted();
    if (generation !== sessionGeneration.current) throw new DOMException('使用階段已變更。', 'AbortError');
    if (result.official_query) {
      setDateFrom(result.official_query.start_date); setDateTo(result.official_query.end_date);
    }
    return result;
  }

  async function restoreCachedWorkspace(dataset: ImportedDataset, metadata: DeviceCacheMetadata, lease: DeviceCacheLease, signal: AbortSignal) {
    const generation = sessionGeneration.current, expectedIdentity = sessionIdentity.current;
    const current = await api.session(signal); signal.throwIfAborted();
    if (generation !== sessionGeneration.current || sessionKey(current) !== expectedIdentity || verifiedCacheProfile(current) !== lease.profile_key)
      throw new DOMException('目前驗證身分已變更，沒有開啟先前使用者的快取。', 'AbortError');
    if (typeof current.report_revision !== 'number' || !Number.isSafeInteger(current.report_revision) || current.report_revision < 0)
      throw new Error('目前伺服器尚未提供快取還原版本防護，請更新伺服器後再開啟本機快取。');
    const existing = await api.currentReports(signal); signal.throwIfAborted();
    if (existing.session_token !== current.csrf_token) throw new Error(SESSION_CHANGED_MESSAGE);
    const original = dataset.laboratoryMetadata.cache_provenance;
    const sourceQuery = original?.source_query ?? dataset.laboratoryMetadata.official_query;
    // Reloading a page must not replace a newer in-memory official laboratory
    // read with an older local snapshot. Its source snapshots remain labelled.
    const keepLive = Boolean(existing.fetched_at && !existing.cache_provenance &&
      Date.parse(existing.fetched_at) >= Date.parse(dataset.laboratoryMetadata.fetched_at));
    const result = keepLive ? existing : await api.restoreCachedReports({
      expected_profile_key: lease.profile_key, expected_report_revision: current.report_revision,
      saved_at: metadata.saved_at, source_fetched_at: dataset.laboratoryMetadata.fetched_at,
      source_complete: original?.source_complete ?? dataset.laboratoryMetadata.complete,
      ...(sourceQuery === undefined ? {} : { source_query: sourceQuery }), document: JSON.parse(dataset.laboratoryJSON) as unknown,
    }, signal);
    const [verified, nextCatalog, consent] = await Promise.all([api.session(signal), api.catalog(signal), inspectDeviceCache(lease.profile_key)]);
    signal.throwIfAborted();
    if (generation !== sessionGeneration.current || sessionKey(verified) !== expectedIdentity || verifiedCacheProfile(verified) !== lease.profile_key || result.session_token !== verified.csrf_token)
      throw new DOMException(SESSION_CHANGED_MESSAGE, 'AbortError');
    if (!consent.lease || !sameDeviceCacheLease(lease, consent.lease))
      throw new Error('快取在還原期間已更新或清除，沒有把舊資料放回工作區。');
    invalidateDatasetOperations();
    installSession(verified); setCatalog(nextCatalog); setReport(result); setAssessmentStale(false); resetFilters();
    const source = result.cache_provenance?.source_query ?? result.official_query;
    setDateFrom(source?.start_date ?? ''); setDateTo(source?.end_date ?? '');
    setDataSnapshot(cachedSourceSnapshot(dataset.snapshot, metadata.saved_at));
    dataAttachmentsRef.current = dataset.attachments; setDataAttachments(dataset.attachments);
    setImportedDataCatalog(dataset.catalog); setImportedDatasetProducer(dataset.producer); setImportedLaboratoryMetadata(null);
    setRestorationContext(null); setCacheWorkspace(true);
    return keepLive;
  }

  async function clearCachedWorkspace(profileKey: string, scope: 'cache_only' | 'all_reports', signal: AbortSignal) {
    if (verifiedCacheProfile(session) !== profileKey) throw new DOMException(SESSION_CHANGED_MESSAGE, 'AbortError');
    const clearActive = scope === 'all_reports' || cacheWorkspace || Boolean(report.cache_provenance);
    const generation = clearActive ? ++sessionGeneration.current : sessionGeneration.current;
    if (clearActive) {
      const retained = scope === 'cache_only' && !report.cache_provenance ? report : null;
      clearSessionRecords(); setReport(retained ?? { records: [], fetched_at: '', complete: false, warnings: [] });
    }
    try {
      await api.clearCachedReports(profileKey, scope, signal);
      const next = await api.session(signal); signal.throwIfAborted();
      if (generation !== sessionGeneration.current) throw new DOMException(SESSION_CHANGED_MESSAGE, 'AbortError');
      if (verifiedCacheProfile(next) !== profileKey || sessionKey(next) !== sessionIdentity.current) {
        await expireOfficialSession(); throw new DOMException(SESSION_CHANGED_MESSAGE, 'AbortError');
      }
      installSession(next);
    } catch (failure) {
      if (isSessionInvalidation(failure)) await expireOfficialSession();
      throw failure;
    }
  }

  async function refreshAllWorkspace(signal: AbortSignal) {
    const generation = sessionGeneration.current;
    setBusy('正在重新取得全部可讀取來源…'); setError('');
    let snapshot = emptyHealthData();
    try {
      const currentCatalog = await api.dataCatalog(signal); signal.throwIfAborted();
      if (generation !== sessionGeneration.current) throw new DOMException(SESSION_CHANGED_MESSAGE, 'AbortError');
      setDataCatalog(currentCatalog.categories);
      setDataFieldTerms(currentCatalog.field_terms ?? []);
      try { await fetchLaboratoryForWorkspace(signal); }
      catch (failure) {
        signal.throwIfAborted();
        if (isSessionInvalidation(failure)) throw failure;
        setReport({ records: [], fetched_at: '', complete: false, warnings: [`本輪檢驗尚未取得：${readableError(failure)}`] });
      }
      const acquired = await acquireHealthData({ snapshot, categories: currentCatalog.categories.map(category => category.id),
        query: { from: '', to: '' }, mode: 'refresh', signal,
        fetchReport: (category, reference, query, signal) => api.supplementary(category, query.from, query.to, reference, signal),
        classifyFailure: failure => ({ message: readableError(failure), expired: isSessionInvalidation(failure),
          retryable: failure instanceof TypeError || failure instanceof ApiError && [502, 503, 504].includes(failure.status) }),
        onUpdate: next => { snapshot = next; if (generation === sessionGeneration.current) setDataSnapshot(next); },
        onProgress: progress => { if (generation === sessionGeneration.current) setBusy(`正在取得${progress.phase === 'lists' ? '來源清單' : '明細'}：${progress.done}/${progress.total}；未成功 ${progress.failed}`); },
      });
      if (acquired.expired) { await expireOfficialSession(); throw new DOMException(SESSION_CHANGED_MESSAGE, 'AbortError'); }
      signal.throwIfAborted();
    } catch (failure) {
      if (signal.aborted && generation === sessionGeneration.current) {
        setDataSnapshot({ ...snapshot, states: Object.fromEntries(Object.entries(snapshot.states).map(([id, state]) =>
          [id, state.status === 'loading' ? { ...state, status: 'cancelled' } : state])) });
      } else if (isSessionInvalidation(failure)) await expireOfficialSession();
      throw failure;
    } finally {
      if (generation === sessionGeneration.current) {
        // This acquisition runs outside SupplementaryData's local controller.
        // Install its completed/partial snapshot in a fresh view as well as the
        // export/cache model, and retire callbacks captured by the empty view.
        invalidateDatasetOperations(); setBusy('');
      }
    }
  }

  async function restoreDataset(dataset: ImportedDataset, collection?: CollectionRestoration) {
    if (datasetVersion !== datasetVersionRef.current || controlsBusy)
      throw new Error('使用階段已變更或仍在處理資料，請重新選取資料包。');
    const generation = ++sessionGeneration.current;
    invalidateDatasetOperations();
    setBusy('正在還原完整資料包…');
    try {
      const next = await api.importReports(new File([dataset.laboratoryJSON], 'healthbank-labs.json', { type: 'application/json' }));
      if (generation !== sessionGeneration.current) return;
      clearSessionRecords();
      enterUnverifiedMode('import', next.session_token);
      await receiveReports(next, generation, 'import');
      if (generation !== sessionGeneration.current) return;
      // Keep the server's import-mode laboratory assessment. Historical query
      // metadata belongs to the archive, never to current authentication proof.
      // Session refresh may already have mounted an empty workspace while the
      // catalog was loading. Install the archive and its new mount key together.
      invalidateDatasetOperations();
      setDataSnapshot(dataset.snapshot);
      dataAttachmentsRef.current = dataset.attachments;
      setDataAttachments(dataset.attachments);
      setImportedDataCatalog(dataset.catalog);
      setImportedLaboratoryMetadata(dataset.laboratoryMetadata);
      setImportedDatasetProducer(dataset.producer);
      setRestorationContext(collection ?? null);
      setImportOpen(false); navigate('data');
      setMessage('完整資料包已還原至獨立匯入模式；檔案來源及完整性描述未經本次官方連線驗證。');
    } catch (failure) {
      if (generation !== sessionGeneration.current) return;
      await reconcileFailedSessionMutation(failure, generation);
      throw failure;
    } finally { if (generation === sessionGeneration.current) setBusy(''); }
  }

  async function refreshSession(generation: number, expectedMode?: 'import' | 'demo', signal?: AbortSignal, expectedToken?: string) {
    const next = await api.session(signal);
    signal?.throwIfAborted();
    if (generation !== sessionGeneration.current) return;
    const changed = (expectedMode ? next.mode !== expectedMode : sessionKey(next) !== sessionIdentity.current) ||
      expectedToken !== undefined && next.csrf_token !== expectedToken;
    if (changed) {
      // A cookie can change in another tab while a successful read is in flight.
      // Do not combine that response with a different person's session/settings.
      sessionGeneration.current += 1;
      clearSessionRecords();
      installSession(next);
      setBusy('');
      setError(SESSION_CHANGED_MESSAGE);
      return;
    }
    if (sessionKey(next) !== sessionIdentity.current) clearMedicalDataset();
    installSession(next);
    return next;
  }

  async function receiveReports(next: LiveReportResponse, generation: number, expectedMode?: 'import' | 'demo', signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (generation !== sessionGeneration.current) return;
    const results = await Promise.allSettled([refreshSession(generation, expectedMode, signal, next.session_token), api.catalog(signal)]);
    signal?.throwIfAborted();
    if (generation !== sessionGeneration.current) return;
    if (results.some(result => result.status === 'rejected' && isSessionInvalidation(result.reason))) {
      await expireOfficialSession(); return;
    }
    if (results[0].status === 'rejected') {
      const message = `資料已取得，但使用階段狀態無法更新。${readableError(results[0].reason)}`;
      // Successful explicit import/demo already establishes an isolated local
      // mode. Ordinary reads must await matching-session proof before display.
      if (!expectedMode) throw new Error(message);
      setError(message);
    } else setError('');
    setReport(next);
    if (!next.official_query) clearReportRange();
    setAssessmentStale(false);
    resetFilters();
    if (results[1].status === 'fulfilled') setCatalog(results[1].value);
    else setError(`資料已取得，但參考項目目錄無法更新。${readableError(results[1].reason)}`);
  }

  function loggedIn(next: Session, notice = '', consent = false): Promise<void> {
    sessionGeneration.current += 1;
    clearMedicalDataset();
    sessionIdentity.current = `${next.mode}:${next.csrf_token ?? ''}`;
    setSession(next);
    setCsrfToken(next.csrf_token);
    setReport(EMPTY_REPORT);
    setDetail(null);
    setBaseline(null);
    clearSessionCatalog();
    clearReportRange();
    setLoginOpen(false);
    setError('');
    navigate('overview');
    setConsentFor(consent ? sessionKey(next) : "");
    setCacheLoginRequest(current => current + 1);
    if (notice) setMessage(notice);
    return Promise.resolve();
  }

  async function expireOfficialSession() {
    const generation = ++sessionGeneration.current;
    clearSessionRecords();
    sessionIdentity.current = 'anonymous:';
    setCsrfToken();
    setBusy('正在確認新的使用階段…');
    setError(SESSION_CHANGED_MESSAGE);
    setSession((current) => ({
      ...current,
      authenticated: false,
      mode: 'anonymous',
      settings: {
        ...defaultSettings(),
        theme: current.settings.theme,
        font_scale: current.settings.font_scale,
      },
    }));
    try {
      // Reconcile the browser's current session without logging out a different
      // person who may have connected in another tab after this caller expired.
      const current = await api.session();
      if (generation !== sessionGeneration.current) return;
      installSession(current);
    } catch {
      /* Local report is already removed; the next login renews its session and CAPTCHA. */
    } finally {
      if (generation === sessionGeneration.current) setBusy('');
    }
  }

  const demand = useRef<AbortController | null>(null);
  const identity = sessionKey(session);
  const readyForSource = persisted && !controlsBusy && !loginOpen && !importOpen && !restorationContext;
  function loadSource(next: View, quiet: boolean) {
    const connection = (navigator as Navigator & { connection?: EventTarget & {saveData?: boolean} }).connection;
    const previous = dataSnapshot.reports['medicine'];
    const category = neededSource(next, previous?.fetched_at ?? '', auto.now, cacheWorkspace);
    if (!readyForSource || !category || document.hidden || !navigator.onLine ||
        (quiet && (next === view || connection?.saveData)) || dataSnapshot.query.from || dataSnapshot.query.to ||
        !dataCatalog.some(item => item.id === category) || demand.current && !demand.current.signal.aborted) return;
    const controller = demand.current = new AbortController();
    const {signal} = controller;
    if (quiet) {
      cancelOnActivity(window, controller);
      connection?.addEventListener('change', () => controller.abort(), {signal});
    }
    const run = async () => {
      try {
        if (signal.aborted || document.hidden || identity !== sessionIdentity.current) return;
        const result = await acquireHealthData({
          snapshot: dataSnapshot, categories: [category], query: {from:'', to:''}, mode:'refresh', signal, listsOnly:true,
          fetchReport: (id, ref, query, token) => api.supplementary(id, query.from, query.to, ref, token),
          classifyFailure: failure => ({message: readableError(failure), expired: isSessionInvalidation(failure), retryable: false}),
          onUpdate: () => {}, onProgress: () => {},
        });
        signal.throwIfAborted();
        if (identity !== sessionIdentity.current) return;
        if (result.expired) { await expireOfficialSession(); return; }
        const state = result.snapshot.states[category];
        if (state?.status === 'ready') setDataSnapshot(current => current === dataSnapshot ? result.snapshot : current);
        else if (!quiet) setError(state?.error ?? '未能取得用藥紀錄。');
      } catch (error) {
        if (!quiet && !signal.aborted && identity === sessionIdentity.current) setError(readableError(error));
      } finally { controller.abort(); }
    };
    if (!quiet) { void run(); return; }
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback !== 'function') { controller.abort(); return; }
      const id = window.requestIdleCallback(() => { void run(); });
      signal.addEventListener('abort', () => window.cancelIdleCallback(id), {once:true});
    }, 450);
    signal.addEventListener('abort', () => window.clearTimeout(timer), {once:true});
  }
  const openSource = useEffectEvent(() => loadSource(view, false));
  const hasCatalog = dataCatalog.length > 0;
  useEffect(() => {
    if (readyForSource && hasCatalog && view === 'data') openSource();
    return () => demand.current?.abort();
  }, [identity, view, readyForSource, hasCatalog]);

  async function reconcileFailedSessionMutation(failure: unknown, generation: number) {
    if (generation !== sessionGeneration.current) return;
    if (isSessionInvalidation(failure)) { await expireOfficialSession(); return; }
    try {
      // A request may have committed even when its response was lost. Read the
      // current generation without replaying login/import/logout/deletion.
      await refreshSession(generation);
    } catch {
      if (generation === sessionGeneration.current) await expireOfficialSession();
    }
  }

  async function fetchReports(mode: ReportQueryMode, signal?: AbortSignal) {
    const generation = sessionGeneration.current;
    const from = mode === 'all_history' ? '' : dateFrom;
    const to = mode === 'all_history' ? '' : dateTo;
    if (mode === 'custom' && (!from || !to || from > to)) {
      setError('請選擇有效的開始與結束日期，開始日期不可晚於結束日期。');
      return;
    }
    setBusy(mode === 'all_history'
      ? '正在向健康存摺查詢全部歷史檢驗資料…'
      : '正在向健康存摺查詢指定期間的檢驗資料…');
    setError('');
    setMessage('');
    try {
      const result = await api.reports(from, to, signal);
      signal?.throwIfAborted();
      await receiveReports(result, generation, undefined, signal);
      if (generation !== sessionGeneration.current) return;
      if (result.official_query) {
        setDateFrom(result.official_query.start_date);
        setDateTo(result.official_query.end_date);
      }
      setRangeOpen(false);
      setMessage(`已取得本次查詢回傳的 ${result.records.length} 筆檢驗結果。`);
    } catch (error) {
      if (signal?.aborted) return;
      if (generation !== sessionGeneration.current) return;
      if (isSessionInvalidation(error)) {
        await expireOfficialSession();
      } else setError(readableError(error));
    } finally {
      if (generation === sessionGeneration.current) setBusy('');
    }
  }

  async function importFile(file: File) {
    const generation = ++sessionGeneration.current;
    invalidateDatasetOperations();
    try {
      const next = await api.importReports(file);
      if (generation !== sessionGeneration.current) return;
      clearSessionRecords();
      enterUnverifiedMode('import', next.session_token);
      await receiveReports(next, generation, 'import');
      if (generation !== sessionGeneration.current) return;
      setImportOpen(false);
      navigate('overview');
      setMessage(`已整理 ${next.records.length} 筆檢驗紀錄。`);
    } catch (failure) {
      if (generation !== sessionGeneration.current) return;
      await reconcileFailedSessionMutation(failure, generation);
      throw failure;
    }
  }

  async function openDemo() {
    const generation = ++sessionGeneration.current;
    clearMedicalDataset();
    setBusy('正在載入合成示範資料…');
    setError('');
    try {
      const next = await api.demo();
      if (generation !== sessionGeneration.current) return;
      clearSessionRecords();
      enterUnverifiedMode('demo', next.session_token);
      await receiveReports(next, generation, 'demo');
      if (generation !== sessionGeneration.current) return;
      navigate('overview');
    } catch (error) {
      if (generation === sessionGeneration.current) {
        await reconcileFailedSessionMutation(error, generation);
        if (generation === sessionGeneration.current) setError(readableError(error));
      }
    } finally {
      if (generation === sessionGeneration.current) setBusy('');
    }
  }

  async function logout(deleteRemote = false) {
    const generation = ++sessionGeneration.current;
    invalidateDatasetOperations();
    setBusy('正在結束使用階段…');
    setError('');
    try {
      const next = deleteRemote ? await api.deleteSettings(settings.revision) : await api.logout();
      if (generation !== sessionGeneration.current) return;
      clearMedicalDataset();
      sessionIdentity.current = `${next.mode}:${next.csrf_token ?? ''}`;
      setSession({
        ...next,
        settings: { ...next.settings, theme: settings.theme, font_scale: settings.font_scale },
      });
      setCsrfToken(next.csrf_token);
      setReport(EMPTY_REPORT);
      setDetail(null);
      setBaseline(null);
      clearSessionCatalog();
      clearReportRange();
      resetFilters();
      navigate('overview');
      setMessage(deleteRemote ? '伺服器現行設定已刪除，本站所有裝置工作階段已失效；本機保存及營運者備份須另行管理。' : '已結束使用階段並清除目前報告。');
    } catch (error) {
      if (generation === sessionGeneration.current) {
        await reconcileFailedSessionMutation(error, generation);
        if (generation === sessionGeneration.current) setError(readableError(error));
      }
    } finally {
      if (generation === sessionGeneration.current) setBusy('');
    }
  }

  function clearReportRange() {
    setDateFrom('');
    setDateTo('');
    setRangeOpen(false);
  }

  function clearSessionCatalog() {
    setRestoreBaselinesOpen(false);
    setCatalog((current) => ({
      ...current,
      items: current.items.filter((item) => item.builtin).map((item) => ({
        ...item,
        reference_low: null,
        reference_high: null,
      })),
    }));
  }

  async function commitSettings(next: Settings, reassess = false, onSaved?: (saved: Settings) => void) {
    if (booting || dataBusy || busy !== '') throw new Error('資料正在更新，請稍候再修改設定。');
    if (settingsLock.current) throw new Error('上一個設定正在儲存，請稍候再操作。');
    const generation = sessionGeneration.current;
    settingsLock.current = true;
    setSettingsBusy(true);
    try {
      const saved = await api.saveSettings(next);
      if (generation !== sessionGeneration.current) return false;
      onSaved?.(saved);
      setSession((current) => ({ ...current, settings: saved }));
      if (reassess && report.records.length) {
        setAssessmentStale(true);
        try {
          const current = await api.currentReports();
          await refreshSession(generation, undefined, undefined, current.session_token);
          if (generation !== sessionGeneration.current) return false;
          setReport(current);
          setAssessmentStale(false);
        } catch (error) {
          if (generation !== sessionGeneration.current) return false;
          throw new Error(`設定已儲存，但報告顏色尚未重新判讀。${readableError(error)}`, { cause: error });
        }
      }
      return true;
    } catch (failure) {
      if (generation !== sessionGeneration.current) return false;
      if (isSessionInvalidation(failure)) { await expireOfficialSession(); return false; }
      if (failure instanceof Error && isSessionInvalidation(failure.cause)) { await expireOfficialSession(); return false; }
      throw failure;
    } finally {
      settingsLock.current = false;
      setSettingsBusy(false);
    }
  }

  function changeAppearance(patch: Partial<Settings>) {
    const generation = sessionGeneration.current;
    startTransition(async () => {
      preview(patch);
      try {
        await writeAppearance(generation, session.settings, patch, () => generation === sessionGeneration.current,
          async value => {
            let acknowledged: Settings | undefined;
            await commitSettings(value, false, saved => { acknowledged = saved; });
            return acknowledged;
          });
      }
      catch (error) { if (generation === sessionGeneration.current) setError(readableError(error)); }
    });
  }
  function toggleFavorite(key: string) {
    const generation = sessionGeneration.current;
    const favorites = settings.favorites.includes(key)
      ? settings.favorites.filter((value) => value !== key)
      : [...settings.favorites, key];
    startTransition(async () => {
      const next = { ...settings, favorites };
      preview(next);
      try { await commitSettings(next); }
      catch (error) { if (generation === sessionGeneration.current) setError(readableError(error)); }
    });
  }
  async function saveOverride(key: string, value: ItemOverride | null) {
    const overrides = value === null
      ? Object.fromEntries(Object.entries(settings.overrides).filter(([entryKey]) => entryKey !== key))
      : { ...settings.overrides, [key]: value };
    const applied = await commitSettings({ ...settings, overrides }, true);
    if (!applied) return;
    setMessage(
      value === null
        ? '此項目已還原預設規則。'
        : persisted
          ? '個人基準已儲存，報告顏色已更新。'
          : '本次使用的個人基準已更新。',
    );
  }
  async function restoreAllBaselines() {
    const generation = sessionGeneration.current;
    setRestoreBaselinesError('');
    try {
      const applied = await commitSettings({ ...settings, overrides: {} }, true);
      if (!applied) return;
      setRestoreBaselinesOpen(false);
      setMessage('所有個人基準已還原為預設規則，關注項目與閱讀設定已保留。');
    } catch (error) {
      if (generation === sessionGeneration.current) setRestoreBaselinesError(readableError(error));
    }
  }

  async function reassessReports() {
    const generation = sessionGeneration.current;
    setBusy('正在重新套用設定…');
    try {
      const result = await api.currentReports();
      await refreshSession(generation, undefined, undefined, result.session_token);
      if (generation !== sessionGeneration.current) return;
      setReport(result);
      setAssessmentStale(false);
    } catch (error) {
      if (generation === sessionGeneration.current) {
        if (isSessionInvalidation(error)) await expireOfficialSession();
        else setError(readableError(error));
      }
    } finally {
      if (generation === sessionGeneration.current) setBusy('');
    }
  }

  function exportCsv() {
    downloadText(
      toCsv(selectedExportRecords),
      `檢驗比較${isDemo ? '-合成示範' : ''}-${today()}.csv`,
      'text/csv;charset=utf-8',
    );
  }

  const [, rangeAction] = useActionState(async () => fetchReports('custom'), undefined);
  const toolbar = (
    <div className="filter-bar" aria-busy={query !== deferredQuery}>
      <label className="search-field">
        <Icon name="search" />
        <span className="sr-only">搜尋檢驗項目或醫令代碼</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜尋項目、縮寫或醫令代碼"
        />
      </label>
      <label className="select-field">
        <span className="sr-only">檢驗類別</span>
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">全部類別</option>
          {categories.map((value) => (
            <option key={value} value={value}>
              {categoryLabel(value)}
            </option>
          ))}
        </select>
      </label>
      {view !== 'settings' && (
        <label className="select-field">
          <span className="sr-only">比較年度</span>
          <select value={year} onChange={(event) => setYear(event.target.value)}>
            <option value="all">全部年度</option>
            {years.map((value) => (
              <option key={value} value={value}>
                {yearLabel(value)}
              </option>
            ))}
          </select>
        </label>
      )}
      {view !== 'settings' && (
        <>
          <button
            className={`filter-chip ${onlyFavorites ? 'active' : ''}`}
            aria-pressed={onlyFavorites}
            onClick={() => setOnlyFavorites(!onlyFavorites)}
          >
            <Icon name="star" size={17} />
            關注項目
          </button>
          <button
            className={`filter-chip ${onlyAbnormal ? 'active' : ''}`}
            aria-pressed={onlyAbnormal}
            onClick={() => setOnlyAbnormal(!onlyAbnormal)}
          >
            異常項目
          </button>
        </>
      )}
    </div>
  );

  return { appearanceBusy, loadSource, NAV, Panel, archivedAttachments, assessmentStale, attentionRecords, auto, baseline, booting, builtinCount, busy, cacheWorkspace, catalog, catalogByKey, categories, category, changeAppearance, clearReportRange, commitSettings, configurableKeys, configuredGroups, controlsBusy, customBaselineCount, dataAttachments, dataAttachmentsRef, dataCatalog, dataCatalogError, dataCatalogLoading, dataFieldTerms, dataSnapshot, datasetExportReport, datasetProducer, datasetVersion, datasetVersionRef, dateFrom, dateTo, detail, deviceCache, error, expireOfficialSession, exportCsv, fetchLaboratoryForWorkspace, filteredGroups, granularity, groupNames, groups, importFile, importOpen, importedDatasetProducer, isDemo, loggedIn, loginOpen, logout, mainHeading, message, nav, navigate, openDemo, openImport, openLogin, openTrend, persisted, printOpen, priorityCount, rangeAction, rangeOpen, reassessReports, reconcileFailedSessionMutation, reconcileObservedSession, reloadDataCatalog, report, resetFilters, restorationContext, restoreAllBaselines, restoreBaselinesError, restoreBaselinesOpen, restoreDataset, retainAttachment, saveOverride, selectedExportRecords, selectedGroup, session, sessionGeneration, setBaseline, setDataAttachments, setDataBatchActive, setDataBusy, setDataSnapshot, setDateFrom, setDateTo, setDetail, setError, setGranularity, setImportOpen, setLoginOpen, setMessage, setOnlyAbnormal, setPrintOpen, setRangeOpen, setReport, setRestorationContext, setRestoreBaselinesError, setRestoreBaselinesOpen, setSelectedGroupId, setYear, settings, settingsBusy, terminology, today, toggleFavorite, toolbar, trendGroup, uniqueDates, unknownDateCount, view, visibleConfigurationGroups, workBusy, workspaceCatalog, year, years };
}
