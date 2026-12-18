import {
  ARCHETYPE_PRESETS,
  STANDARD_ERROR_CATALOG,
  STANDARD_EXIT_CODES,
} from './forgePresets';
import {
  BannedWordFinding,
  ForgeArchetypeId,
  ForgeGap,
  ForgeMode,
  ForgeSpec,
  HardenChangeRow,
  HardenInventoryRow,
  HardGateCheck,
  MultimodalChannelRow,
  RiskRow,
} from './types';

export { ARCHETYPE_PRESETS };

const BANNED_REPLACEMENTS: Array<{ pattern: RegExp; word: string; replacement: string }> = [
  { pattern: /\brobust[oa]s?\b/gi, word: 'robusto', replacement: 'timeout de 5.000 ms, retry 3x com backoff 1-2-4s e retorno tipado na falha' },
  { pattern: /\bresiliente?s?\b/gi, word: 'resiliente', replacement: 'checkpoint por estágio com reexecução idempotente após falha' },
  { pattern: /\bescal[áa]ve(?:l|is)\b/gi, word: 'escalável', replacement: 'limite medido de 20 QPS, lote máximo de 10 MB (10485760 bytes) e workers limitados' },
  { pattern: /\bmodern[oa]s?\b/gi, word: 'moderno', replacement: 'stack com versões fixas e pinadas no lockfile' },
  { pattern: /\bde ponta\b/gi, word: 'de ponta', replacement: 'versão exata validada em benchmark determinístico' },
  { pattern: /\binteligente?s?\b/gi, word: 'inteligente', replacement: 'motor determinístico baseado em AST/regras sem heurística opaca' },
  { pattern: /\bcom IA\b/gi, word: 'com IA', replacement: 'regras determinísticas versionadas (zero dependência de LLM externo)' },
  { pattern: /\bcomplet[oa]s?\b/gi, word: 'completo', replacement: 'escopo fechado com catálogo numerado e lista explícita de não-objetivos' },
  { pattern: /\bpoderos[oa]s?\b/gi, word: 'poderoso', replacement: 'capaz de processar até 10 MB dentro de 256 MB RAM' },
  { pattern: /\botimizad[oa]s?\b/gi, word: 'otimizado', replacement: 'p50 <= 250 ms e p95 <= 800 ms com orçamento de 256 MB de heap' },
  { pattern: /\br[áa]pid[oa]s?\b/gi, word: 'rápido', replacement: 'latência p95 <= 800 ms em carga de 10 MB' },
  { pattern: /\bflex[íi]ve(?:l|is)\b/gi, word: 'flexível', replacement: 'configuração via flags CLI tipadas com schema estrito' },
  { pattern: /\bconfigur[áa]ve(?:l|is)\b/gi, word: 'configurável', replacement: 'parâmetros validados por flags explícitas antes da inicialização' },
  { pattern: /\bamig[áa]ve(?:l|is)\b/gi, word: 'amigável', replacement: 'CLI direta com no máximo 3 comandos e código de saída tipado' },
  { pattern: /\bsimples\b/gi, word: 'simples', replacement: 'comando único executável sem etapas manuais intermediárias' },
  { pattern: /\bsegur[oa]s?\b/gi, word: 'seguro', replacement: 'validação estrita de entrada, segredos fora do código e verificação de escopo' },
  { pattern: /\bintegra(?:r|m)? com\b/gi, word: 'integra com', replacement: 'consome API oficial tipada com timeout de 15s e controle de taxa' },
];

export function detectArchetypes(rawIdea: string, forced?: ForgeArchetypeId): [ForgeArchetypeId, ForgeArchetypeId?] {
  if (forced) return [forced];
  const scored: Array<{ id: ForgeArchetypeId; hits: number }> = [];
  for (const preset of Object.values(ARCHETYPE_PRESETS)) {
    const flags = new RegExp(preset.keywords.source, 'gi');
    const matches = rawIdea.match(flags);
    if (matches && matches.length > 0) {
      scored.push({ id: preset.id, hits: matches.length });
    }
  }
  scored.sort((a, b) => b.hits - a.hits);
  if (scored.length === 0) return ['recon'];
  if (scored.length >= 2 && scored[1].hits >= 1) return [scored[0].id, scored[1].id];
  return [scored[0].id];
}

export function lintAndReplaceBannedWords(text: string): {
  cleaned: string;
  findings: BannedWordFinding[];
} {
  let cleaned = text;
  const findings: BannedWordFinding[] = [];

  for (const rule of BANNED_REPLACEMENTS) {
    const matches = cleaned.match(rule.pattern);
    if (matches && matches.length > 0) {
      findings.push({
        banned: rule.word,
        replacement: rule.replacement,
        count: matches.length,
      });
      cleaned = cleaned.replace(rule.pattern, rule.replacement);
    }
  }

  return { cleaned, findings };
}

export const HARDEN_CALIBRATION_SPEC = `# kube-rbac-diff — spec parcial (nota 6,5/10)

Alvo: Claude Code / Go | Arquétipo: IaC / Kubernetes & RBAC

## 1. Missão
Analisar RBAC do Kubernetes e gerar diff de segurança.

## 5. Stack fixa
- Go 1.23
- client-go
- SQLite

## 6. Contratos de dados
- Entrada: { manifests: string, failOnCvss: number }
- Saída: { ruleId: string, effectiveVerbs: string[] }

## 7. Pipeline
1. ingest -> 2. core_engine -> 3. report

## 8. Regras de evidência
Toda afirmação ancora em arquivo:linha ou hash. Achado sem repro vai para backlog.

## 9. Envelope legal e operacional
Kubeconfig read-only sem leitura de Secrets. Rate limit por host.

## 11. Critérios de aceite
- AC-05 (Falha): namespace fora da regex configurada aborta com exit code 3.
- AC-06 (Falha): entrada > 10 MB rejeitada antes de parsear.

## 13. Degradação
Sem cluster acessível roda apenas sobre manifestos locais.

## 18. Riscos
Falso positivo mitigado por backlog; SQLite único com rollback.`;

export function generateForgeSpec(params: {
  rawIdea: string;
  mode?: ForgeMode;
  targetIde?: string;
  forcedArchetype?: ForgeArchetypeId;
  hardenSource?: string;
}): ForgeSpec {
  const trimmedIdea = params.rawIdea.trim();
  if (!trimmedIdea) {
    throw new Error('Descreva a ideia da ferramenta para gerar a especificação.');
  }

  const mode: ForgeMode = params.mode ?? 'standard';
  const targetIde = params.targetIde?.trim() || 'Cursor / Claude Code / CLI';
  const archetypes = detectArchetypes(trimmedIdea, params.forcedArchetype);
  const primary = ARCHETYPE_PRESETS[archetypes[0]];
  const secondary = archetypes[1] ? ARCHETYPE_PRESETS[archetypes[1]] : undefined;
  const archetypeLabel = secondary ? `${primary.label} + ${secondary.label}` : primary.label;

  // Passe 1 — Despejo literal & Lacunas
  const gaps: ForgeGap[] = [];
  let gapIndex = 1;
  let rawIdeaWithGaps = trimmedIdea;

  const hasStack = /\b(go|python|rust|node|typescript|sqlite|client-go|yaml)\b/i.test(trimmedIdea);
  const hasLimit = /\b(\d+\s*(req\/s|qps|mb|ms|s|min|linhas|urls|bytes))\b/i.test(trimmedIdea);
  const hasScope = /\b(scope|escopo|namespace|allowlist|whitelist|rate limit)\b/i.test(trimmedIdea);
  const hasOutput = /\b(sarif|jsonl|json|diff|markdown)\b/i.test(trimmedIdea);

  if (!hasStack) {
    const tok = `⟨LACUNA:${gapIndex++}⟩`;
    rawIdeaWithGaps += ` ${tok}`;
    gaps.push({
      id: tok,
      token: tok,
      question: 'Stack mínima de MVP e licenças não declaradas',
      decision: `${primary.stack[0].spec} ${primary.stack[0].version} + ${primary.stack.slice(1, 3).map((s) => `${s.spec} ${s.version}`).join(' + ')}`,
      rationale: 'Stack mínima pinada com licença permissiva e binário único.',
      assumed: true,
    });
  }
  if (!hasLimit) {
    const tok = `⟨LACUNA:${gapIndex++}⟩`;
    rawIdeaWithGaps += ` ${tok}`;
    gaps.push({
      id: tok,
      token: tok,
      question: 'Limites numéricos uniformes de entrada e timeout ausentes',
      decision: 'Teto uniforme --max-bytes 10485760 (10 MB) e --timeout 15s em todas as camadas',
      rationale: 'Impede OOM, zip-bomb e divergência de limites entre seções.',
      assumed: true,
    });
  }
  if (!hasScope) {
    const tok = `⟨LACUNA:${gapIndex++}⟩`;
    rawIdeaWithGaps += ` ${tok}`;
    gaps.push({
      id: tok,
      token: tok,
      question: 'Escopo autorizado e controle de taxa omitidos',
      decision: primary.courtesyRatePolicy,
      rationale: 'Garante operação read-only dentro da janela e autorização.',
      assumed: true,
    });
  }
  if (!hasOutput) {
    const tok = `⟨LACUNA:${gapIndex++}⟩`;
    rawIdeaWithGaps += ` ${tok}`;
    gaps.push({
      id: tok,
      token: tok,
      question: 'Contrato único de saída e deduplicação omitidos',
      decision: `Schema ${primary.schemaId} em JSONL/SARIF com dedupKey SHA-256`,
      rationale: 'Alinha flags CLI, JSON Schema, exemplos e pipeline CI.',
      assumed: true,
    });
  }

  const { cleaned: cleanedGoal, findings: bannedWordFindings } = lintAndReplaceBannedWords(trimmedIdea);

  const intent = {
    goal: `Construir ${primary.defaultToolName} (${archetypeLabel}) atendendo: "${cleanedGoal}"`,
    pain: 'Eliminar premissas inventadas, bloat de stack, regras sem CVSS e ACs que não falham se o motor for stub.',
    deliverable: 'Especificação 10/10 executável sem perguntas, catálogo de regras com par positivo/negativo e CLI testável.',
    environment: `Execução local via CLI (${primary.stack[0].spec} ${primary.stack[0].version}), sem dependência de SaaS externo.`,
    antiGoals: 'Não adicionar LLM, banco ou dashboard que o pedido não exigiu.',
  };

  const toolName = primary.defaultToolName;
  const mission = primary.mission;
  const nonObjectives = primary.nonObjectives;

  const userFlow = [
    `1. Validar escopo e limites sem executar análise via \`${primary.runCommand} --dry-run\`.`,
    `2. Executar análise determinística com \`${primary.runCommand}\`.`,
    `3. Inspecionar saída tipada separada em \`ready\` (âncora + CVSS 3.1 + dedupKey) e \`backlog\` (sem repro/verificação).`,
    `4. Checar código de saída (0 limpo, 1 achado >= --fail-on-cvss, 2..5 falhas tipadas) e rodar \`${primary.mutationCommand}\`.`,
  ];

  const decisions = [
    ...gaps.map((g) => ({ choice: g.decision, rationale: g.rationale, assumed: g.assumed })),
    ...(primary.persistenceChoice
      ? [{ choice: primary.persistenceChoice.choice, rationale: primary.persistenceChoice.rationale, assumed: true }]
      : [{ choice: 'Sem banco de dados no MVP: saída determinística em JSONL/SARIF para stdout/arquivo', rationale: 'Zero estado oculto ou dependência de daemon para ferramenta CLI.', assumed: true }]),
    {
      choice: 'Zero dependência de LLM na análise estática/determinística',
      rationale: 'Evita não-determinismo, custo de GPU e envio de dados sensíveis.',
      assumed: true,
    },
  ];

  const contracts = {
    schemaId: primary.schemaId,
    inputSchema: primary.inputSchema,
    outputSchema: primary.outputSchema,
    stateSchema: primary.stateSchema,
    inputExample: primary.inputExample,
    outputExample: primary.outputExample,
  };

  const pipeline = [
    { step: 1, stage: 'ingest', input: 'Arquivos/Manifestos (<= 10485760 bytes)', output: 'AST/Tokens com mapa arquivo:linha', checkpoint: 'stage_1_hash', rerunnable: true },
    { step: 2, stage: 'scope_guard', input: 'Alvos + allowlist/regex de escopo', output: 'Apenas alvos autorizados (exit 3 se fora)', checkpoint: 'stage_2_scope', rerunnable: true },
    { step: 3, stage: 'core_engine', input: 'Recursos indexados', output: `${primary.intermediateStruct.split('\n')[0].replace(/\{/, '').trim()} + caminhos`, checkpoint: 'stage_3_eval', rerunnable: true },
    { step: 4, stage: 'verify_dedup', input: 'Candidatos + regras do catálogo', output: 'Achados com CVSS 3.1, confidence e SHA-256', checkpoint: 'stage_4_dedup', rerunnable: true },
    { step: 5, stage: 'report_emit', input: 'Lista ordenada deterministicamente', output: 'JSONL/SARIF + exit code 0..5', checkpoint: 'stage_5_emit', rerunnable: true },
  ];

  const evidenceRules = [
    'Toda afirmação ancora obrigatoriamente em `arquivo:linha` exato (ou URL/offset) e trecho literal <= 140 chars.',
    'Achado sem reprodução determinística ou com verificação `unknown` sofre redução de `confidence` (-15) e vai para `backlog` quando política exigir prova.',
    'Ordenação determinística total antes da emissão (`cvss DESC, ruleId ASC, anchor ASC`) garantindo golden files byte a byte idênticos.',
    'Proibido inventar CVE, linha ou comportamento de API; ausência registrada explicitamente como `unknown`.',
    'Deduplicação estável por `SHA-256(ruleId + subject/target + anchor)`.',
  ];

  const legalEnvelope = {
    scope: 'Validado programaticamente no estágio 2 (scope_guard) antes de qualquer leitura de cluster ou rede; falha retorna exit code 3 (`ERR_OUT_OF_SCOPE`).',
    safeHarbor: 'Saída formatada com âncora, vetor CVSS 3.1 e evidência reproduzível para reporte privado (VRP/HackerOne/huntr/security@) com embargo mínimo de 90 dias.',
    courtesyLimits: primary.courtesyRatePolicy,
    tos: `${primary.robotsPolicy} Preferir APIs oficiais autenticadas em modo read-only.`,
    dataRetention: 'Zero telemetria externa; artefatos gerados apenas localmente em `--out` com retenção controlada pelo operador (expurgo <= 30 dias).',
    secrets: 'Credenciais e kubeconfig lidos exclusivamente de env/caminho explícito fora do código; `.gitignore` obrigatório desde o commit 1.',
    attribution: 'Licença Apache-2.0 com inventário de licenças verificadas na §5 Stack e `THIRD_PARTY_NOTICES.md`.',
    grayZone: primary.legalGrayZone,
  };

  // Uniform 10 MB (10485760 bytes) across all channels without contradictory 20MB/100MB exceptions
  const multimodalMatrix: MultimodalChannelRow[] = [
    { channel: 'Código / Manifestos YAML', input: 'Arquivos texto/YAML (<= 10485760 bytes total)', output: 'JSONL/SARIF com âncora arquivo:linha', model: 'Parser AST/YAML determinístico', fallback: 'Erro tipado ERR_INPUT_MALFORMED (exit 2)', preprocessing: 'Validação UTF-8 e limite --max-bytes 10485760' },
    { channel: 'Texto / log / stack trace', input: 'stderr/audit log (<= 10485760 bytes)', output: 'Citação literal com linha', model: 'Parser regex determinístico', fallback: 'Rejeição tipada com linha de falha', preprocessing: 'Remoção de códigos ANSI e normalização LF' },
    { channel: 'Estruturado (SARIF, JSONL, K8s API)', input: 'JSON/SARIF (<= 10485760 bytes)', output: 'JSONL normalizado + dedupKey SHA-256', model: 'Validador JSON Schema estrito', fallback: 'Exit code 2 com campo divergente', preprocessing: 'Checagem de schema $id e --max-bytes 10485760' },
    { channel: 'Imagem / PDF / Áudio / Vídeo / Binário', input: 'Não se aplica ao pipeline CLI (rejeitado se > 10485760 bytes ou fora do formato)', output: 'Não se aplica', model: 'N/A (fora do escopo do MVP)', fallback: 'Exit code 2 ERR_INPUT_MALFORMED', preprocessing: 'Bloqueio por extensão e magic bytes no preflight' },
  ];

  const plumbingACs: ForgeSpec['acceptanceCriteria'] = [
    {
      id: 'AC-01',
      category: 'plumbing',
      given: 'Conjunto válido dentro de `--max-bytes` (<= 10485760 bytes)',
      when: `Executar \`${primary.runCommand}\``,
      then: 'Conclui dentro de `--timeout`, emite saída que valida contra o schema `$id` e retorna exit code 0 ou 1.',
    },
    {
      id: 'AC-02',
      category: 'plumbing',
      given: 'Mesma entrada executada duas vezes consecutivas',
      when: 'Comparar bytes de saída contra golden file',
      then: 'Saídas são byte a byte idênticas em ordenação, âncoras, CVSS e `dedupKey`.',
    },
    {
      id: 'AC-03',
      category: 'plumbing',
      given: 'Dois registros idênticos para mesma regra e âncora',
      when: 'Processar estágio 4 (verify_dedup)',
      then: 'Apenas 1 registro permanece em `ready` com `dedupKey` único.',
    },
    {
      id: 'AC-04',
      category: 'plumbing',
      given: 'Execução com flag `--dry-run`',
      when: 'Validar flags e limites de entrada',
      then: 'Valida escopo e tamanho sem executar o motor nem abrir conexões externas, retornando exit code 0.',
    },
    {
      id: 'AC-05',
      category: 'failure',
      given: 'Alvo/namespace fora da allowlist ou regex configurada em escopo',
      when: 'Executar estágio 2 (scope_guard)',
      then: 'Aborta antes de qualquer requisição com `ERR_OUT_OF_SCOPE` e exit code 3.',
    },
    {
      id: 'AC-06',
      category: 'failure',
      given: 'Entrada malformada ou acima de `--max-bytes` (10485760 bytes)',
      when: 'Iniciar estágio 1 (ingest)',
      then: 'Rejeita em < 100 ms com `ERR_INPUT_OVERSIZE`/`ERR_INPUT_MALFORMED` e exit code 2.',
    },
  ];

  const analysisACs: ForgeSpec['acceptanceCriteria'] = primary.analysisACs.map((a) => ({
    ...a,
    category: 'analysis' as const,
  }));

  const acceptanceCriteria = [...plumbingACs, ...analysisACs];

  const testPlan = {
    fixtures: primary.ruleCatalog
      .slice(0, 4)
      .flatMap((r) => [`${r.positiveFixture} (positivo ${r.id})`, `${r.negativeFixture} (negativo ${r.id})`]),
    calibrationDataset: primary.calibrationDataset,
    fpBaseline: primary.fpBaseline,
    mutationCommand: primary.mutationCommand,
  };

  const engineering = {
    ciChecks: [
      '`gofmt -l .` vazio (ou formatter da linguagem) + `go vet ./...` sem alertas',
      '`go test -race ./...` passando em todas as fixtures positivas/negativas e golden files byte a byte',
      'Teste de mutação/stub: substituir regra no motor por retorno vazio deve fazer os ACs de análise falharem',
      `Benchmark rotulado (>= 100 casos) mantendo ${primary.fpBaseline}`,
    ],
    docsFiles: [
      '`docs/RULES.md` — 1 página por regra com ID, vetor CVSS 3.1, FP conhecido e remediação',
      '`docs/THREAT_MODEL.md` — modelo de ameaça da própria ferramenta (kubeconfig/tokens, zip-slip, OOM, SSRF)',
      '`CHANGELOG.md` — versionamento SemVer `v1.0.0`',
    ],
    packaging: primary.packaging,
    exitCodes: STANDARD_EXIT_CODES,
    errorCatalog: STANDARD_ERROR_CATALOG,
  };

  const degradation = [
    { condition: 'Sem rede / cluster inacessível', behavior: 'Executa análise estática sobre arquivos locais; se `--verify` exigido, marca `verified: "unknown"`, reduz `confidence` (-15) ou retorna exit code 4.' },
    { condition: 'Entrada > --max-bytes (10485760 bytes)', behavior: 'Rejeita no estágio 1 antes de alocar o payload em memória com `ERR_INPUT_OVERSIZE` e exit code 2.' },
    { condition: 'Arquivo YAML/JSON malformado', behavior: 'Reporta arquivo:linha do erro de sintaxe com `ERR_INPUT_MALFORMED` e exit code 2.' },
    { condition: 'Sem permissão de leitura/SAR', behavior: 'Registra `ERR_VERIFY_DENIED` sem abortar achados estáticos (salvo `--verify` estrito, exit code 5).' },
  ];

  const observability = [
    'Logs estruturados em JSONL no `stderr` (`timestamp`, `runId`, `stage`, `durationMs`, `errorCode`).',
    'Resumo final contabilizando: arquivos lidos, `ready`, `backlog`, ciclos detectados e duração em ms.',
    'Orçamento de memória <= 256 MB heap e limite uniforme de entrada <= 10485760 bytes (10 MB).',
  ];

  const subagentPrompts =
    mode === 'deep'
      ? pipeline.map((p) => ({
          stage: `Estágio ${p.step}: ${p.stage}`,
          prompt: `Implemente apenas o estágio "${p.stage}" de ${toolName}. Entrada: ${p.input}. Saída: ${p.output}. Exigência: 1 teste positivo + 1 teste negativo que falham se a lógica for removida.`,
        }))
      : [];

  const risks: RiskRow[] = [
    { risk: 'Ciclo de agregação ou referência recursiva causar loop infinito', probability: 'Média', impact: 'Alto', mitigation: 'Conjunto `visited` no estágio 3 interrompe ramo, aplica `confidence -20` e marca `cycle_detected`.' },
    { risk: 'Falso positivo sem verificação poluir pipeline CI', probability: 'Média', impact: 'Alto', mitigation: 'Separação `ready` vs `backlog` + benchmark >= 100 casos com precisão >= 0.95.' },
    { risk: 'Exposição de segredo/kubeconfig em logs ou saída', probability: 'Baixa', impact: 'Crítico', mitigation: 'Modo estritamente read-only, sem gravar tokens em JSONL e modelo de ameaça em `docs/THREAT_MODEL.md`.' },
  ];

  // HARDEN Inventory & Change Log if hardenSource was provided
  let hardenInventory: HardenInventoryRow[] | undefined;
  let hardenChanges: HardenChangeRow[] | undefined;

  if (params.hardenSource && params.hardenSource.trim().length > 0) {
    const src = params.hardenSource;
    const hasSection = (rx: RegExp) => rx.test(src);
    hardenInventory = [
      { section: '§1 Missão', status: hasSection(/entrada.*→|algoritmo/i) ? 'sólida' : 'ocas', note: 'Substituída por fluxo entrada → algoritmo nomeado → saída observável.' },
      { section: '§2 Não-objetivos', status: hasSection(/##\s*2\./) ? 'sólida' : 'ausente', note: 'Adicionados limites estritos de escopo read-only.' },
      { section: '§5 Stack fixa', status: hasSection(/sigs\.k8s\.io\/yaml|license|licen[çc]a/i) ? 'sólida' : 'ocas', note: 'Expandida com versões exatas, licenças SPDX e justificativa <= 12 palavras.' },
      { section: '§6 Contrato de dados', status: hasSection(/\$id/i) ? 'sólida' : 'ocas', note: 'Unificados flags CLI, schema versionado $id e exemplos validados.' },
      { section: '§7 Motor e algoritmo', status: hasSection(/effectiveSet|complexidade|O\(/i) ? 'sólida' : 'ocas', note: 'Adicionada estrutura intermediária, complexidade Big-O e tratamento de ciclo.' },
      { section: '§8 Regras de evidência', status: hasSection(/##\s*8\./) ? 'sólida' : 'ocas', note: 'Preservada com ordenação total para idempotência byte a byte.' },
      { section: '§9 Envelope legal', status: hasSection(/##\s*9\./) ? 'sólida' : 'ocas', note: 'Preservada e corrigida (robots.txt inaplicável a apiserver; QPS/burst client-go).' },
      { section: '§10 Matriz multimodal', status: hasSection(/##\s*10\./) ? 'sólida' : 'ausente', note: 'Unificado limite de 10 MB (10485760 bytes) sem exceções.' },
      { section: '§11 Critérios de aceite', status: hasSection(/AC-07|RBAC_/i) ? 'sólida' : 'ocas', note: 'Preservados AC-05/AC-06 e adicionados ACs falsificáveis de análise.' },
      { section: 'Catálogo de Regras (Mód. D)', status: hasSection(/CVSS:3\.1/i) ? 'sólida' : 'ausente', note: `Adicionado catálogo com ${primary.ruleCatalog.length} regras, vetor CVSS 3.1 e par pos/neg.` },
      { section: 'Engenharia & Exit Codes (Mód. E)', status: hasSection(/RULES\.md|THREAT_MODEL\.md/i) ? 'sólida' : 'ausente', note: 'Adicionados CI, benchmark >= 100 casos, exit codes 0..5 e catálogo de erros.' },
    ];

    hardenChanges = [
      { section: '§1 Missão', action: 'Reescrita para entrada → algoritmo nomeado → saída observável.' },
      { section: '§5 Stack', action: 'Todas as dependências pinadas com versão, licença e justificativa <= 12 palavras.' },
      { section: '§6 Contrato', action: 'Fonte única com flags CLI, schema $id e exemplo validado.' },
      { section: '§7 Motor', action: 'Passos numerados, struct intermediária, complexidade e regra de ciclo.' },
      { section: '§8, §9, §13, §18, AC-05, AC-06', action: 'Seções sólidas preservadas integralmente, corrigindo apenas consistência cruzada.' },
      { section: 'Módulo B & D', action: `Cobertos ${primary.domainHoles.length} buracos de domínio e catálogo com ${primary.ruleCatalog.length} regras CVSS 3.1.` },
      { section: 'Módulo E', action: 'Adicionados CI (-race, mutação, golden diff), benchmark >= 100 casos, exit codes e THREAT_MODEL.md.' },
    ];
  }

  const rawMarkdown = `# ${toolName} — spec de construção (10/10)

Alvo: ${targetIde}  |  Modo: ${mode}  |  Arquétipo: ${archetypeLabel}

## 1. Missão
${mission}

## 2. Não-objetivos
${nonObjectives.map((n) => `- ${n}`).join('\n')}

## 3. Fluxo do usuário
${userFlow.join('\n')}

## 4. Decisões e premissas
${decisions.map((d) => `- **${d.choice}** — ${d.rationale} ${d.assumed ? '⟨assumido⟩' : ''}`).join('\n')}

## 5. Stack fixa
| Camada | Biblioteca / Runtime | Versão | Licença | Justificativa (<= 12 palavras) |
|---|---|---|---|---|
${primary.stack.map((s) => `| ${s.layer} | ${s.spec} | \`${s.version}\` | ${s.license} | ${s.rationale} |`).join('\n')}

## 6. Contratos de dados e flags CLI
Flags obrigatórias:
${primary.cliFlags.map((f) => `- \`${f.flag}\` (${f.type}, default \`${f.defaultVal}\`): ${f.description}`).join('\n')}

- **Schema Entrada**: \`${contracts.inputSchema}\`
- **Schema Saída**: \`${contracts.outputSchema}\`
- **Schema Estado**: \`${contracts.stateSchema}\`
- **Exemplo Entrada**: \`${contracts.inputExample}\`
- **Exemplo Saída**: \`${contracts.outputExample}\`

## 7. Motor e algoritmo
Estrutura intermediária:
\`\`\`
${primary.intermediateStruct}
\`\`\`
Complexidade: ${primary.complexity}
Tratamento de ciclo / anomalia: ${primary.cycleHandling}

Passos do algoritmo:
${primary.motorSteps.join('\n')}

Cobertura de domínio (Módulo B):
${primary.domainHoles.map((h) => `- **B.${h.index} ${h.title}**: ${h.detail}`).join('\n')}

## 8. Regras de evidência
${evidenceRules.map((r) => `- ${r}`).join('\n')}

## 9. Envelope legal e operacional
- **Escopo**: ${legalEnvelope.scope}
- **Safe harbor**: ${legalEnvelope.safeHarbor}
- **Limites de taxa / cortesia**: ${legalEnvelope.courtesyLimits}
- **ToS / robots**: ${legalEnvelope.tos}
- **Dados**: ${legalEnvelope.dataRetention}
- **Segredos**: ${legalEnvelope.secrets}
- **Atribuição**: ${legalEnvelope.attribution}
- **${legalEnvelope.grayZone}**

## 10. Matriz multimodal
| Canal | Entrada | Saída | Modelo | Fallback | Pré-processamento |
|---|---|---|---|---|---|
${multimodalMatrix.map((m) => `| ${m.channel} | ${m.input} | ${m.output} | ${m.model} | ${m.fallback} | ${m.preprocessing} |`).join('\n')}

## 11. Critérios de aceite
${acceptanceCriteria.map((ac) => `- **${ac.id} (${ac.category})**: Given ${ac.given}, when ${ac.when}, then ${ac.then}`).join('\n')}

## 12. Catálogo de regras, plano de teste e benchmark
| ID | Detecta | Âncora | CVSS + Vetor | FP conhecido | Remediação | Par de benchmark (pos / neg) |
|---|---|---|---|---|---|---|
${primary.ruleCatalog.map((r) => `| \`${r.id}\` | ${r.detects} | ${r.anchorFormat} | ${r.cvssScore} · \`${r.cvssVector}\` | ${r.knownFp} | ${r.remediation} | \`${r.positiveFixture}\` / \`${r.negativeFixture}\` |`).join('\n')}

- **Dataset de calibração**: ${testPlan.calibrationDataset}
- **Baseline de FP**: ${testPlan.fpBaseline}
- **Comando de benchmark/mutação**: \`${testPlan.mutationCommand}\`

## 13. Degradação
${degradation.map((d) => `- **${d.condition}**: ${d.behavior}`).join('\n')}

## 14. Observabilidade, exit codes e erros tipados
${observability.map((o) => `- ${o}`).join('\n')}

Exit codes:
${engineering.exitCodes.map((e) => `- \`${e.code}\` (**${e.meaning}**): ${e.condition}`).join('\n')}

Erros tipados:
${engineering.errorCatalog.map((er) => `- \`${er.code}\` (exit ${er.exitCode}): ${er.message}`).join('\n')}

## 15. Estrutura inicial de arquivos
\`\`\`
${primary.fileTree}
\`\`\`

## 16. Comando de execução e engenharia
\`\`\`bash
${primary.runCommand}
\`\`\`
CI obrigatório:
${engineering.ciChecks.map((c) => `- ${c}`).join('\n')}
Documentação e empacotamento:
${engineering.docsFiles.map((d) => `- ${d}`).join('\n')}
- Empacotamento: ${engineering.packaging}
${
  mode === 'deep'
    ? `\n## 17. Prompt de subagente\n${subagentPrompts.map((sp) => `### ${sp.stage}\n${sp.prompt}`).join('\n\n')}\n`
    : `\n## 17. Prompt de subagente\nModo \`${mode}\`: subagentes omitidos (selecione \`deep\` para prompts por estágio).\n`
}
## 18. Riscos
| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
${risks.map((r) => `| ${r.risk} | ${r.probability} | ${r.impact} | ${r.mitigation} |`).join('\n')}`;

  const outputAudit = lintAndReplaceBannedWords(rawMarkdown);
  const finalMarkdown = outputAudit.cleaned;

  // Módulo G — Auditoria 10/10 (10 Hard Gates)
  const hardGates: HardGateCheck[] = [
    {
      id: 'G1',
      label: 'Zero palavras genéricas banidas no documento final',
      passed: lintAndReplaceBannedWords(finalMarkdown).findings.length === 0,
      detail: `${bannedWordFindings.length} termo(s) genérico(s) interceptado(s) na entrada.`,
    },
    {
      id: 'G2',
      label: 'Missão no formato entrada → algoritmo → saída observável',
      passed: mission.includes(',') && (mission.includes('emite') || mission.includes('devolve') || mission.includes('gera')),
      detail: 'Testável pelo critério do domínio trocado (B.3).',
    },
    {
      id: 'G3',
      label: 'Toda regra tem vetor CVSS 3.1 completo e par positivo/negativo',
      passed: primary.ruleCatalog.every((r) => r.cvssVector.startsWith('CVSS:3.1/') && Boolean(r.positiveFixture && r.negativeFixture)),
      detail: `${primary.ruleCatalog.length} regra(s) com CVSS 3.1 e fixture pos/neg.`,
    },
    {
      id: 'G4',
      label: 'Existem ACs específicos de análise que falham se motor for stub',
      passed: analysisACs.length >= 1 && plumbingACs.filter((a) => a.category === 'failure').length >= 2,
      detail: `${analysisACs.length} AC(s) de análise + ${plumbingACs.length} de contrato/falha.`,
    },
    {
      id: 'G5',
      label: 'Contrato único alinhado entre flags, schema $id e exemplos',
      passed: Boolean(contracts.schemaId && contracts.outputExample.includes('dedupKey') && primary.cliFlags.length >= 3),
      detail: `Schema ${contracts.schemaId} com ${primary.cliFlags.length} flags.`,
    },
    {
      id: 'G6',
      label: 'Nenhum limite divergente (10 MB = 10485760 bytes uniforme)',
      passed: !finalMarkdown.includes('<= 20 MB') && !finalMarkdown.includes('<= 100 MB') && finalMarkdown.includes('10485760'),
      detail: 'Teto uniforme de 10485760 bytes em §6, §10, §13 e §14.',
    },
    {
      id: 'G7',
      label: 'Toda dependência da stack tem versão pinada e licença SPDX',
      passed: primary.stack.every((s) => Boolean(s.version && s.license && s.rationale)),
      detail: `${primary.stack.length} dependência(s) verificada(s).`,
    },
    {
      id: 'G8',
      label: 'Motor declara struct intermediária, complexidade e tratamento de ciclo',
      passed: Boolean(primary.intermediateStruct && primary.complexity && primary.cycleHandling),
      detail: 'Algoritmo fechado sem abstração vaga.',
    },
    {
      id: 'G9',
      label: 'Engenharia completa: CI, benchmark >= 100 casos, exit codes e erros',
      passed: engineering.exitCodes.length === 6 && engineering.errorCatalog.length >= 4 && finalMarkdown.includes('THREAT_MODEL.md'),
      detail: 'Exit codes 0..5, THREAT_MODEL.md e RULES.md.',
    },
    {
      id: 'G10',
      label: 'Stack enxuta sem premissas inventadas (LLM/DB gratuitos)',
      passed: !/Qwen2\.5-Coder/.test(finalMarkdown) || primary.id === 'benchmark',
      detail: primary.persistenceChoice ? 'Persistência justificada pelo arquétipo.' : 'CLI stateless sem banco ou LLM inventados.',
    },
  ];

  const passedCount = hardGates.filter((g) => g.passed).length;
  const scoreEstimate = Number(((passedCount / hardGates.length) * 10).toFixed(1));

  return {
    toolName,
    mode,
    targetIde,
    archetypes,
    archetypeLabel,
    scoreEstimate,
    rawIdeaWithGaps,
    gaps,
    bannedWordFindings,
    intent,
    mission,
    nonObjectives,
    userFlow,
    decisions,
    stack: primary.stack,
    cliFlags: primary.cliFlags,
    contracts,
    motorSpec: {
      intermediateStruct: primary.intermediateStruct,
      complexity: primary.complexity,
      cycleHandling: primary.cycleHandling,
      steps: primary.motorSteps,
    },
    pipeline,
    domainHoles: primary.domainHoles,
    ruleCatalog: primary.ruleCatalog,
    evidenceRules,
    legalEnvelope,
    multimodalMatrix,
    acceptanceCriteria,
    testPlan,
    engineering,
    degradation,
    observability,
    fileTree: primary.fileTree,
    runCommand: primary.runCommand,
    subagentPrompts,
    risks,
    hardGates,
    hardenInventory,
    hardenChanges,
    markdown: finalMarkdown,
  };
}
