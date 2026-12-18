import { useState } from 'react';
import { ContractsView } from './components/ContractsView';
import { ForgeWorkspace } from './components/ForgeWorkspace';
import { TeardownWorkspace } from './components/TeardownWorkspace';
import { ActiveWorkspace, TopBar } from './components/TopBar';
import { TaxonomyView } from './components/TaxonomyView';
import { ForgeSpec, TeardownMode, TeardownReport } from './engines/types';

export default function App() {
  const [activeWorkspace, setActiveWorkspace] = useState<ActiveWorkspace>('teardown');
  const [teardownMode, setTeardownMode] = useState<TeardownMode>('autopsia');
  const [teardownReport, setTeardownReport] = useState<TeardownReport | null>(null);
  const [forgeSpec, setForgeSpec] = useState<ForgeSpec | null>(null);

  const canExport =
    (activeWorkspace === 'teardown' && teardownReport !== null) ||
    (activeWorkspace === 'forge' && forgeSpec !== null);

  function handleExportMarkdown() {
    let filename = '';
    let content = '';

    if (activeWorkspace === 'teardown' && teardownReport) {
      filename = `${teardownReport.projectName}-teardown-${teardownMode}.md`;
      if (teardownMode === 'cirurgico') {
        content = teardownReport.markdownArtifact1;
      } else if (teardownMode === 'salvage') {
        content = teardownReport.markdownArtifact2;
      } else {
        content = `${teardownReport.markdownArtifact1}\n\n---\n\n${teardownReport.markdownArtifact2}`;
      }
    } else if (activeWorkspace === 'forge' && forgeSpec) {
      filename = `${forgeSpec.toolName}-forge-spec.md`;
      content = forgeSpec.markdown;
    }

    if (!content) return;

    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div id="top" className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={setActiveWorkspace}
        canExport={canExport}
        onExportMarkdown={handleExportMarkdown}
      />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 md:px-6 py-6">
        {activeWorkspace === 'teardown' && (
          <TeardownWorkspace
            report={teardownReport}
            mode={teardownMode}
            onChangeMode={setTeardownMode}
            onReportGenerated={setTeardownReport}
          />
        )}

        {activeWorkspace === 'forge' && (
          <ForgeWorkspace spec={forgeSpec} onSpecGenerated={setForgeSpec} />
        )}

        {activeWorkspace === 'taxonomy' && <TaxonomyView />}

        {activeWorkspace === 'contracts' && <ContractsView />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>CyberHuntLab · Teardown &amp; Forge · Análise forense local sem envio de código a terceiros</span>
          <span>Módulos A–H &amp; Contrato Anti-Genérico</span>
        </div>
      </footer>
    </div>
  );
}
