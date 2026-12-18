import { AlertTriangle, ArrowRight, Check, Copy } from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  ARCHETYPE_PRESETS,
  generateForgeSpec,
  HARDEN_CALIBRATION_SPEC,
} from '../engines/forgeEngine';
import { ForgeArchetypeId, ForgeMode, ForgeSpec } from '../engines/types';

interface ForgeWorkspaceProps {
  spec: ForgeSpec | null;
  onSpecGenerated: (spec: ForgeSpec | null) => void;
}

const CALIBRATION_IDEAS = [
  {
    id: 'iac-idea',
    label: 'Kube RBAC Diff',
    text: 'analisador kube-rbac-diff para manifestos RBAC Kubernetes com ClusterRole aggregationRule e verificação SubjectAccessReview',
  },
  {
    id: 'recon-idea',
    label: 'Recon Superfície',
    text: 'quero um troço robusto e rápido que veja o que os sites de um cliente expõem, tipo subdomínio e painel esquecido, mas que não me bloqueie',
  },
  {
    id: 'sast-idea',
    label: 'SAST + Patch Go',
    text: 'um negócio inteligente que acha bug em código Go e já me dá o patch simples pra mandar',
  },
];

type WorkflowKind = 'forge' | 'harden';
type ForgeTab = 'spec' | 'rules' | 'engineering' | 'audit';

export function ForgeWorkspace({ spec, onSpecGenerated }: ForgeWorkspaceProps) {
  const [workflow, setWorkflow] = useState<WorkflowKind>('forge');
  const [rawIdea, setRawIdea] = useState(CALIBRATION_IDEAS[0].text);
  const [hardenSource, setHardenSource] = useState(HARDEN_CALIBRATION_SPEC);
  const [mode, setMode] = useState<ForgeMode>('standard');
  const [targetIde, setTargetIde] = useState('Claude Code / CLI');
  const [forcedArchetype, setForcedArchetype] = useState<'auto' | ForgeArchetypeId>('auto');
  const [activeTab, setActiveTab] = useState<ForgeTab>('spec');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function handleGenerate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const ideaInput =
        workflow === 'harden'
          ? hardenSource.split('\n').slice(0, 6).join(' ')
          : rawIdea;
      const next = generateForgeSpec({
        rawIdea: ideaInput,
        mode,
        targetIde,
        forcedArchetype:
          workflow === 'harden' && forcedArchetype === 'auto'
            ? 'iac'
            : forcedArchetype === 'auto'
            ? undefined
            : forcedArchetype,
        hardenSource: workflow === 'harden' ? hardenSource : undefined,
      });
      onSpecGenerated(next);
      setActiveTab(workflow === 'harden' ? 'audit' : 'spec');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao compilar especificação.');
    }
  }

  async function handleCopyMarkdown() {
    if (!spec) return;
    try {
      await navigator.clipboard.writeText(spec.markdown);
    } catch {
      // Clipboard fallback ignored cleanly
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section className="space-y-5">
      {/* Compact Header */}
      <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            FORGE · Spec 10/10
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Especificação sem premissas inventadas, catálogo CVSS 3.1, contrato único e auditoria HARDEN.
          </p>
        </div>

        <div
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start sm:self-auto shrink-0"
          role="group"
          aria-label="Fluxo FORGE"
        >
          <button
            type="button"
            onClick={() => setWorkflow('forge')}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
              workflow === 'forge' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Nova Spec
          </button>
          <button
            type="button"
            onClick={() => setWorkflow('harden')}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
              workflow === 'harden' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Harden 6,5 → 10
          </button>
        </div>
      </div>

      {/* Form */}
      <form
        onSubmit={handleGenerate}
        className="bg-white border border-slate-200 rounded-md p-5 space-y-4"
      >
        {workflow === 'forge' ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label htmlFor="forge-raw-idea" className="text-xs font-semibold text-slate-900">
                Ideia da ferramenta
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {CALIBRATION_IDEAS.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setRawIdea(ex.text)}
                    className="px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded hover:bg-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="forge-raw-idea"
              rows={3}
              value={rawIdea}
              onChange={(e) => setRawIdea(e.target.value)}
              placeholder="Descreva entrada, processamento e saída esperada..."
              className="w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-blue-700"
            />
          </>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label htmlFor="harden-source" className="text-xs font-semibold text-slate-900">
                Spec parcial a endurecer (HARDEN)
              </label>
              <button
                type="button"
                onClick={() => setHardenSource(HARDEN_CALIBRATION_SPEC)}
                className="px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded hover:bg-slate-200 whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                Carregar kube-rbac-diff (6,5/10)
              </button>
            </div>

            <textarea
              id="harden-source"
              rows={5}
              value={hardenSource}
              onChange={(e) => setHardenSource(e.target.value)}
              placeholder="Cole a spec parcial existente..."
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-blue-700"
            />
          </>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <span className="block text-xs font-medium text-slate-600 mb-1">Modo</span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(['quick', 'standard', 'deep'] as ForgeMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`flex-1 py-1.5 text-xs font-mono font-medium rounded cursor-pointer ${
                    mode === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="forge-archetype" className="block text-xs font-medium text-slate-600 mb-1">
              Arquétipo
            </label>
            <select
              id="forge-archetype"
              value={forcedArchetype}
              onChange={(e) => setForcedArchetype(e.target.value as 'auto' | ForgeArchetypeId)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-700"
            >
              <option value="auto">Auto-rotear pela ideia</option>
              {Object.values(ARCHETYPE_PRESETS).map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="forge-target-ide" className="block text-xs font-medium text-slate-600 mb-1">
              Alvo
            </label>
            <input
              id="forge-target-ide"
              type="text"
              value={targetIde}
              onChange={(e) => setTargetIde(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-700"
            />
          </div>

          <div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap cursor-pointer"
            >
              <span>{workflow === 'harden' ? 'Elevar para 10/10' : 'Gerar spec'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-md p-4 flex items-center gap-3 text-xs text-red-800">
          <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {spec && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                <span className="font-semibold text-slate-900">{spec.toolName}</span>
                <span aria-hidden="true">·</span>
                <span>{spec.archetypeLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{spec.ruleCatalog.length} regras CVSS</span>
              </div>
              <p className="text-sm font-medium text-slate-800">{spec.mission}</p>
            </div>

            <div className="flex items-center gap-5 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Nota</div>
                <div className="text-lg font-mono font-bold text-emerald-700 tabular-nums">
                  {spec.scoreEstimate}/10
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Gates</div>
                <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                  {spec.hardGates.filter((g) => g.passed).length}/{spec.hardGates.length}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copiar .md
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Sub-tabs */}
          <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
            {[
              { id: 'spec', label: 'Spec 10/10' },
              { id: 'rules', label: 'Catálogo de Regras' },
              { id: 'engineering', label: 'Engenharia & Flags' },
              { id: 'audit', label: 'Auditoria 10/10' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as ForgeTab)}
                className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'border-blue-700 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: SPEC 10/10 */}
          {activeTab === 'spec' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                    5. Stack Pinada (Versão &amp; Licença)
                  </h2>
                  <div className="divide-y divide-slate-100 text-xs">
                    {spec.stack.map((s) => (
                      <div key={s.spec} className="py-2 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-900">{s.spec}</span>
                          <span className="font-mono text-slate-600">
                            {s.version} · {s.license}
                          </span>
                        </div>
                        <p className="text-slate-500">{s.rationale}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                    7. Motor &amp; Complexidade
                  </h2>
                  <pre className="p-3 bg-slate-50 border border-slate-200 rounded text-xs font-mono text-slate-800 overflow-x-auto">
                    {spec.motorSpec.intermediateStruct}
                  </pre>
                  <p className="text-xs text-slate-700">{spec.motorSpec.complexity}</p>
                  <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded p-2.5">
                    {spec.motorSpec.cycleHandling}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                    15 &amp; 16. Árvore e Comando
                  </h2>
                  <pre className="p-3 bg-slate-50 border border-slate-200 rounded text-xs font-mono text-slate-800 overflow-x-auto">
                    {spec.fileTree}
                  </pre>
                  <div className="p-3 bg-slate-900 text-slate-100 rounded text-xs font-mono overflow-x-auto">
                    {spec.runCommand}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Documento Completo (18 Seções)
                  </h2>
                  <span className="text-xs font-mono text-slate-500">{spec.contracts.schemaId}</span>
                </div>
                <pre className="p-4 bg-slate-50 border border-slate-200 rounded text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed max-h-[780px] overflow-y-auto">
                  {spec.markdown}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: CATÁLOGO DE REGRAS (MÓDULO D) */}
          {activeTab === 'rules' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Catálogo de Regras ({spec.ruleCatalog.length})
                  </h2>
                  <span className="text-xs font-mono text-slate-500">
                    {spec.testPlan.fpBaseline}
                  </span>
                </div>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-3">ID</th>
                      <th className="py-3 px-3">Detecta</th>
                      <th className="py-3 px-3">CVSS 3.1</th>
                      <th className="py-3 px-3">FP Conhecido</th>
                      <th className="py-3 px-3">Remediação</th>
                      <th className="py-3 px-3">Fixtures (Pos / Neg)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {spec.ruleCatalog.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {r.id}
                        </td>
                        <td className="py-3 px-3 text-slate-800 max-w-[230px]">{r.detects}</td>
                        <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                          <span className="font-semibold tabular-nums">{r.cvssScore}</span>
                          <div className="text-[11px] text-slate-500">{r.cvssVector}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 max-w-[210px]">{r.knownFp}</td>
                        <td className="py-3 px-3 text-slate-700 max-w-[210px]">{r.remediation}</td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          <div>+ {r.positiveFixture}</div>
                          <div>− {r.negativeFixture}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {spec.domainHoles.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                    Cobertura de Domínio (Módulo B)
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {spec.domainHoles.map((h) => (
                      <div key={h.index} className="p-3 bg-slate-50 border border-slate-200 rounded">
                        <div className="font-semibold text-slate-900">
                          {h.index}. {h.title}
                        </div>
                        <p className="text-slate-600 mt-1">{h.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ENGENHARIA, FLAGS, EXIT CODES & ENVELOPE */}
          {activeTab === 'engineering' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                  <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
                    <h2 className="text-sm font-semibold text-slate-900">Flags CLI (§6 Contrato Único)</h2>
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="py-2.5 px-4">Flag</th>
                        <th className="py-2.5 px-4">Default</th>
                        <th className="py-2.5 px-4">Função</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {spec.cliFlags.map((f) => (
                        <tr key={f.flag}>
                          <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {f.flag}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                            {f.defaultVal}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">{f.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-5">
                  <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                    <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
                      <h2 className="text-sm font-semibold text-slate-900">Exit Codes &amp; Erros Tipados</h2>
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2.5 px-4">Código</th>
                          <th className="py-2.5 px-4">Significado</th>
                          <th className="py-2.5 px-4">Condição</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {spec.engineering.exitCodes.map((e) => (
                          <tr key={e.code}>
                            <td className="py-2.5 px-4 font-mono font-bold tabular-nums text-slate-900">{e.code}</td>
                            <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">{e.meaning}</td>
                            <td className="py-2.5 px-4 text-slate-600">{e.condition}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-md p-5 space-y-2 text-xs">
                    <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                      Envelope Legal &amp; Rate Limit (§9)
                    </h2>
                    <p className="text-slate-700"><strong>Taxa:</strong> {spec.legalEnvelope.courtesyLimits}</p>
                    <p className="text-slate-700"><strong>ToS / Robots:</strong> {spec.legalEnvelope.tos}</p>
                    <p className="text-amber-950 bg-amber-50 border border-amber-200 rounded p-2.5">
                      {spec.legalEnvelope.grayZone}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: AUDITORIA 10/10 & HARDEN */}
          {activeTab === 'audit' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-5">
                {spec.hardenInventory && (
                  <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                    <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
                      <h2 className="text-sm font-semibold text-slate-900">
                        1. Inventário HARDEN (Entrada 6,5 → 10)
                      </h2>
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2.5 px-4">Seção</th>
                          <th className="py-2.5 px-4">Estado</th>
                          <th className="py-2.5 px-4">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {spec.hardenInventory.map((row) => (
                          <tr key={row.section}>
                            <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">{row.section}</td>
                            <td className="py-2.5 px-4 font-mono font-semibold">
                              <span
                                className={
                                  row.status === 'sólida'
                                    ? 'text-emerald-700'
                                    : row.status === 'ocas'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                                }
                              >
                                {row.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">{row.note}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                    Linter B.1 &amp; Lacunas Fechadas
                  </h2>
                  <p className="text-xs font-mono bg-slate-50 border border-slate-200 rounded p-2.5 text-slate-800">
                    {spec.rawIdeaWithGaps}
                  </p>
                  {spec.bannedWordFindings.length > 0 && (
                    <div className="divide-y divide-slate-100 text-xs">
                      {spec.bannedWordFindings.map((b) => (
                        <div key={b.banned} className="py-2">
                          <span className="font-mono text-red-700 font-semibold line-through">{b.banned}</span>{' '}
                          <span className="text-emerald-800">→ {b.replacement}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-5">
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                    Gates de Auditoria 10/10 (Módulo G)
                  </h2>
                  <ul className="divide-y divide-slate-100 text-xs">
                    {spec.hardGates.map((gate) => (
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

                {spec.hardenChanges && (
                  <div className="bg-white border border-slate-200 rounded-md p-5 space-y-2 text-xs">
                    <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-2">
                      5. Resumo das Alterações
                    </h2>
                    <ul className="divide-y divide-slate-100">
                      {spec.hardenChanges.map((c) => (
                        <li key={c.section} className="py-2">
                          <span className="font-semibold text-slate-900">{c.section}:</span>{' '}
                          <span className="text-slate-700">{c.action}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
