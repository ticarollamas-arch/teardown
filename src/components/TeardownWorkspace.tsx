import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileArchive,
  RotateCcw,
  Terminal,
  Upload,
} from 'lucide-react';
import { ChangeEvent, DragEvent, Fragment, useRef, useState } from 'react';
import {
  buildCalibrationZipBuffer,
  CALIBRATION_FIXTURES,
  CalibrationFixtureMeta,
} from '../engines/calibrationFixtures';
import { analyzeProjectFiles, extractFilesFromZip } from '../engines/teardownEngine';
import { DecisionType, TeardownMode, TeardownReport } from '../engines/types';

interface TeardownWorkspaceProps {
  report: TeardownReport | null;
  mode: TeardownMode;
  onChangeMode: (mode: TeardownMode) => void;
  onReportGenerated: (report: TeardownReport | null) => void;
}

type ResultTab = 'matrix' | 'demolition' | 'prompt' | 'audit';

export function TeardownWorkspace({
  report,
  mode,
  onChangeMode,
  onReportGenerated,
}: TeardownWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activeTab, setActiveTab] = useState<ResultTab>('matrix');
  const [decisionFilter, setDecisionFilter] = useState<'ALL' | DecisionType>('ALL');
  const [pathQuery, setPathQuery] = useState('');
  const [expandedAnchors, setExpandedAnchors] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function processZipBytes(bytes: ArrayBuffer | Uint8Array, fallbackName?: string) {
    setLoading(true);
    setError(null);
    try {
      const { projectName, files } = await extractFilesFromZip(bytes);
      const nextReport = analyzeProjectFiles(projectName || fallbackName || 'projeto', files, mode);
      onReportGenerated(nextReport);
      setActiveTab(mode === 'salvage' ? 'prompt' : 'matrix');
      setDecisionFilter('ALL');
      setPathQuery('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha desconhecida ao ler arquivo ZIP.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setError('Selecione um arquivo com extensão .zip válida.');
      return;
    }
    const buffer = await file.arrayBuffer();
    await processZipBytes(buffer, file.name.replace(/\.zip$/i, ''));
    e.target.value = '';
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setError('Apenas arquivos .zip são suportados na autópsia.');
      return;
    }
    const buffer = await file.arrayBuffer();
    await processZipBytes(buffer, file.name.replace(/\.zip$/i, ''));
  }

  async function handleLoadFixture(id: CalibrationFixtureMeta['id']) {
    setLoading(true);
    setError(null);
    try {
      const { filename, buffer } = await buildCalibrationZipBuffer(id);
      await processZipBytes(buffer, filename.replace(/\.zip$/i, ''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao montar fixture ZIP.');
      setLoading(false);
    }
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  function handleModeSwitch(nextMode: TeardownMode) {
    onChangeMode(nextMode);
    if (report) {
      onReportGenerated({ ...report, mode: nextMode });
      if (nextMode === 'salvage') {
        setActiveTab('prompt');
      } else if (nextMode === 'cirurgico' && activeTab === 'prompt') {
        setActiveTab('matrix');
      }
    }
  }

  const toggleExpand = (path: string) => {
    setExpandedAnchors((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const availableTabs: Array<{ id: ResultTab; label: string }> =
    mode === 'salvage'
      ? [{ id: 'prompt', label: 'Artefato 2 · Prompt de Reconstrução' }]
      : mode === 'cirurgico'
      ? [
          { id: 'matrix', label: 'Diagnóstico & Matriz' },
          { id: 'demolition', label: 'Plano de Demolição' },
          { id: 'audit', label: 'Inventário & Auditoria H' },
        ]
      : [
          { id: 'matrix', label: 'Diagnóstico & Matriz' },
          { id: 'demolition', label: 'Plano de Demolição' },
          { id: 'prompt', label: 'Artefato 2 · Prompt de Reconstrução' },
          { id: 'audit', label: 'Inventário & Auditoria H' },
        ];

  const visibleMatrix =
    report?.matrix.filter((row) => {
      const matchesDecision = decisionFilter === 'ALL' || row.decision === decisionFilter;
      const q = pathQuery.trim().toLowerCase();
      const matchesPath =
        !q ||
        row.path.toLowerCase().includes(q) ||
        row.codes.some((c) => c.toLowerCase().includes(q));
      return matchesDecision && matchesPath;
    }) ?? [];

  const getSurColor = (sur: number) => {
    if (sur <= 25) return 'text-red-700';
    if (sur <= 50) return 'text-amber-700';
    if (sur <= 75) return 'text-blue-700';
    return 'text-emerald-700';
  };

  const getDecisionTone = (d: DecisionType) => {
    switch (d) {
      case 'KEEP':
        return 'text-emerald-800 bg-emerald-50 border-emerald-200';
      case 'REWRITE':
        return 'text-amber-800 bg-amber-50 border-amber-200';
      case 'DELETE':
        return 'text-red-800 bg-red-50 border-red-200';
      case 'MERGE':
        return 'text-blue-800 bg-blue-50 border-blue-200';
    }
  };

  return (
    <section className="space-y-6">
      {/* Workspace Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="max-w-xl">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            TEARDOWN · Autópsia ZIP
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Inventário frio, taxonomia G01–G22, demolição em 5 fases e prompt de reconstrução.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md" role="group" aria-label="Modo de saída TEARDOWN">
            {(
              [
                { id: 'autopsia', label: 'autopsia' },
                { id: 'cirurgico', label: 'cirurgico' },
                { id: 'salvage', label: 'salvage' },
              ] as Array<{ id: TeardownMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleModeSwitch(opt.id)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  mode === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            onChange={handleFileInput}
            className="hidden"
            tabIndex={-1}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Anexar ZIP
          </button>

          {report && (
            <button
              type="button"
              onClick={() => {
                onReportGenerated(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Limpar
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-md p-4 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-red-900">Falha na inspeção do ZIP</p>
              <p className="text-xs text-red-800 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-medium text-red-800 hover:text-red-950 underline cursor-pointer"
          >
            Dispensar
          </button>
        </div>
      )}

      {/* Empty / Upload State */}
      {!report && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`lg:col-span-7 bg-white border rounded-md p-10 text-center transition-colors ${
              isDragging ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200'
            }`}
          >
            <div className="mx-auto w-12 h-12 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
              <FileArchive className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              {loading ? 'Descompactando e executando os 5 passes forenses...' : 'Anexe um projeto .zip para autópsia'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              O motor lê os arquivos reais do arquivo compactado, executa varredura de grep e AST/regex sem ler adjetivos do README primeiro, e devolve diagnóstico + prompt de reconstrução.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                Selecionar arquivo .zip do disco
              </button>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Processamento 100% local no navegador · Ignora node_modules, .git e dist
            </p>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-6 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Carcaças de Calibração (ZIPs Reais)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Gera o arquivo binário .zip real em memória e executa o mesmo pipeline de autópsia.
              </p>
            </div>

            <div className="divide-y divide-slate-200">
              {CALIBRATION_FIXTURES.map((fx) => (
                <div key={fx.id} className="py-4 first:pt-1 last:pb-1 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{fx.label}</h3>
                      <p className="text-xs font-mono text-slate-500 mt-0.5">{fx.expectedBand}</p>
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      aria-label={`Rodar autópsia em ${fx.label}`}
                      onClick={() => handleLoadFixture(fx.id)}
                      className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 text-slate-900 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Rodar autópsia
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{fx.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Results View */}
      {report && (
        <div className="space-y-6">
          {/* Verdict Summary Bar (Hidden only if salvage mode? Wait: salvage shows context + prompt, autopsia/cirurgico show full verdict) */}
          <div className="bg-white border border-slate-200 rounded-md p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
                  <span>{report.projectName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{report.inventory.totalFiles} arquivos</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{report.inventory.totalLines} linhas</span>
                  <span aria-hidden="true">·</span>
                  <span>modo {mode}</span>
                </div>
                <p className="text-base font-semibold text-slate-900">{report.verdictSummary}</p>
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Núcleo recuperável:</span>{' '}
                  <span className="font-mono">{report.recoverableNucleus}</span>
                </p>
                {report.goodFindings.length > 0 && (
                  <p className="text-xs text-emerald-800">
                    <span className="font-semibold">Aproveitável:</span> {report.goodFindings[0]}
                  </p>
                )}
              </div>

              <div className="flex items-baseline gap-6 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-6">
                <div>
                  <div className="text-xs font-medium text-slate-500">SUR</div>
                  <div className={`text-3xl font-bold font-mono tabular-nums ${getSurColor(report.sur)}`}>
                    {report.sur}
                    <span className="text-sm font-normal text-slate-400">/100</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Veredito</div>
                  <div className="text-sm font-semibold text-slate-900 capitalize mt-1">
                    {report.verdictBand}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Gates H</div>
                  <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums mt-1">
                    {report.hardGates.filter((g) => g.passed).length}/{report.hardGates.length}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-navigation tabs */}
          <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
            {availableTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-700 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: DIAGNÓSTICO & MATRIZ */}
          {activeTab === 'matrix' && mode !== 'salvage' && (
            <div className="space-y-8">
              {/* Subsystem quick readout */}
              <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Diagnóstico de Subsistemas (Módulo A)
                  </h2>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    Código {report.inventory.ratios.code} · UI {report.inventory.ratios.ui} · Config {report.inventory.ratios.config} · Testes {report.inventory.ratios.test} linhas
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200">
                  {[
                    { label: 'Motor de Análise', value: report.inventory.subsystems.engine },
                    { label: 'Persistência', value: report.inventory.subsystems.persistence },
                    { label: 'Backend / Rotas', value: report.inventory.subsystems.backend },
                    { label: 'Testes & Segredos', value: `${report.inventory.subsystems.tests} · ${report.inventory.subsystems.secrets}` },
                  ].map((item) => (
                    <div key={item.label} className="p-4 space-y-1">
                      <div className="text-xs font-medium text-slate-500">{item.label}</div>
                      <div className="text-xs font-medium text-slate-900 leading-relaxed">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Módulo D — Matriz de Decisão */}
              <div className="space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Matriz de Decisão (Módulo D)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Clique em qualquer módulo para inspecionar as âncoras literais arquivo:linha.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                      {(['ALL', 'REWRITE', 'DELETE', 'KEEP', 'MERGE'] as const).map((dec) => (
                        <button
                          key={dec}
                          type="button"
                          onClick={() => setDecisionFilter(dec)}
                          className={`px-2.5 py-1 text-xs font-mono font-medium rounded whitespace-nowrap shrink-0 cursor-pointer ${
                            decisionFilter === dec
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {dec === 'ALL' ? 'Todos' : dec}
                        </button>
                      ))}
                    </div>

                    <label className="sr-only" htmlFor="matrix-search">
                      Filtrar arquivos da matriz
                    </label>
                    <input
                      id="matrix-search"
                      type="search"
                      value={pathQuery}
                      onChange={(e) => setPathQuery(e.target.value)}
                      placeholder="Filtrar caminho ou G-code..."
                      className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md w-52 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Caminho</th>
                        <th className="py-3 px-4">Códigos</th>
                        <th className="py-3 px-4 text-right">IG</th>
                        <th className="py-3 px-4">Decisão</th>
                        <th className="py-3 px-4">Motivo</th>
                        <th className="py-3 px-4">Substitui por</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {visibleMatrix.map((row) => {
                        const fileData = report.files.find((f) => f.path === row.path);
                        const anchors = fileData?.anchors ?? [];
                        const isExpanded = Boolean(expandedAnchors[row.path]);
                        return (
                          <Fragment key={row.path}>
                            <tr
                              className="hover:bg-slate-50/80 transition-colors"
                            >
                              <td className="py-3 px-4 font-mono text-slate-900 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => toggleExpand(row.path)}
                                  className="inline-flex items-center gap-1.5 text-left hover:text-blue-700 cursor-pointer"
                                  aria-expanded={isExpanded}
                                >
                                  {anchors.length > 0 ? (
                                    isExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                    )
                                  ) : (
                                    <span className="w-3.5 inline-block" />
                                  )}
                                  <span>{row.path}</span>
                                </button>
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                                {row.codes.length > 0 ? row.codes.join(', ') : 'limpo'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                                {row.ig}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2 py-0.5 font-mono text-[11px] font-semibold border rounded ${getDecisionTone(
                                    row.decision
                                  )}`}
                                >
                                  {row.decision}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-700 max-w-sm">{row.reason}</td>
                              <td className="py-3 px-4 text-slate-600">{row.replaceWith}</td>
                            </tr>
                            {isExpanded && anchors.length > 0 && (
                              <tr className="bg-slate-50">
                                <td colSpan={6} className="px-6 py-3">
                                  <div className="space-y-2">
                                    {anchors.map((a, idx) => (
                                      <div
                                        key={`${a.code}-${a.line}-${idx}`}
                                        className="flex flex-col sm:flex-row sm:items-baseline gap-2 text-xs font-mono border-b border-slate-200 pb-2 last:border-b-0 last:pb-0"
                                      >
                                        <span className="font-semibold text-red-700 shrink-0">
                                          {a.code} · {a.file}:{a.line}
                                        </span>
                                        <code className="text-slate-800 bg-white px-2 py-0.5 border border-slate-200 rounded break-all">
                                          {a.snippet}
                                        </code>
                                        <span className="font-sans text-slate-600">
                                          — {a.explanation}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Módulo E — Diff Promessa vs Realidade */}
              <div className="space-y-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Diff Promessa vs Realidade (Módulo E)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Confronto direto entre o que o README/UI afirmam e o que o código executa de fato.
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Origem</th>
                        <th className="py-3 px-4">Promessa</th>
                        <th className="py-3 px-4">Realidade no Código</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Âncora</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {report.promiseDiff.length > 0 ? (
                        report.promiseDiff.map((p, idx) => (
                          <tr key={`${p.claim}-${idx}`}>
                            <td className="py-3 px-4 font-mono text-slate-600">{p.source}</td>
                            <td className="py-3 px-4 font-medium text-slate-900">{p.claim}</td>
                            <td className="py-3 px-4 text-slate-700">{p.reality}</td>
                            <td className="py-3 px-4 whitespace-nowrap font-mono font-semibold">
                              <span
                                className={
                                  p.status === 'CONFIRMADO'
                                    ? 'text-emerald-700'
                                    : p.status === 'PARCIAL'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                                }
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                              {p.anchor}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5} className="py-6 px-4 text-center text-slate-500">
                            Nenhuma promessa extraída do README ou botões da UI.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PLANO DE DEMOLIÇÃO (MÓDULO F) */}
          {activeTab === 'demolition' && mode !== 'salvage' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Plano de Demolição em 5 Fases (Módulo F)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Ordem executável com comandos reais de remoção, estabilização, construção do motor, ligação e prova.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {report.demolitionPlan.map((phase) => (
                  <div
                    key={phase.phase}
                    className="bg-white border border-slate-200 rounded-md p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Fase {phase.phase}. {phase.name} — {phase.objective}
                      </h3>
                      <button
                        type="button"
                        onClick={() => copyText(`phase-${phase.phase}`, phase.commands.join('\n'))}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedId === `phase-${phase.phase}` ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            Copiar comandos
                          </>
                        )}
                      </button>
                    </div>

                    <div className="bg-slate-900 text-slate-100 rounded p-3 font-mono text-xs overflow-x-auto space-y-1">
                      {phase.commands.map((cmd, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Terminal className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                          <span>{cmd}</span>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-1">
                      <div>
                        <span className="font-semibold text-slate-700">Arquivos tocados:</span>
                        <p className="font-mono text-slate-600 mt-0.5 break-all">
                          {phase.filesTouched.join(', ')}
                        </p>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Critério de saída:</span>
                        <p className="text-slate-600 mt-0.5">{phase.exitCriteria}</p>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Bloqueador:</span>
                        <p className="text-slate-600 mt-0.5">{phase.blocker}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: ARTEFATO 2 — PROMPT DE RECONSTRUÇÃO (MÓDULO G) */}
          {activeTab === 'prompt' && mode !== 'cirurgico' && (
            <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Artefato 2 — Prompt de Reconstrução (Módulo G)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ordem de serviço ancorada exclusivamente nos arquivos existentes do ZIP + Contrato de Reconstrução.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('artifact-2', report.markdownArtifact2)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedId === 'artifact-2' ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Prompt copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Copiar Artefato 2
                    </>
                  )}
                </button>
              </div>

              <pre className="p-4 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed overflow-x-auto">
                {report.reconstructionPrompt}
              </pre>
            </div>
          )}

          {/* TAB 4: INVENTÁRIO BRUTO & AUDITORIA H */}
          {activeTab === 'audit' && mode !== 'salvage' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3">
                  Auditoria Módulo H (Hard Gates)
                </h2>
                <ul className="divide-y divide-slate-100 text-xs">
                  {report.hardGates.map((gate) => (
                    <li key={gate.id} className="py-2.5 flex items-start justify-between gap-4">
                      <div>
                        <span className="font-mono font-semibold text-slate-900 mr-2">{gate.id}</span>
                        <span className="text-slate-800">{gate.label}</span>
                        <p className="text-slate-500 mt-0.5">{gate.detail}</p>
                      </div>
                      <span
                        className={`font-mono font-semibold shrink-0 ${
                          gate.passed ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {gate.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-6">
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3">
                    Ocorrências de Grep (Módulo A)
                  </h2>
                  {report.inventory.grepCounts.length > 0 ? (
                    <div className="divide-y divide-slate-100 text-xs">
                      {report.inventory.grepCounts.map((g) => (
                        <div key={g.term} className="py-2 flex items-baseline justify-between gap-3">
                          <div>
                            <span className="font-mono font-semibold text-slate-900">{g.term}</span>
                            {g.samples[0] && (
                              <span className="ml-2 font-mono text-slate-500">
                                ex: {g.samples[0].file}:{g.samples[0].line}
                              </span>
                            )}
                          </div>
                          <span className="font-mono tabular-nums text-slate-800 font-semibold">
                            {g.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Nenhum termo suspeito encontrado.</p>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3">
                    Auditoria de Dependências
                  </h2>
                  {report.inventory.dependencies.length > 0 ? (
                    <div className="divide-y divide-slate-100 text-xs">
                      {report.inventory.dependencies.map((d) => (
                        <div key={`${d.kind}-${d.name}`} className="py-2 flex items-center justify-between gap-3">
                          <div>
                            <span className="font-mono font-medium text-slate-900">{d.name}</span>
                            <span className="ml-2 font-mono text-slate-500">{d.version}</span>
                          </div>
                          <div className="font-mono tabular-nums flex items-center gap-3">
                            <span className="text-slate-500">{d.importCount} imports</span>
                            <span
                              className={
                                d.status === 'used'
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-red-700 font-semibold'
                              }
                            >
                              {d.status.toUpperCase()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Sem package.json identificado.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
