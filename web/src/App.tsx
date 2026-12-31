// Copyright (c) 2026 bestkakkoii llc.
// SPDX-License-Identifier: MIT
import {Activity, Suspense, ViewTransition, useState, type ReactNode} from 'react';
import {useWorkspace} from './use-workspace';
import {Workspace} from './workspace-context';
import AppShell from './shell/AppShell';
import Welcome, {WelcomePreview} from './views/WelcomeView';
import Overview from './views/OverviewView';
import {Records, Comparison, Trends, Settings} from './views/load';
import {AnalysisProvider} from './AnalysisContext';
import {Loading} from './ui';

// Hidden Activity still renders its children in the background. Wait for
// the first visit before importing a view, then retain its local state.
function VisitedView({active, children}: {active: boolean; children: ReactNode}) {
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!active && !visited) return null;
  return <Activity mode={active ? 'visible' : 'hidden'}>{children}</Activity>;
}

export default function App() {
  const workspace = useWorkspace();
  const {session, settings, persisted, commitSettings, view, booting, report} = workspace;
  // Session reconciliation can replace the whole keyed shell, including
  // its heading and sync status. Mount it once the initial identity is known.
  // Retain the shell's viewport height and top inset while a route suspends.
  const pending = <div className="main-shell"><div className="boot-screen"><Loading label="正在開啟健康工作站…" /></div></div>;
  if (booting) return <WelcomePreview />;
  return <Workspace value={workspace}>
    <AnalysisProvider key={`${session.mode}:${session.csrf_token ?? ''}`} initial={settings.analysis} persisted={persisted}
      onSave={analysis => commitSettings({ ...settings, analysis })}>
      <Suspense fallback={pending}>
        <AppShell>
          <ViewTransition name="view" update={{default: 'none', forward: 'auto', backward: 'auto'}}>
            {!report.records.length && view !== 'settings' && view !== 'data' && <Welcome />}
            {!!report.records.length && <>
              <VisitedView active={view === 'overview'}><Overview /></VisitedView>
              <VisitedView active={view === 'comparison'}><Comparison /></VisitedView>
              <VisitedView active={view === 'trends'}><Trends /></VisitedView>
            </>}
            {view === 'settings' && <Settings />}
            <VisitedView active={view === 'data'}><Records /></VisitedView>
          </ViewTransition>
        </AppShell>
      </Suspense>
    </AnalysisProvider>
  </Workspace>;
}
