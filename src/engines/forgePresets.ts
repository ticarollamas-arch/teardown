import {
  DomainHoleSection,
  ErrorCatalogEntry,
  ExitCodeEntry,
  ForgeArchetypeId,
  RuleCatalogEntry,
  StackEntry,
} from './types';

export interface ArchetypePreset {
  id: ForgeArchetypeId;
  label: string;
  keywords: RegExp;
  defaultToolName: string;
  mission: string;
  nonObjectives: string[];
  stack: StackEntry[];
  cliFlags: Array<{ flag: string; type: string; defaultVal: string; description: string }>;
  schemaId: string;
  inputSchema: string;
  outputSchema: string;
  stateSchema: string;
  inputExample: string;
  outputExample: string;
  intermediateStruct: string;
  complexity: string;
  cycleHandling: string;
  motorSteps: string[];
  domainHoles: DomainHoleSection[];
  ruleCatalog: RuleCatalogEntry[];
  analysisACs: Array<{ id: string; given: string; when: string; then: string }>;
  courtesyRatePolicy: string;
  robotsPolicy: string;
  legalGrayZone: string;
  calibrationDataset: string;
  fpBaseline: string;
  mutationCommand: string;
  packaging: string;
  runCommand: string;
  fileTree: string;
  persistenceChoice: { choice: string; rationale: string } | null;
}

export const STANDARD_EXIT_CODES: ExitCodeEntry[] = [
  { code: 0, meaning: 'Limpo', condition: 'Execução concluída sem achados acima de --fail-on-cvss' },
  { code: 1, meaning: 'Achado crítico/alto', condition: 'Pelo menos 1 achado ready com cvss >= --fail-on-cvss' },
  { code: 2, meaning: 'Erro de entrada', condition: 'Flag inválida, YAML/JSON malformado ou payload > --max-bytes' },
  { code: 3, meaning: 'Fora de escopo', condition: 'Alvo, namespace ou contexto fora da allowlist configurada' },
  { code: 4, meaning: 'Falha de rede/cluster', condition: 'Timeout ou erro de transporte ao consultar API externa/cluster' },
  { code: 5, meaning: 'Falha de verificação', condition: 'Erro de permissão ou falha ao executar prova/SAR/PoC' },
];

export const STANDARD_ERROR_CATALOG: ErrorCatalogEntry[] = [
  { code: 'ERR_INPUT_OVERSIZE', exitCode: 2, message: 'Entrada excede o limite de --max-bytes (10485760 bytes).' },
  { code: 'ERR_INPUT_MALFORMED', exitCode: 2, message: 'Falha ao parsear artefato de entrada: arquivo e linha reportados.' },
  { code: 'ERR_OUT_OF_SCOPE', exitCode: 3, message: 'Alvo bloqueado pela regra de escopo antes de abrir conexão.' },
  { code: 'ERR_NETWORK_TIMEOUT', exitCode: 4, message: 'Requisição excedeu --timeout sem resposta válida.' },
  { code: 'ERR_VERIFY_DENIED', exitCode: 5, message: 'Verificação ativa falhou por falta de permissão; achado marcado unknown.' },
];

function makeGenericRules(prefix: string, items: Array<[string, string, string, number, string, string, string]>): RuleCatalogEntry[] {
  return items.map(([id, detects, anchorFormat, cvssScore, cvssVector, knownFp, remediation]) => ({
    id: `${prefix}_${id}`,
    detects,
    anchorFormat,
    cvssScore,
    cvssVector,
    knownFp,
    remediation,
    positiveFixture: `fixtures/${id.toLowerCase()}_pos`,
    negativeFixture: `fixtures/${id.toLowerCase()}_neg`,
  }));
}

export const ARCHETYPE_PRESETS: Record<ForgeArchetypeId, ArchetypePreset> = {
  iac: {
    id: 'iac',
    label: 'IaC / Kubernetes & RBAC',
    keywords: /\b(k8s|kubernetes|helm|terraform|opa|rego|rbac|manifesto|cluster|iam|container|kube-rbac-diff|clusterrole|rolebinding|serviceaccount)\b/i,
    defaultToolName: 'kube-rbac-diff',
    mission:
      'Carrega manifestos YAML e estado do cluster (quando --cluster-context fornecido), expande ClusterRoles agregados, calcula o conjunto efetivo por ServiceAccount em effectiveSet, compara --base contra --head e emite os caminhos de escalonamento até secrets/escalate/bind/impersonate em JSONL ou SARIF com âncora arquivo:linha, vetor CVSS 3.1 e confidence.',
    nonObjectives: [
      'Não modifica recursos no cluster (operação estritamente read-only; SubjectAccessReview usa apenas Create em Self/LocalSubjectAccessReview se --verify ativo).',
      'Não substitui admission controllers em tempo de execução (OPA Gatekeeper / Kyverno).',
      'Não infere políticas de rede (NetworkPolicy) nem segredos dentro de imagens OCI nesta versão.',
      'Não envia manifestos, kubeconfig ou nomes de namespaces para serviços ou LLMs externos.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Go', version: '1.23.4', license: 'BSD-3-Clause', rationale: 'Binário estático único com suporte nativo ao client-go.' },
      { layer: 'Parser K8s', spec: 'sigs.k8s.io/yaml', version: 'v1.4.0', license: 'MIT', rationale: 'Converte YAML multi-documento para JSON compatível com structs K8s.' },
      { layer: 'Parser AST YAML', spec: 'gopkg.in/yaml.v3', version: 'v3.0.1', license: 'MIT', rationale: 'Preserva número exato de linha e coluna para âncora arquivo:linha.' },
      { layer: 'Cliente K8s', spec: 'k8s.io/client-go', version: 'v0.31.2', license: 'Apache-2.0', rationale: 'Executa leitura RBAC e SubjectAccessReview com QPS/burst controlados.' },
      { layer: 'CLI', spec: 'github.com/spf13/cobra', version: 'v1.8.1', license: 'Apache-2.0', rationale: 'Parsing estrito de flags tipadas, subcomandos e exit codes.' },
      { layer: 'Saída SARIF', spec: 'github.com/owenrumney/go-sarif/v2', version: 'v2.3.3', license: 'MIT', rationale: 'Gera SARIF 2.1.0 validado para pipelines GitHub/GitLab.' },
      { layer: 'Cache / Diff', spec: 'modernc.org/sqlite', version: 'v1.33.1', license: 'BSD-3-Clause', rationale: 'Persistência local sem CGo para snapshots base/head e deduplicação.' },
      { layer: 'Testes', spec: 'sigs.k8s.io/controller-runtime (fake client)', version: 'v0.19.0', license: 'Apache-2.0', rationale: 'Simula SubjectAccessReview determinístico em testes unitários sem cluster.' },
      { layer: 'Asserções', spec: 'github.com/stretchr/testify', version: 'v1.9.0', license: 'MIT', rationale: 'Asserções explícitas em fixtures positivas, negativas e golden files.' },
    ],
    cliFlags: [
      { flag: '--manifests', type: 'string', defaultVal: './k8s', description: 'Diretório ou arquivo YAML de entrada (<= 10485760 bytes total)' },
      { flag: '--cluster-context', type: 'string', defaultVal: '""', description: 'Contexto kubeconfig opcional para leitura read-only do estado vivo' },
      { flag: '--base', type: 'string', defaultVal: '""', description: 'Ref git, diretório ou contexto de baseline para cálculo de diff' },
      { flag: '--head', type: 'string', defaultVal: '""', description: 'Ref git, diretório ou contexto alvo para cálculo de diff' },
      { flag: '--namespace', type: 'string', defaultVal: '"*"', description: 'Regex/nome de namespace em escopo (ex: ^prod-)' },
      { flag: '--verify', type: 'bool', defaultVal: 'false', description: 'Executa SubjectAccessReview por permissão alegada quando cluster acessível' },
      { flag: '--fail-on-cvss', type: 'float64', defaultVal: '7.0', description: 'Retorna exit code 1 se qualquer achado ready tiver cvss >= limiar' },
      { flag: '--out', type: 'string', defaultVal: 'stdout', description: 'Caminho do arquivo de saída JSONL ou SARIF' },
      { flag: '--format', type: 'string', defaultVal: 'jsonl', description: 'Formato de saída: jsonl | sarif' },
      { flag: '--max-bytes', type: 'int64', defaultVal: '10485760', description: 'Limite máximo de bytes ingeridos (teto rígido 10 MB)' },
      { flag: '--timeout', type: 'duration', defaultVal: '15s', description: 'Timeout global da análise e chamadas ao apiserver' },
      { flag: '--dry-run', type: 'bool', defaultVal: 'false', description: 'Valida escopo, flags e limites de entrada sem executar o motor' },
    ],
    schemaId: 'https://kube-rbac-diff.local/schemas/finding.v1.json',
    inputSchema: `{ "$id": "https://kube-rbac-diff.local/schemas/input.v1.json", "manifests": "string", "clusterContext": "string", "base": "string", "head": "string", "namespace": "string", "verify": "boolean", "failOnCvss": "number", "maxBytes": 10485760, "timeout": "15s", "format": "jsonl|sarif" }`,
    outputSchema: `{ "$id": "https://kube-rbac-diff.local/schemas/finding.v1.json", "kind": "Role|ClusterRole|RoleBinding|ClusterRoleBinding|Pod|ServiceAccount", "namespace": "string", "name": "string", "subject": "string", "ruleId": "string", "path": "string[]", "anchor": "file:line", "cvss": "number", "cvssVector": "string", "confidence": "number (0-100)", "verified": "allowed|denied|unknown", "diffState": "added|removed|widened|narrowed|unchanged", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "stage": "1..5", "effectiveSetsCount": "number", "cycleDetected": "boolean", "sarCalls": "number", "checkpointHash": "sha256" }`,
    inputExample: '{"manifests":"./k8s","namespace":"^prod-","verify":false,"failOnCvss":7.0,"maxBytes":10485760,"timeout":"15s","format":"jsonl"}',
    outputExample:
      '{"kind":"ClusterRoleBinding","namespace":"","name":"ci-deploy-admin","subject":"system:serviceaccount:prod-app:deployer","ruleId":"RBAC_AGGREGATED_PRIVILEGED","path":["ClusterRoleBinding/ci-deploy-admin","ClusterRole/ops-aggregate","ClusterRole/cluster-admin"],"anchor":"k8s/crb.yaml:12","cvss":9.8,"cvssVector":"CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H","confidence":96,"verified":"unknown","diffState":"added","dedupKey":"3e7a91c0b2d4","status":"ready"}',
    intermediateStruct: `type effectiveSet struct {
  Subject string            // ex: system:serviceaccount:<ns>:<name>
  Rules   []EffectiveRule   // união normalizada com scope (namespace | *) e resourceNames
  Source  []BindingEdge     // trilha ordenada: Binding -> Role/ClusterRole -> AggregatedChild
}`,
    complexity:
      'Tempo: O(R + B + A*E + S*P) onde R=roles, B=bindings, A=agregações (limitadas sem revisita por DFS), E=arestas de label selector, S=subjects, P=regras avaliadas. Espaço: O(S * R_eff) limitado a 256 MB.',
    cycleHandling:
      'Mantém conjunto visited[roleName] na DFS de aggregationRule; ao detectar aresta de retorno, interrompe a ramificação, subtrai 20 de confidence, anexa flag `cycle_detected` em path[] e registra evento estruturado sem entrar em loop infinito.',
    motorSteps: [
      '1. Parse YAML com yaml.v3 preservando mapa `resourceKey -> arquivo:linha` e validar tamanho total <= --max-bytes (10485760 bytes).',
      '2. Indexar Roles, ClusterRoles, RoleBindings, ClusterRoleBindings, ServiceAccounts e PodSpecs/Deployments por namespace.',
      '3. Expandir `aggregationRule.clusterRoleSelectors` via DFS com detecção de ciclo (`visited`); se ciclo, parar, `confidence -= 20`, marcar `cycle_detected`.',
      '4. Construir `effectiveSet{subject, rules, source}` aplicando união (nunca interseção) de RoleBindings (escopo namespace) e ClusterRoleBindings (escopo `*`).',
      '5. Avaliar catálogo de 13 regras determinísticas + busca BFS do menor caminho `path[]` até `secrets`, `escalate`, `bind`, `impersonate` ou `cluster-admin`.',
      '6. Se `--base` e `--head` informados, normalizar ambos os `effectiveSet` e classificar cada delta como `added`, `removed`, `widened` ou `narrowed`.',
      '7. Se `--verify` ativo, disparar 1 `SubjectAccessReview` por permissão alegada respeitando QPS=20/burst=40; marcar `verified` (`allowed`/`denied`/`unknown`) e reduzir confidence em -15 se `unknown`.',
      '8. Ordenar deterministicamente por `(cvss DESC, ruleId ASC, anchor ASC)` e deduplicar por `SHA-256(ruleId + subject + anchor)`.',
    ],
    domainHoles: [
      { index: 1, title: 'Expansão de aggregationRule e detecção de ciclo', detail: 'Resolver `matchLabels`/`matchExpressions` de ClusterRoles agregados recursivamente em DFS. Ciclo de agregação interrompe o ramo, aplica `confidence -20` e marca `cycle_detected`.' },
      { index: 2, title: 'Cadeia de Binding e fronteira de escopo', detail: 'Distinguir `RoleBinding -> Role` (escopo namespace), `RoleBinding -> ClusterRole` (concede permissões da ClusterRole apenas no namespace do binding) e `ClusterRoleBinding -> ClusterRole` (escopo cluster-wide `*`).' },
      { index: 3, title: 'Conjunto efetivo por ServiceAccount (União)', detail: 'Consolidar todas as regras atribuídas diretamente ao `ServiceAccount`, ao grupo `system:serviceaccounts:<ns>` e a `system:authenticated` por união acumulativa em `effectiveSet`, nunca interseção.' },
      { index: 4, title: 'Caminhos de escalonamento de privilégio', detail: 'Detectar grafos multi-hop via verbos `escalate`, `bind`, `impersonate`, `create` em `rolebindings`/`clusterrolebindings`, `create` em `pods` em namespace com SA privilegiada, e `patch`/`update` em `clusterroles`/`roles`.' },
      { index: 5, title: 'Wildcards, resourceNames bypass e subresources', detail: 'Tratar `*` em `verbs`, `resources` e `apiGroups`. Sinalizar `resourceNames` sem bloqueio de `list`/`watch` (que expõem metadados/conteúdo via watch) e monitorar subresources `pods/exec`, `pods/portforward` e `nodes/proxy`.' },
      { index: 6, title: 'nonResourceURLs e wildcard *', detail: 'Inspecionar `nonResourceURLs` em ClusterRoles para `/metrics`, `/debug/pprof/*`, `/logs/*` e `*`.' },
      { index: 7, title: 'Acesso a Secrets e Tokens de SA', detail: 'Sinalizar leitura (`get`/`list`/`watch`) de `secrets` cluster-wide, `create`/`get` em `serviceaccounts/token` (TokenRequest) e escalonamento sobre SA.' },
      { index: 8, title: 'SA default, automountServiceAccountToken e Pod privilegiado', detail: 'Detectar bindings presos à SA `default`, `automountServiceAccountToken: true` (ou omitido) em SA com permissões elevadas, e Pods com `privileged: true`, `hostPath` ou `hostPID` herdando SA com permissões elevadas.' },
      { index: 9, title: 'Semântica de Diff (--base vs --head)', detail: 'Aceitar ref git, diretório ou contexto de cluster em `--base` e `--head`, normalizar regras expandidas (expandindo verb groups e aliases) e classificar deltas em `added`, `removed`, `widened` e `narrowed`.' },
      { index: 10, title: 'Verificação ativa por SubjectAccessReview (--verify)', detail: 'Quando `--verify` estiver ativo e `--cluster-context` disponível, enviar 1 `SubjectAccessReview` por permissão alegada, marcando `verified: allowed | denied | unknown`. Quando `unknown`, rebaixar confidence em -15 e enviar sem repro para `backlog` se política exigir prova.' },
    ],
    ruleCatalog: [
      {
        id: 'RBAC_WILDCARD_VERB',
        detects: 'Regra concedendo `verbs: ["*"]` sobre recursos sensíveis ou cluster-wide',
        anchorFormat: 'file:line (PolicyRule.verbs)',
        cvssScore: 8.8,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H',
        knownFp: 'Roles de operadores em recursos customizados CRD estritamente isolados',
        remediation: 'Substituir `*` pela lista explícita mínima (`get`, `list`, `watch`)',
        positiveFixture: 'fixtures/wildcard_verb_pos.yaml',
        negativeFixture: 'fixtures/wildcard_verb_neg.yaml',
      },
      {
        id: 'RBAC_WILDCARD_RESOURCE',
        detects: 'Regra concedendo `resources: ["*"]` ou `apiGroups: ["*"]` com verbos de leitura/escrita',
        anchorFormat: 'file:line (PolicyRule.resources)',
        cvssScore: 9.1,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:N',
        knownFp: 'ClusterRole de garbage-collector do próprio control plane em `kube-system`',
        remediation: 'Restringir `apiGroups` e `resources` aos tipos estritamente consumidos pelo workload',
        positiveFixture: 'fixtures/wildcard_resource_pos.yaml',
        negativeFixture: 'fixtures/wildcard_resource_neg.yaml',
      },
      {
        id: 'RBAC_ESCALATE_VERB',
        detects: 'Permissão com verbo `escalate` em `roles` ou `clusterroles`',
        anchorFormat: 'file:line (PolicyRule.verbs)',
        cvssScore: 9.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H',
        knownFp: 'Nenhuma exceção legítima fora do kube-controller-manager',
        remediation: 'Remover verbo `escalate` e aplicar mudanças RBAC apenas via GitOps',
        positiveFixture: 'fixtures/escalate_pos.yaml',
        negativeFixture: 'fixtures/escalate_neg.yaml',
      },
      {
        id: 'RBAC_BIND_VERB',
        detects: 'Permissão com verbo `bind` em `roles`/`clusterroles` ou `create` em `rolebindings`/`clusterrolebindings`',
        anchorFormat: 'file:line (PolicyRule.verbs)',
        cvssScore: 8.8,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:N',
        knownFp: 'Helm/ArgoCD restrito a namespace dedicado sem ClusterRoleBinding',
        remediation: 'Remover `bind` e restringir `roleRef` via policy OPA/Kyverno',
        positiveFixture: 'fixtures/bind_pos.yaml',
        negativeFixture: 'fixtures/bind_neg.yaml',
      },
      {
        id: 'RBAC_IMPERSONATE_SUBJECT',
        detects: 'Permissão `impersonate` em `users`, `groups` ou `serviceaccounts`',
        anchorFormat: 'file:line (PolicyRule.verbs)',
        cvssScore: 9.1,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H',
        knownFp: 'Proxy de autenticação OIDC que restringe `resourceNames` a usuários não-admin',
        remediation: 'Limitar `resourceNames` explícitos e nunca permitir impersonate de `system:masters`',
        positiveFixture: 'fixtures/impersonate_pos.yaml',
        negativeFixture: 'fixtures/impersonate_neg.yaml',
      },
      {
        id: 'RBAC_CLUSTER_ADMIN_BINDING',
        detects: 'ClusterRoleBinding ou RoleBinding apontando para `cluster-admin`',
        anchorFormat: 'file:line (roleRef.name)',
        cvssScore: 9.8,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
        knownFp: 'RoleBinding para `cluster-admin` confinado a namespace de sandbox (severidade rebaixada)',
        remediation: 'Criar ClusterRole granular com verbos mínimos em vez de referenciar `cluster-admin`',
        positiveFixture: 'fixtures/cluster_admin_pos.yaml',
        negativeFixture: 'fixtures/cluster_admin_neg.yaml',
      },
      {
        id: 'RBAC_AGGREGATED_PRIVILEGED',
        detects: 'ClusterRole com `aggregationRule` que herda `cluster-admin` ou verbos `escalate`/`bind`/`secrets`',
        anchorFormat: 'file:line (aggregationRule.clusterRoleSelectors)',
        cvssScore: 9.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H',
        knownFp: 'ClusterRoles agregadas padrão (`admin`, `edit`) quando não ligadas a pods de app',
        remediation: 'Remover label seletora perigosa ou substituir agregação por lista explícita',
        positiveFixture: 'fixtures/aggregated_priv_pos.yaml',
        negativeFixture: 'fixtures/aggregated_priv_neg.yaml',
      },
      {
        id: 'RBAC_RESOURCENAME_LIST_BYPASS',
        detects: 'Regra em `secrets` com `resourceNames` combinada com `list` ou `watch` sem restrição efetiva',
        anchorFormat: 'file:line (PolicyRule.resourceNames)',
        cvssScore: 7.5,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N',
        knownFp: 'Nenhum: `list`/`watch` ignoram `resourceNames` na API do Kubernetes',
        remediation: 'Remover `list` e `watch` mantendo apenas `get` quando `resourceNames` é usado',
        positiveFixture: 'fixtures/resourcename_bypass_pos.yaml',
        negativeFixture: 'fixtures/resourcename_bypass_neg.yaml',
      },
      {
        id: 'RBAC_SECRETS_CLUSTERWIDE',
        detects: 'ClusterRoleBinding concedendo `get`/`list`/`watch` em `secrets` ou `serviceaccounts/token`',
        anchorFormat: 'file:line (PolicyRule.resources)',
        cvssScore: 8.6,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:N/A:N',
        knownFp: 'External-Secrets-Operator operando apenas em namespace próprio via RoleBinding',
        remediation: 'Converter ClusterRoleBinding em RoleBinding limitado ao namespace do serviço',
        positiveFixture: 'fixtures/secrets_cluster_pos.yaml',
        negativeFixture: 'fixtures/secrets_cluster_neg.yaml',
      },
      {
        id: 'RBAC_DEFAULT_SA_BOUND',
        detects: 'Binding associando Role/ClusterRole à ServiceAccount `default` de qualquer namespace',
        anchorFormat: 'file:line (subjects[0].name)',
        cvssScore: 6.5,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N',
        knownFp: 'Namespace dedicado de sistema sem workloads arbitrários',
        remediation: 'Criar ServiceAccount nominal exclusiva para o workload e remover binding da `default`',
        positiveFixture: 'fixtures/default_sa_pos.yaml',
        negativeFixture: 'fixtures/default_sa_neg.yaml',
      },
      {
        id: 'RBAC_PODS_EXEC_WIDE',
        detects: 'Permissão `create`/`get` em `pods/exec` ou `pods/portforward` em escopo amplo ou produção',
        anchorFormat: 'file:line (PolicyRule.resources)',
        cvssScore: 8.1,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N',
        knownFp: 'Debug temporário em namespace efêmero de desenvolvimento com TTL',
        remediation: 'Remover `pods/exec` e `pods/portforward` de SAs de produção',
        positiveFixture: 'fixtures/pods_exec_pos.yaml',
        negativeFixture: 'fixtures/pods_exec_neg.yaml',
      },
      {
        id: 'RBAC_NODES_PROXY',
        detects: 'Permissão em `nodes/proxy` permitindo execução direta via API do kubelet',
        anchorFormat: 'file:line (PolicyRule.resources)',
        cvssScore: 9.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H',
        knownFp: 'Agente de monitoramento legado que deve migrar para `/metrics` via `nonResourceURLs`',
        remediation: 'Substituir `nodes/proxy` por `nodes/metrics` read-only',
        positiveFixture: 'fixtures/nodes_proxy_pos.yaml',
        negativeFixture: 'fixtures/nodes_proxy_neg.yaml',
      },
      {
        id: 'RBAC_SA_TOKEN_AUTOMOUNT',
        detects: 'ServiceAccount com permissão sensível e `automountServiceAccountToken` ativo associado a Pod `privileged`/`hostPath`',
        anchorFormat: 'file:line (automountServiceAccountToken)',
        cvssScore: 7.8,
        cvssVector: 'CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H',
        knownFp: 'DaemonSet de rede (CNI) em `kube-system` que exige token para consultar endpoints',
        remediation: 'Definir `automountServiceAccountToken: false` quando o Pod não consome a API K8s',
        positiveFixture: 'fixtures/sa_automount_pos.yaml',
        negativeFixture: 'fixtures/sa_automount_neg.yaml',
      },
    ],
    analysisACs: [
      {
        id: 'AC-07',
        given: 'ClusterRole com `aggregationRule` cujo seletor puxa `cluster-admin`',
        when: 'Executar `kube-rbac-diff --manifests fixtures/aggregated_priv_pos.yaml`',
        then: 'Emite `RBAC_AGGREGATED_PRIVILEGED` com `path[]` contendo toda a cadeia de agregação, `cvss >= 9.0` e exit code 1.',
      },
      {
        id: 'AC-08',
        given: 'Role concedendo `verbs: ["get", "list"]` em `secrets` com `resourceNames: ["x"]`',
        when: 'Analisar manifesto via motor de regras',
        then: 'Emite `RBAC_RESOURCENAME_LIST_BYPASS` comprovando que `list` expõe segredos além de `x`.',
      },
      {
        id: 'AC-09',
        given: 'RoleBinding no namespace `kube-system` apontando para ClusterRole privilegiada versus ClusterRoleBinding equivalente',
        when: 'Calcular severidade efetiva no motor',
        then: 'RoleBinding em `kube-system` recebe severidade rebaixada e justificada pelo isolamento de namespace frente ao escopo cluster-wide.',
      },
      {
        id: 'AC-10',
        given: 'Dois ClusterRoles formando ciclo mútuo em `aggregationRule`',
        when: 'Executar expansão recursiva no estágio de motor',
        then: 'DFS interrompe na aresta de retorno, reduz `confidence` em 20 e marca `cycle_detected` em `path[]` sem travar.',
      },
      {
        id: 'AC-11',
        given: 'Manifestos `--base` sem `escalate` e `--head` adicionando `escalate` via ClusterRoleBinding',
        when: 'Executar `kube-rbac-diff --base fixtures/base --head fixtures/head`',
        then: 'Saída marca `diffState: "added"`, âncora exata `arquivo:linha` no head e exit code 1.',
      },
      {
        id: 'AC-12',
        given: 'Execução com `--verify` contra fake client retornando `denied` ou erro de permissão (`unknown`)',
        when: 'Avaliar SubjectAccessReview por permissão alegada',
        then: 'Achado `unknown` sofre redução de `confidence` (-15) e é roteado para `backlog` caso não reproduzível.',
      },
    ],
    courtesyRatePolicy: 'Limitado explicitamente pelo rate limiter do `k8s.io/client-go`: `QPS = 20.0`, `Burst = 40` por contexto de apiserver, com backoff em HTTP 429.',
    robotsPolicy: 'Inaplicável: `kube-rbac-diff` conversa apenas com manifestos locais ou API server Kubernetes autenticado (nunca crawlers HTTP públicos nem `robots.txt`).',
    legalGrayZone:
      'Zona cinzenta: leitura de bindings e disparo de SubjectAccessReview em cluster compartilhado exige kubeconfig read-only sem leitura do conteúdo de Secrets (`get/list` em `secrets` bloqueado na ServiceAccount auditora).',
    calibrationDataset: '104 manifestos YAML rotulados (52 positivos cobrindo as 13 regras + 52 negativos) pinados por SHA-256.',
    fpBaseline: 'Precisão >= 0.95 e Recall >= 0.90 obrigatórios no CI; regressão abaixo do limiar falha o build.',
    mutationCommand: 'go test -race ./... && go run ./cmd/bench --dataset fixtures/bench_104.jsonl --min-precision 0.95 --min-recall 0.90',
    packaging: 'Distribuição via binário estático Goreleaser + plugin oficial `kubectl krew` (`krew-manifest.yaml`).',
    runCommand: 'go run ./cmd/kube-rbac-diff --manifests ./k8s --namespace "^prod-" --fail-on-cvss 7.0 --format jsonl',
    fileTree: `kube-rbac-diff/
├── cmd/kube-rbac-diff/main.go
├── internal/ingest/loader.go
├── internal/rbac/aggregator.go
├── internal/rbac/effective.go
├── internal/rbac/diff.go
├── internal/rules/catalog.go
├── internal/verify/sar.go
├── internal/store/sqlite.go
├── internal/output/sarif.go
├── fixtures/bench_104.jsonl
├── docs/RULES.md
├── docs/THREAT_MODEL.md
├── CHANGELOG.md
├── krew-manifest.yaml
└── go.mod`,
    persistenceChoice: {
      choice: 'SQLite único via modernc.org/sqlite v1.33.1 com schema versionado e rollback por transação',
      rationale: 'Armazena snapshots base/head e deduplicação local sem daemon Postgres externo.',
    },
  },

  recon: {
    id: 'recon',
    label: 'Recon / Superfície Externa',
    keywords: /\b(subdom[íi]nio|subdomain|recon|superf[íi]cie|painel|exposed|dns|httpx|port|enumera|site|dom[íi]nio)\b/i,
    defaultToolName: 'surface-scope-recon',
    mission:
      'Ingere lista de domínios em escopo, resolve DNS com dnsx, sonda portas/HTTP com httpx/naabu sob taxa máxima de 25 req/s por host e emite inventário deduplicado por assetHash em JSONL com âncora, CVSS 3.1 e confidence.',
    nonObjectives: [
      'Não realiza brute-force acima de 5.000 palavras em resolvers públicos.',
      'Não executa exploração ativa (SQLi/XSS/RCE) nem bypass de WAF/autenticação.',
      'Não constrói dashboard web antes de a CLI passar nos testes de aceite e taxa.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Go', version: '1.23.4', license: 'BSD-3-Clause', rationale: 'Concorrência leve por goroutines com controle fino de rate limit.' },
      { layer: 'DNS Resolver', spec: 'github.com/projectdiscovery/dnsx', version: 'v1.2.1', license: 'MIT', rationale: 'Resolução DNS determinística com retry e suporte a wildcard.' },
      { layer: 'HTTP Prober', spec: 'github.com/projectdiscovery/httpx', version: 'v1.6.9', license: 'MIT', rationale: 'Captura status, título, hash de corpo e headers com timeout fixo.' },
      { layer: 'Port Scanner', spec: 'github.com/projectdiscovery/naabu', version: 'v2.3.1', license: 'MIT', rationale: 'Descoberta de portas TCP top-1000 respeitando taxa por host.' },
      { layer: 'Rate Limiter', spec: 'golang.org/x/time/rate', version: 'v0.7.0', license: 'BSD-3-Clause', rationale: 'Token bucket por host garantindo teto de 25 req/s.' },
      { layer: 'Persistência', spec: 'modernc.org/sqlite', version: 'v1.33.1', license: 'BSD-3-Clause', rationale: 'Cache local de ativos e retomada idempotente em arquivo único.' },
    ],
    cliFlags: [
      { flag: '--scope', type: 'string', defaultVal: 'scope.txt', description: 'Arquivo com regex/CIDR autorizados (<= 10485760 bytes)' },
      { flag: '--rate', type: 'int', defaultVal: '25', description: 'Teto de requisições por segundo por host' },
      { flag: '--max-bytes', type: 'int64', defaultVal: '10485760', description: 'Limite máximo de entrada e corpo HTTP capturado (10 MB)' },
      { flag: '--timeout', type: 'duration', defaultVal: '5s', description: 'Timeout por requisição DNS/HTTP' },
      { flag: '--out', type: 'string', defaultVal: 'out/surface.jsonl', description: 'Caminho de saída JSONL' },
      { flag: '--dry-run', type: 'bool', defaultVal: 'false', description: 'Valida scope.txt e conta alvos sem abrir sockets' },
    ],
    schemaId: 'https://surface-scope-recon.local/schemas/asset.v1.json',
    inputSchema: `{ "$id": "https://surface-scope-recon.local/schemas/input.v1.json", "scopeFile": "string", "ratePerHost": 25, "maxBytes": 10485760, "timeout": "5s" }`,
    outputSchema: `{ "$id": "https://surface-scope-recon.local/schemas/asset.v1.json", "assetHash": "sha256", "host": "string", "port": "number", "ruleId": "string", "anchor": "url", "cvss": "number", "cvssVector": "string", "confidence": "number (0-100)", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "stage": "1..5", "hostsQueued": "number", "rateLimit429Count": "number", "checkpointHash": "sha256" }`,
    inputExample: '{"scopeFile":"scope.txt","ratePerHost":25,"maxBytes":10485760,"timeout":"5s"}',
    outputExample:
      '{"assetHash":"8f31c2e4","host":"admin.target-example.internal","port":443,"ruleId":"RECON_EXPOSED_ADMIN_PANEL","anchor":"https://admin.target-example.internal:443/login","cvss":5.3,"cvssVector":"CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N","confidence":92,"dedupKey":"9c11d8a0","status":"ready"}',
    intermediateStruct: `type assetNode struct {
  Host       string
  IPs        []string
  Ports      []uint16
  HTTPStatus int
  BodyHash   string
}`,
    complexity: 'Tempo: O(D * W + H * P) limitado pelo token bucket (25 req/s/host). Espaço: O(H) em SQLite.',
    cycleHandling: 'Detecta wildcard DNS (`*.domain`) comparando 3 subdomínios aleatórios antes de enumerar; se wildcard ativo, interrompe brute-force e marca `wildcard_dns` com confidence -30.',
    motorSteps: [
      '1. Carregar e compilar regex de `scope.txt` rejeitando entrada > 10485760 bytes.',
      '2. Testar wildcard DNS por domínio raiz; interromper wordlist caso resposta idêntica.',
      '3. Resolver subdomínios e validar cada IP contra faixa privada/reservada (anti-SSRF).',
      '4. Sondar portas e HTTP respeitando token bucket de 25 req/s e `Retry-After`.',
      '5. Aplicar regras determinísticas, calcular CVSS 3.1, deduplicar por `SHA-256(host+port+ruleId)` e emitir JSONL.',
    ],
    domainHoles: [
      { index: 1, title: 'Detecção de DNS Wildcard', detail: 'Consultar 3 nomes randômicos antes do brute-force para evitar explosão de falsos positivos.' },
      { index: 2, title: 'Token Bucket por Host e Backoff', detail: 'Rate limit isolado por hostname (25 req/s) + backoff 1s-2s-4s-8s em HTTP 429/503.' },
      { index: 3, title: 'Proteção de Escopo por IP e Regex', detail: 'Validar domínio após resolução CNAME para impedir saída do escopo via CNAME externo.' },
    ],
    ruleCatalog: makeGenericRules('RECON', [
      ['EXPOSED_ADMIN_PANEL', 'Painel administrativo (/admin, /login, /console) acessível externamente', 'url + http_status', 5.3, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N', 'Página de login SSO institucional autorizada', 'Restringir painel atrás de VPN/Zero-Trust allowlist'],
      ['EXPOSED_ENV_FILE', 'Arquivo `.env` ou `.git/HEAD` retornando HTTP 200 com assinatura literal', 'url + sha256_body', 9.1, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N', 'SPA fallback devolvendo index.html com 200 OK', 'Bloquear dotfiles no proxy reverso e rotacionar segredos'],
      ['SUBDOMAIN_TAKEOVER_CNAME', 'CNAME apontando para provedor órfão retornando assinatura NXDOMAIN/404 conhecida', 'host + cname_target', 8.2, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:L/I:H/A:N', 'Provedor em manutenção retornando 503', 'Remover registro CNAME órfão do DNS'],
      ['OPEN_METRICS_PPROF', 'Endpoints `/metrics` ou `/debug/pprof/` expostos publicamente', 'url + body_prefix', 7.5, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 'Métricas públicas sintéticas sem PII', 'Isolar porta de observabilidade em interface interna'],
      ['DANGLING_SWAGGER_UI', 'Spec OpenAPI/Swagger exposta listando rotas internas não autenticadas', 'url + spec_hash', 5.3, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N', 'Documentação pública intencional de API', 'Exigir autenticação ou remover Swagger de produção'],
      ['TLS_EXPIRED_OR_WEAK', 'Certificado expirado ou TLS <= 1.1 negociado na porta 443', 'host:port + cert_sha256', 5.9, 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:N/A:N', 'Ambiente de homologação interno sem tráfego externo', 'Renovar certificado ACME e restringir a TLS 1.2/1.3'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'Domínio com DNS wildcard configurado', when: 'Executar estágio DNS', then: 'Motor detecta resposta idêntica nos 3 probes e marca `wildcard_dns` sem emitir falsos subdomínios.' },
      { id: 'AC-08', given: 'Servidor respondendo HTTP 429 com `Retry-After: 2`', when: 'Sondar endpoints HTTP', then: 'Worker respeita pausa de 2s e mantém taxa média <= 25 req/s no log.' },
      { id: 'AC-09', given: 'CNAME apontando para domínio fora de `scope.txt`', when: 'Resolver registro DNS', then: 'Alvo é descartado com status `OUT_OF_SCOPE` sem enviar requisição HTTP.' },
    ],
    courtesyRatePolicy: '25 req/s por host via `golang.org/x/time/rate`, User-Agent `surface-scope-recon/1.0 (+security@domain)` e backoff 1s-2s-4s-8s em 429/503.',
    robotsPolicy: 'Busca e respeita `/robots.txt` por esquema+host antes de sondar rotas secundárias.',
    legalGrayZone: 'Zona cinzenta: brute-force de DNS e detecção de painéis podem disparar WAF/SOC. Mitigação: wordlist limitada a 5.000 entradas, 25 req/s por host e resolver próprio.',
    calibrationDataset: '100 hosts/respostas simuladas em servidor HTTP/DNS local (50 positivos, 50 negativos) pinados por SHA-256.',
    fpBaseline: 'Precisão >= 0.95 e Recall >= 0.90 na calibração local; regressão falha o CI.',
    mutationCommand: 'go test -race ./... && go run ./cmd/bench --dataset fixtures/recon_100.jsonl',
    packaging: 'Binário Go estático via Goreleaser + Docker scratch read-only.',
    runCommand: 'go run ./cmd/recon --scope scope.txt --rate 25 --max-bytes 10485760 --out out/surface.jsonl',
    fileTree: `surface-scope-recon/
├── cmd/recon/main.go
├── internal/scope/validator.go
├── internal/dns/wildcard.go
├── internal/probe/httpx_runner.go
├── internal/rules/catalog.go
├── internal/store/sqlite.go
├── docs/RULES.md
├── docs/THREAT_MODEL.md
├── CHANGELOG.md
└── go.mod`,
    persistenceChoice: {
      choice: 'SQLite único via modernc.org/sqlite v1.33.1 para deduplicação e cache de hosts',
      rationale: 'Evita re-sondagem em retomadas sem exigir banco externo.',
    },
  },

  sast: {
    id: 'sast',
    label: 'SAST / Taint Analysis',
    keywords: /\b(sast|taint|c[óo]digo|source|sink|ast|tree-sitter|go|python|semgrep|sarif|bug em c[óo]digo)\b/i,
    defaultToolName: 'taint-gate-sast',
    mission:
      'Ingere repositório ou ZIP até 10 MB (com guarda contra zip-slip), constrói grafo de chamadas e fluxo de taint AST (Fonte → Propagação → Sink sem Sanitizador) e emite achados SARIF 2.1.0 com âncora arquivo:linha, CVSS 3.1 e confidence.',
    nonObjectives: [
      'Não analisa binários compilados sem código-fonte.',
      'Não envia código-fonte para modelos externos ou nuvem.',
      'Não aplica patches automáticos sem verificação separada.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Go', version: '1.23.4', license: 'BSD-3-Clause', rationale: 'Parser nativo `go/ast` + `go/types` com verificação tipada.' },
      { layer: 'AST Multi-linguagem', spec: 'github.com/smacker/go-tree-sitter', version: 'v0.0.0-20240827', license: 'MIT', rationale: 'Parseia arquivos não-Go sem executar código não confiável.' },
      { layer: 'Saída SARIF', spec: 'github.com/owenrumney/go-sarif/v2', version: 'v2.3.3', license: 'MIT', rationale: 'Emite SARIF 2.1.0 padrão aceito por GitHub Code Scanning.' },
      { layer: 'CLI', spec: 'github.com/spf13/cobra', version: 'v1.8.1', license: 'Apache-2.0', rationale: 'Interface CLI padronizada com flags tipadas e exit codes.' },
      { layer: 'Testes', spec: 'github.com/stretchr/testify', version: 'v1.9.0', license: 'MIT', rationale: 'Asserções em fixtures de taint positivas e negativas.' },
    ],
    cliFlags: [
      { flag: '--repo', type: 'string', defaultVal: '.', description: 'Diretório ou ZIP alvo (<= 10485760 bytes)' },
      { flag: '--fail-on-cvss', type: 'float64', defaultVal: '7.0', description: 'Limiar de CVSS para retornar exit code 1' },
      { flag: '--max-bytes', type: 'int64', defaultVal: '10485760', description: 'Limite máximo do pacote analisado (10 MB)' },
      { flag: '--format', type: 'string', defaultVal: 'sarif', description: 'Formato de saída: sarif | jsonl' },
      { flag: '--out', type: 'string', defaultVal: 'out/results.sarif', description: 'Arquivo de saída' },
      { flag: '--dry-run', type: 'bool', defaultVal: 'false', description: 'Valida arquivos e limites sem rodar taint analysis' },
    ],
    schemaId: 'https://taint-gate-sast.local/schemas/finding.v1.json',
    inputSchema: `{ "$id": "https://taint-gate-sast.local/schemas/input.v1.json", "repoPath": "string", "maxBytes": 10485760, "failOnCvss": 7.0, "format": "sarif|jsonl" }`,
    outputSchema: `{ "$id": "https://taint-gate-sast.local/schemas/finding.v1.json", "ruleId": "string", "source": "file:line", "sink": "file:line", "path": "string[]", "anchor": "file:line", "cvss": "number", "cvssVector": "string", "confidence": "number (0-100)", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "filesParsed": "number", "taintPathsEvaluated": "number", "checkpointHash": "sha256" }`,
    inputExample: '{"repoPath":"./target-repo","maxBytes":10485760,"failOnCvss":7.0,"format":"sarif"}',
    outputExample:
      '{"ruleId":"SAST_EXEC_TAINT","source":"handler.go:19","sink":"handler.go:42","path":["r.URL.Query()","cmdArg","exec.Command"],"anchor":"handler.go:42","cvss":9.8,"cvssVector":"CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H","confidence":94,"dedupKey":"b41e09a2","status":"ready"}',
    intermediateStruct: `type taintNode struct {
  Symbol     string
  Anchor     string
  Sanitized  bool
  Edges      []string
}`,
    complexity: 'Tempo: O(V + E) no grafo de chamadas limitado a profundidade 6. Espaço: O(V) em memória.',
    cycleHandling: 'Recursão no call graph marcada por `visiting[fn]`; ciclo interrompe propagação após 1 volta e reduz confidence em -15.',
    motorSteps: [
      '1. Validar entrada (<= 10485760 bytes) e proteger extração contra zip-slip (`..`) e zip-bomb (razão <= 10x).',
      '2. Parsear AST dos arquivos fonte mapeando declarações de função e assinaturas.',
      '3. Identificar fontes (`http.Request`, `os.Getenv`, `os.Args`), sinks (`exec.Command`, `db.Query`, `os.Open`) e sanitizadores.',
      '4. Executar busca de caminho fonte → sink sem sanitizador no grafo com limite de 6 saltos.',
      '5. Pontuar confidence (`100 - max(0, saltos-3)*15`), deduplicar por SHA-256 e emitir SARIF/JSONL.',
    ],
    domainHoles: [
      { index: 1, title: 'Guarda Zip-Slip e Zip-Bomb', detail: 'Rejeitar entradas com `..` no path e abortar se descompressão ultrapassar 10485760 bytes.' },
      { index: 2, title: 'Propagação com Sanitizador por Whitelist', detail: 'Interromper caminho de taint apenas quando variável atravessa sanitizador específico do sink (ex: `filepath.Clean` + verificação de prefixo, nunca `Clean` isolado).' },
    ],
    ruleCatalog: makeGenericRules('SAST', [
      ['EXEC_TAINT', 'Entrada HTTP/CLI alcança `exec.Command` sem allowlist', 'file:line', 9.8, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 'Comando constante com argumentos validados por enum', 'Usar allowlist de binários e argumentos parametrizados'],
      ['SQL_INJECTION_CONCAT', 'Concatenação de string não parametrizada em `db.Query`/`Exec`', 'file:line', 9.8, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 'Nomes de tabela vindos de switch estático', 'Utilizar placeholders `$1`/`?` em queries preparadas'],
      ['PATH_TRAVERSAL_JOIN', 'Uso de `filepath.Join` com input sem verificação `strings.HasPrefix` pós-Clean', 'file:line', 7.5, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 'Input validado por regex `^[a-z0-9-]+$`', 'Validar `filepath.Rel(baseDir, target)` sem prefixo `..`'],
      ['SSRF_HTTP_CLIENT', 'URL controlada por usuário passada para `http.Get`/`Do` sem bloqueio de IP privado', 'file:line', 8.6, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:N/A:N', 'Host fixo concatenado apenas com path', 'Resolver DNS e bloquear faixas RFC1918/169.254.169.254 no `net.Dialer`'],
      ['HARDCODED_SECRET_ASSIGN', 'Atribuição literal de token/chave com alta entropia no fonte', 'file:line', 7.5, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 'Fixtures de teste unitário em `*_test.go`', 'Carregar credencial via `os.Getenv` fora do repositório'],
      ['INSECURE_TLS_SKIPVERIFY', '`tls.Config{InsecureSkipVerify: true}` fora de arquivos de teste', 'file:line', 7.4, 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N', 'Teste local explícito em `*_test.go`', 'Remover `InsecureSkipVerify` e configurar CA root explícita'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'Handler HTTP que concatena `r.URL.Query().Get("cmd")` em `exec.Command`', when: 'Executar `taint-gate-sast`', then: 'Emite `SAST_EXEC_TAINT` com âncora exata da fonte e do sink.' },
      { id: 'AC-08', given: 'Mesmo fluxo com sanitizador whitelist explícito antes do sink', when: 'Executar análise', then: 'Nenhum achado `SAST_EXEC_TAINT` é emitido (0 falsos positivos).' },
      { id: 'AC-09', given: 'Arquivo ZIP contendo entrada `../../etc/passwd`', when: 'Executar ingestão', then: 'Aborta com `ERR_INPUT_MALFORMED` e exit code 2 antes de gravar em disco.' },
    ],
    courtesyRatePolicy: 'Execução 100% offline sobre arquivos locais; zero requisições externas.',
    robotsPolicy: 'Inaplicável: ferramenta estática local sem tráfego HTTP.',
    legalGrayZone: 'Zona cinzenta: análise de código proprietário de cliente. Mitigação: execução 100% offline sem telemetria nem cache fora do diretório temporário limpo após o run.',
    calibrationDataset: '100 arquivos Go rotulados (50 vulneráveis, 50 corrigidos) pinados por SHA-256.',
    fpBaseline: 'Precisão >= 0.95 e Recall >= 0.90; falha no CI se abaixo.',
    mutationCommand: 'go test -race ./... && go run ./cmd/bench --dataset fixtures/sast_100.jsonl',
    packaging: 'Binário Go estático via Goreleaser + Action SARIF para CI.',
    runCommand: 'go run ./cmd/sast --repo ./target-repo --max-bytes 10485760 --fail-on-cvss 7.0 --out out/results.sarif',
    fileTree: `taint-gate-sast/
├── cmd/sast/main.go
├── internal/ingest/zip_guard.go
├── internal/taint/graph.go
├── internal/rules/catalog.go
├── internal/output/sarif.go
├── docs/RULES.md
├── docs/THREAT_MODEL.md
├── CHANGELOG.md
└── go.mod`,
    persistenceChoice: null,
  },

  dast: {
    id: 'dast',
    label: 'DAST / Varredura Ativa HTTP',
    keywords: /\b(dast|xss|sqli|ssrf|http|crawl|sess[ãa]o|cookie|replay|burp|endpoint)\b/i,
    defaultToolName: 'replay-dast-probe',
    mission:
      'Executa crawl com orçamento de 500 URLs sobre alvo autenticado dentro de scope.yaml, injeta sondas não-destrutivas de reflexão/erro e emite achados com replay cURL determinístico, âncora HTTP e CVSS 3.1.',
    nonObjectives: [
      'Não executa payloads destrutivos (`DROP`, `rm`, alteração de senha) em produção.',
      'Não realiza fuzzing de força bruta de login.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Python', version: '3.12.7', license: 'PSF-2.0', rationale: 'Ecossistema HTTP assíncrono maduro e parseamento de DOM HTML.' },
      { layer: 'Cliente HTTP', spec: 'httpx', version: '0.27.2', license: 'BSD-3-Clause', rationale: 'Pool HTTP/2 com timeout estrito, redirect control e cookie jar.' },
      { layer: 'HTML Parser', spec: 'beautifulsoup4 + lxml', version: '4.12.3 / 5.3.0', license: 'MIT / BSD-3-Clause', rationale: 'Extrai formulários e contexto de reflexão DOM sem navegador pesado.' },
      { layer: 'Validação', spec: 'pydantic', version: '2.9.2', license: 'MIT', rationale: 'Garante schema estrito para scope.yaml e saída JSONL.' },
      { layer: 'Testes', spec: 'pytest', version: '8.3.3', license: 'MIT', rationale: 'Executa fixtures contra servidor ASGI local determinístico.' },
    ],
    cliFlags: [
      { flag: '--scope', type: 'string', defaultVal: 'scope.yaml', description: 'Arquivo de escopo e verbos permitidos' },
      { flag: '--budget-urls', type: 'int', defaultVal: '500', description: 'Máximo de URLs visitadas por execução' },
      { flag: '--rate', type: 'int', defaultVal: '10', description: 'Requisições por segundo máximas por host' },
      { flag: '--max-bytes', type: 'int', defaultVal: '10485760', description: 'Limite máximo por resposta HTTP inspecionada (10 MB)' },
      { flag: '--out', type: 'string', defaultVal: 'out/dast.jsonl', description: 'Saída JSONL com comandos cURL de replay' },
      { flag: '--dry-run', type: 'bool', defaultVal: 'false', description: 'Valida scope.yaml e sessão sem disparar sondas' },
    ],
    schemaId: 'https://replay-dast-probe.local/schemas/finding.v1.json',
    inputSchema: `{ "$id": "https://replay-dast-probe.local/schemas/input.v1.json", "scopeFile": "string", "budgetUrls": 500, "ratePerSec": 10, "maxBytes": 10485760 }`,
    outputSchema: `{ "$id": "https://replay-dast-probe.local/schemas/finding.v1.json", "ruleId": "string", "anchor": "METHOD /path", "replayCurl": "string", "cvss": "number", "cvssVector": "string", "confidence": "number (0-100)", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "urlsVisited": "number", "budgetRemaining": "number", "checkpointHash": "sha256" }`,
    inputExample: '{"scopeFile":"scope.yaml","budgetUrls":500,"ratePerSec":10,"maxBytes":10485760}',
    outputExample:
      '{"ruleId":"DAST_REFLECTED_XSS","anchor":"GET /search?q=probe7a","replayCurl":"curl -i \'https://staging.target.internal/search?q=probe7a%22%3E\'","cvss":6.1,"cvssVector":"CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N","confidence":91,"dedupKey":"7a12f0c1","status":"ready"}',
    intermediateStruct: `class ProbeTarget(BaseModel):
    method: str
    url: str
    params: dict[str, str]
    context_type: Literal["html_body", "attribute", "script", "header"]`,
    complexity: 'Tempo: O(U * P) limitado a budgetUrls <= 500 e 10 req/s. Espaço: O(U).',
    cycleHandling: 'Normaliza URLs removendo valores voláteis na chave de visitados; interrompe se mesma rota gerar > 3 variações de query.',
    motorSteps: [
      '1. Validar scope.yaml, checar sessão autenticada e confirmar tamanho <= 10485760 bytes.',
      '2. Crawlear até `--budget-urls` respeitando `robots.txt` e teto de 10 req/s.',
      '3. Enviar marcadores canários únicos e classificar contexto exato de reflexão no DOM.',
      '4. Re-testar reflexão com caracteres de escape para confirmar ausência de encoding.',
      '5. Emitir cURL determinístico de replay, CVSS 3.1 e deduplicar por `SHA-256(ruleId + method + path + param)`.',
    ],
    domainHoles: [
      { index: 1, title: 'Orçamento estrito de Crawl e Deduplicação de Rotas', detail: 'Evita crawl infinito em calendários ou paginações agrupando parâmetros numéricos.' },
      { index: 2, title: 'Contexto exato de reflexão no HTML', detail: 'Distingue texto entre tags, atributo com aspas e bloco `<script>` antes de confirmar XSS.' },
    ],
    ruleCatalog: makeGenericRules('DAST', [
      ['REFLECTED_XSS', 'Canário refletido sem HTML encoding no contexto adequado', 'METHOD /path + param', 6.1, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', 'Resposta `application/json` com Content-Type correto', 'Aplicar context-aware output encoding e CSP'],
      ['OPEN_REDIRECT', 'Parâmetro `next`/`redirect` redireciona 302 para domínio externo', 'METHOD /path + Location', 6.1, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', 'Redirecionamento para provedor OAuth configurado', 'Validar destino contra allowlist de hosts'],
      ['CORS_ARBITRARY_ORIGIN', '`Access-Control-Allow-Origin` espelha `Origin` arbitrário com `Allow-Credentials: true`', 'METHOD /path + headers', 8.1, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:N', 'Endpoints públicos sem cookies nem credenciais', 'Restringir `Allow-Origin` a origens exatas confiáveis'],
      ['SQL_ERROR_ORACLE', 'Assinatura literal de erro SQL (PostgreSQL/MySQL/SQLite) provocada por aspa', 'METHOD /path + snippet', 8.6, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N', 'Texto de documentação mencionando palavras SQL', 'Usar queries parametrizadas e suprimir stack traces'],
      ['MISSING_COOKIE_FLAGS', 'Cookie de sessão sem `HttpOnly` ou `Secure` em HTTPS', 'Set-Cookie header', 5.3, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N', 'Cookie de preferência não sensível de UI', 'Definir flags `HttpOnly; Secure; SameSite=Lax`'],
      ['DEBUG_TRACE_EXPOSED', 'Stack trace inteiro retornado em HTTP 500 durante sonda', 'METHOD /path + status 500', 5.3, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N', 'Ambiente de staging marcado explicitamente', 'Desabilitar modo debug em produção'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'Rota `/search?q=` refletindo sem encoding em atributo HTML', when: 'Executar `replay-dast-probe`', then: 'Emite `DAST_REFLECTED_XSS` com `replayCurl` executável.' },
      { id: 'AC-08', given: 'Endpoint retornando JSON com `Content-Type: application/json`', when: 'Testar reflexão', then: 'Não emite falso positivo de XSS.' },
      { id: 'AC-09', given: 'Crawl com 2.000 links paginados e `--budget-urls 500`', when: 'Rodar crawler', then: 'Encerra exatamente ao atingir 500 URLs.' },
    ],
    courtesyRatePolicy: 'Máximo 10 req/s por host com token bucket, UA identificável e respeito a `Retry-After`.',
    robotsPolicy: 'Respeita `robots.txt` por padrão para caminhos `Disallow`.',
    legalGrayZone: 'Zona cinzenta: sondas em formulários mutáveis podem alterar estado. Mitigação: restringir verbos mutáveis fora de staging e respeitar limite de taxa.',
    calibrationDataset: '100 endpoints em servidor ASGI de teste (50 vulneráveis, 50 mitigados) pinados por SHA-256.',
    fpBaseline: 'Precisão >= 0.95 e Recall >= 0.90; falha no CI se abaixo.',
    mutationCommand: 'pytest -q && python -m dast.bench --min-precision 0.95 --min-recall 0.90',
    packaging: 'Pacote Python wheel + container read-only sem rede externa.',
    runCommand: 'python -m dast.cli --scope scope.yaml --budget-urls 500 --rate 10 --max-bytes 10485760 --out out/dast.jsonl',
    fileTree: `replay-dast-probe/
├── dast/cli.py
├── dast/crawler.py
├── dast/probes.py
├── dast/rules.py
├── tests/test_dast.py
├── docs/RULES.md
├── docs/THREAT_MODEL.md
└── pyproject.toml`,
    persistenceChoice: null,
  },

  fuzzing: {
    id: 'fuzzing',
    label: 'Fuzzing & Harness Determinístico',
    keywords: /\b(fuzz|fuzzer|corpus|crash|afl|libfuzzer|harness|muta[çc][ãa]o|parser)\b/i,
    defaultToolName: 'seed-fuzz-harness',
    mission:
      'Executa fuzzing guiado por cobertura sobre parsers em sandbox isolada com corpus semente, minimiza inputs causadores de panic/crash dentro de timeout de 2000 ms por caso e emite reprodutores determinísticos com stack anchor e SHA-256.',
    nonObjectives: [
      'Não executa fuzzing contra endpoints remotos pela rede.',
      'Não armazena crashes duplicados com mesma stack trace normalizada.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Go', version: '1.23.4', license: 'BSD-3-Clause', rationale: 'Fuzzer coverage-guided nativo em `testing.F` sem toolchain extra.' },
      { layer: 'Minimização', spec: 'delta-reducer interno (std Go)', version: '1.23.4', license: 'BSD-3-Clause', rationale: 'Reduz input causador de crash até menor payload reproduzível.' },
      { layer: 'Asserções', spec: 'github.com/stretchr/testify', version: 'v1.9.0', license: 'MIT', rationale: 'Valida invariantes do oráculo e reprodutibilidade do corpus.' },
    ],
    cliFlags: [
      { flag: '--corpus', type: 'string', defaultVal: 'testdata/fuzz', description: 'Diretório do corpus semente (arquivos <= 10485760 bytes)' },
      { flag: '--fuzztime', type: 'duration', defaultVal: '120s', description: 'Orçamento de tempo por rodada' },
      { flag: '--max-bytes', type: 'int64', defaultVal: '10485760', description: 'Tamanho máximo por caso de entrada (10 MB)' },
      { flag: '--timeout', type: 'duration', defaultVal: '2s', description: 'Timeout por execução individual do parser' },
      { flag: '--out', type: 'string', defaultVal: 'out/crashes.jsonl', description: 'Relatório de crashes minimizados' },
    ],
    schemaId: 'https://seed-fuzz-harness.local/schemas/crash.v1.json',
    inputSchema: `{ "$id": "https://seed-fuzz-harness.local/schemas/input.v1.json", "corpusDir": "string", "fuzzTime": "120s", "maxBytes": 10485760, "caseTimeout": "2s" }`,
    outputSchema: `{ "$id": "https://seed-fuzz-harness.local/schemas/crash.v1.json", "crashHash": "sha256", "minimizedBytes": "number", "ruleId": "string", "anchor": "file:line", "cvss": "number", "cvssVector": "string", "confidence": "number (0-100)", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "execsPerSec": "number", "crashesUnique": "number", "checkpointHash": "sha256" }`,
    inputExample: '{"corpusDir":"testdata/fuzz","fuzzTime":"120s","maxBytes":10485760,"caseTimeout":"2s"}',
    outputExample:
      '{"crashHash":"e41d99a0","minimizedBytes":14,"ruleId":"FUZZ_SLICE_OOB_PANIC","anchor":"internal/parser/parse.go:88","cvss":7.5,"cvssVector":"CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H","confidence":100,"dedupKey":"e41d99a0","status":"ready"}',
    intermediateStruct: `type crashArtifact struct {
  RawBytes     []byte
  MinBytes     []byte
  StackTop3    string
  Deterministic bool
}`,
    complexity: 'Tempo: limitado a `--fuzztime` com teto de `2s` por caso. Espaço: limitado a 512 MB cgroup.',
    cycleHandling: 'Watchdog por caso aborta loops infinitos do parser após `--timeout` (2s) e classifica como `FUZZ_ALGO_COMPLEXITY_HANG`.',
    motorSteps: [
      '1. Carregar corpus semente rejeitando arquivos > 10485760 bytes.',
      '2. Executar mutação guiada por cobertura com orçamento de 2s por caso.',
      '3. Capturar panic/OOB/timeout e normalizar os 3 frames superiores da stack.',
      '4. Minimizar bytes do input mantendo reprodução idêntica em 3 execuções seguidas.',
      '5. Emitir artefato minimizado e entrada JSONL com `crashHash` único.',
    ],
    domainHoles: [
      { index: 1, title: 'Oráculo de Idempotência e Hang', detail: 'Diferencia panic determinístico de timeout algorítmico (ReDoS/loop infinito).' },
      { index: 2, title: 'Deduplicação por Top-3 Stack Frames', detail: 'Agrupa milhões de mutações no mesmo bug pela assinatura dos 3 primeiros frames.' },
    ],
    ruleCatalog: makeGenericRules('FUZZ', [
      ['SLICE_OOB_PANIC', 'Indexação fora dos limites provoca runtime panic no parser', 'file:line', 7.5, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', 'Nenhum panic em entrada válida é aceitável', 'Validar `len(buf) >= offset` antes de fatiar'],
      ['NIL_DEREF_PANIC', 'Ponteiro nulo desreferenciado em input truncado', 'file:line', 7.5, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', 'Nenhum', 'Retornar erro tipado quando campo obrigatório ausente'],
      ['ALGO_COMPLEXITY_HANG', 'Caso excede 2000 ms (loop infinito ou backtracking)', 'file:line', 7.5, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', 'Máquina extremamente sobrecarregada durante CI', 'Limitar profundidade de recursão e iterações por tamanho'],
      ['OOM_ALLOC_SPIKE', 'Alocação derivada de campo de tamanho não verificado', 'file:line', 7.5, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', 'Nenhum', 'Validar teto de alocação contra `maxBytes` antes de `make`'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'Parser com bug de `slice bounds out of range` na linha 88', when: 'Rodar fuzz harness por 10s', then: 'Captura crash, minimiza payload e reporta âncora linha 88 com `confidence: 100`.' },
      { id: 'AC-08', given: 'Loop infinito ativado por input malformado', when: 'Executar caso', then: 'Timeout de 2s dispara e classifica `FUZZ_ALGO_COMPLEXITY_HANG`.' },
    ],
    courtesyRatePolicy: 'Execução local sem rede (`--network=none`).',
    robotsPolicy: 'Inaplicável: execução local em memória.',
    legalGrayZone: 'Zona cinzenta: execução de parsers não confiáveis. Mitigação: rodar em container sem rede com limite de 512 MB RAM.',
    calibrationDataset: '100 casos semente (50 crashes conhecidos semeados, 50 entradas válidas) pinados por SHA-256.',
    fpBaseline: 'Precisão 1.00 para crashes reproduzíveis; 0 falsos positivos aceitos.',
    mutationCommand: 'go test -race ./... && go test -fuzz=FuzzParse -fuzztime=30s ./internal/parser',
    packaging: 'Binário Go de teste + fixtures `testdata/fuzz`.',
    runCommand: 'go test -fuzz=FuzzParsePacket -fuzztime=120s ./internal/parser',
    fileTree: `seed-fuzz-harness/
├── internal/parser/parse.go
├── internal/parser/fuzz_test.go
├── testdata/fuzz/seed_01
├── docs/RULES.md
├── docs/THREAT_MODEL.md
└── go.mod`,
    persistenceChoice: null,
  },

  sca: {
    id: 'sca',
    label: 'SCA / Supply Chain & SBOM',
    keywords: /\b(sca|sbom|cyclonedx|depend[êe]ncia|cve|supply chain|lockfile|osv|pacote)\b/i,
    defaultToolName: 'reach-sca-sbom',
    mission:
      'Lê lockfiles e AST do repositório até 10 MB, gera SBOM CycloneDX 1.6 pinado por SHA-256, cruza com base OSV offline e verifica alcance real do símbolo vulnerável no call graph antes de emitir achados CVSS 3.1.',
    nonObjectives: [
      'Não envia inventário de pacotes privados para APIs SaaS externas durante a varredura.',
      'Não altera lockfiles automaticamente.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Go', version: '1.23.4', license: 'BSD-3-Clause', rationale: 'Parse determinístico de lockfiles e construção de grafo de imports.' },
      { layer: 'SBOM', spec: 'github.com/CycloneDX/cyclonedx-go', version: 'v0.9.1', license: 'Apache-2.0', rationale: 'Emite SBOM CycloneDX 1.6 válido por schema.' },
      { layer: 'Base OSV', spec: 'modernc.org/sqlite', version: 'v1.33.1', license: 'BSD-3-Clause', rationale: 'Armazena dump OSV offline indexado por ecossistema e versão.' },
      { layer: 'CLI', spec: 'github.com/spf13/cobra', version: 'v1.8.1', license: 'Apache-2.0', rationale: 'Subcomandos e exit codes padronizados.' },
    ],
    cliFlags: [
      { flag: '--lockfile', type: 'string', defaultVal: 'package-lock.json', description: 'Caminho do lockfile (<= 10485760 bytes)' },
      { flag: '--offline-db', type: 'string', defaultVal: 'osv.sqlite', description: 'Banco OSV local offline' },
      { flag: '--fail-on-cvss', type: 'float64', defaultVal: '7.0', description: 'Limiar CVSS para exit code 1 (apenas alcançáveis)' },
      { flag: '--max-bytes', type: 'int64', defaultVal: '10485760', description: 'Limite máximo do lockfile/repo (10 MB)' },
      { flag: '--out', type: 'string', defaultVal: 'out/bom.cdx.json', description: 'Arquivo SBOM ou relatório JSONL' },
    ],
    schemaId: 'https://reach-sca-sbom.local/schemas/finding.v1.json',
    inputSchema: `{ "$id": "https://reach-sca-sbom.local/schemas/input.v1.json", "lockfile": "string", "offlineDb": "string", "maxBytes": 10485760 }`,
    outputSchema: `{ "$id": "https://reach-sca-sbom.local/schemas/finding.v1.json", "package": "string", "version": "string", "osvId": "string", "reachable": "boolean", "anchor": "file:line", "cvss": "number", "cvssVector": "string", "confidence": "number (0-100)", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "packagesTotal": "number", "reachableFindings": "number", "checkpointHash": "sha256" }`,
    inputExample: '{"lockfile":"package-lock.json","offlineDb":"osv.sqlite","maxBytes":10485760}',
    outputExample:
      '{"package":"tar","version":"6.1.0","osvId":"GHSA-unknown","reachable":true,"anchor":"src/unpack.ts:19","cvss":8.1,"cvssVector":"CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:N","confidence":91,"dedupKey":"d910f2","status":"ready"}',
    intermediateStruct: `type depReachability struct {
  PkgName    string
  Version    string
  ImportedBy []string
  CallsSym   bool
}`,
    complexity: 'Tempo: O(P * log V + F) onde P=pacotes, V=advisories OSV, F=arquivos fonte. Espaço: O(P).',
    cycleHandling: 'Dependências transitivas cíclicas em lockfile são interrompidas por `visited[pkg@ver]`.',
    motorSteps: [
      '1. Validar lockfile <= 10485760 bytes e extrair lista determinística `pkg@version + sha256`.',
      '2. Gerar SBOM CycloneDX 1.6 e cruzar versões contra dump OSV em SQLite.',
      '3. Analisar imports/chamadas no código-fonte para classificar `reachable: true | false`.',
      '4. Enviar achados não alcançáveis com confidence reduzida para `backlog` e deduplicar por `SHA-256(osvId + pkg + anchor)`.',
    ],
    domainHoles: [
      { index: 1, title: 'Alcance Real do Símbolo vs Presença no Lockfile', detail: 'Diferencia pacote vulnerável apenas presente em `devDependencies` ou nunca importado de chamada ativa no código.' },
      { index: 2, title: 'Matching 100% Offline por SemVer', detail: 'Avalia ranges semver exatos contra banco SQLite local sem vazar nomes de pacotes internos.' },
    ],
    ruleCatalog: makeGenericRules('SCA', [
      ['REACHABLE_CRITICAL_DEP', 'Dependência vulnerável alcançada diretamente por call site ativo', 'lockfile + source file:line', 8.8, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 'Código morto nunca executado em runtime', 'Atualizar para `fixVersion` verificada no lockfile'],
      ['UNPINNED_INTEGRITY_HASH', 'Entrada em lockfile sem hash SHA-256/SHA-512 de integridade', 'lockfile:line', 6.5, 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:H/A:N', 'Pacote local via `workspace:*`', 'Regenerar lockfile com verificação de integridade ativa'],
      ['DEPRECATED_CRYPTO_DEP', 'Biblioteca criptográfica marcada como obsoleta importada em código de produção', 'source file:line', 7.4, 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N', 'Compatibilidade com legado documentada', 'Migrar para primitiva padrão da stdlib'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'Pacote vulnerável no lockfile e importado em `src/unpack.ts:19`', when: 'Rodar `reach-sca-sbom`', then: 'Marca `reachable: true`, `status: ready` e âncora `src/unpack.ts:19`.' },
      { id: 'AC-08', given: 'Mesmo pacote no lockfile mas sem nenhum import no projeto', when: 'Rodar análise', then: 'Marca `reachable: false` e rebaixa para `backlog`.' },
    ],
    courtesyRatePolicy: 'Matching 100% offline sobre SQLite local; zero chamadas durante scan.',
    robotsPolicy: 'Inaplicável: execução offline local.',
    legalGrayZone: 'Zona cinzenta: vazamento de nomes de pacotes privados em consultas online. Mitigação: consulta exclusivamente ao dump SQLite local.',
    calibrationDataset: '100 pares lockfile+código rotulados (50 alcançáveis, 50 não alcançáveis) pinados por SHA-256.',
    fpBaseline: 'Precisão >= 0.95 e Recall >= 0.90 na calibração offline.',
    mutationCommand: 'go test -race ./... && go run ./cmd/bench --dataset fixtures/sca_100.jsonl',
    packaging: 'Binário Go estático + script de atualização do dump OSV.',
    runCommand: 'go run ./cmd/sca --lockfile package-lock.json --offline-db osv.sqlite --max-bytes 10485760 --out out/bom.cdx.json',
    fileTree: `reach-sca-sbom/
├── cmd/sca/main.go
├── internal/sbom/cyclonedx.go
├── internal/reach/callgraph.go
├── internal/osv/sqlite.go
├── docs/RULES.md
├── docs/THREAT_MODEL.md
└── go.mod`,
    persistenceChoice: {
      choice: 'SQLite local (modernc.org/sqlite v1.33.1) para dump offline de advisories OSV',
      rationale: 'Garante varredura determinística sem expor inventário interno na rede.',
    },
  },

  patch: {
    id: 'patch',
    label: 'Patch / Correção Determinística',
    keywords: /\b(patch|fix|corre[çc][ãa]o|pr|diff|remedia|patch reward|dco|vulnerab.*patch)\b/i,
    defaultToolName: 'minpatch-verifier',
    mission:
      'Verifica um teste de reprodução que falha no HEAD atual, valida que o patch proposto aplica diff mínimo (<= 40 linhas, formatado e com DCO) e comprova que o teste passa após o patch sem regressões.',
    nonObjectives: [
      'Não refatora arquivos não relacionados ao bug de segurança.',
      'Não publica ou abre PR automaticamente sem revisão humana.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Go', version: '1.23.4', license: 'BSD-3-Clause', rationale: 'Executa `go test -race` e `gofmt` de forma nativa.' },
      { layer: 'Git CLI', spec: 'git', version: '2.47+', license: 'GPL-2.0', rationale: 'Calcula diff exato, checa `Signed-off-by` e aplica rollback limpo.' },
      { layer: 'CLI', spec: 'github.com/spf13/cobra', version: 'v1.8.1', license: 'Apache-2.0', rationale: 'Orquestra gates de pré e pós-patch com exit codes claros.' },
    ],
    cliFlags: [
      { flag: '--repo', type: 'string', defaultVal: '.', description: 'Repositório alvo' },
      { flag: '--repro', type: 'string', defaultVal: 'tests/repro_test.go', description: 'Teste que deve falhar no HEAD e passar com patch' },
      { flag: '--patch', type: 'string', defaultVal: 'fix.patch', description: 'Arquivo unified diff (<= 10485760 bytes)' },
      { flag: '--max-diff-lines', type: 'int', defaultVal: '40', description: 'Teto de linhas alteradas no diff mínimo' },
      { flag: '--max-bytes', type: 'int64', defaultVal: '10485760', description: 'Tamanho máximo do patch (10 MB)' },
    ],
    schemaId: 'https://minpatch-verifier.local/schemas/verify.v1.json',
    inputSchema: `{ "$id": "https://minpatch-verifier.local/schemas/input.v1.json", "repo": "string", "reproTest": "string", "patchFile": "string", "maxDiffLines": 40, "maxBytes": 10485760 }`,
    outputSchema: `{ "$id": "https://minpatch-verifier.local/schemas/verify.v1.json", "headFails": "boolean", "patchedPasses": "boolean", "diffLines": "number", "gofmtClean": "boolean", "dcoReady": "boolean", "anchor": "file:line", "confidence": "number (0-100)", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "worktreeClean": "boolean", "rollbackExecuted": "boolean" }`,
    inputExample: '{"repo":".","reproTest":"tests/repro_test.go","patchFile":"fix.patch","maxDiffLines":40,"maxBytes":10485760}',
    outputExample:
      '{"headFails":true,"patchedPasses":true,"diffLines":12,"gofmtClean":true,"dcoReady":true,"anchor":"internal/auth/verify.go:34","confidence":98,"status":"ready"}',
    intermediateStruct: `type patchVerification struct {
  HeadFails     bool
  PatchedPasses bool
  DiffLines     int
  FormatClean   bool
}`,
    complexity: 'Tempo: O(T) dominado pela execução isolada do teste de reprodução e suíte do pacote. Espaço: worktree temporária.',
    cycleHandling: 'Usa `git worktree` temporário removido em `defer`; em qualquer falha, restaura estado limpo sem sujar o repositório do usuário.',
    motorSteps: [
      '1. Validar patch <= 10485760 bytes e contar linhas adicionadas/removidas (<= `--max-diff-lines`).',
      '2. Criar `git worktree` limpo no HEAD e provar que `--repro` FALHA (`headFails: true`).',
      '3. Aplicar patch, checar `gofmt -l` vazio e rodar `go test -race` provando que `--repro` PASSA.',
      '4. Verificar trailer DCO `Signed-off-by:` e emitir relatório JSON.',
    ],
    domainHoles: [
      { index: 1, title: 'Prova de Falha no HEAD antes do Patch', detail: 'Se o teste de reprodução já passa no HEAD, o verificador aborta pois o teste não prova o bug.' },
      { index: 2, title: 'Isolamento via git worktree', detail: 'Nunca aplica ou reverte patches no working tree principal do desenvolvedor.' },
    ],
    ruleCatalog: makeGenericRules('PATCH', [
      ['REPRO_PASSES_ON_HEAD', 'Teste de reprodução não falha no commit HEAD antes do patch', 'reproTest', 5.0, 'CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:U/C:N/I:L/A:N', 'Nenhum', 'Escrever asserção que falhe especificamente na vulnerabilidade'],
      ['DIFF_EXCEEDS_MINIMAL', 'Patch excede o teto de `--max-diff-lines` indicando refatoração fora do escopo', 'patch:1', 4.0, 'CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:U/C:N/I:L/A:N', 'Correção que exige alterar assinatura em vários callers', 'Separar refatoração do fix de segurança mínimo'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'Teste `repro_test.go` que falha no HEAD e patch de 12 linhas que corrige o bug', when: 'Executar `minpatch-verifier`', then: 'Retorna `headFails: true`, `patchedPasses: true`, `diffLines: 12` e exit code 0.' },
      { id: 'AC-08', given: 'Teste `repro_test.go` que já passa no HEAD sem patch', when: 'Executar verificador', then: 'Aborta com exit code 5 e `PATCH_REPRO_PASSES_ON_HEAD`.' },
    ],
    courtesyRatePolicy: 'Execução 100% local via git worktree sem chamadas de rede.',
    robotsPolicy: 'Inaplicável: ferramenta local de verificação de patch.',
    legalGrayZone: 'Zona cinzenta: divulgação prematura de PoC. Mitigação: artefatos permanecem locais e privados até envio pelo canal oficial do projeto.',
    calibrationDataset: '100 pares repro+patch (50 válidos, 50 inválidos) pinados por SHA-256.',
    fpBaseline: 'Precisão 1.00 na validação de falha pré-patch e passagem pós-patch.',
    mutationCommand: 'go test -race ./...',
    packaging: 'Binário Go único com dependência apenas de `git`.',
    runCommand: 'go run ./cmd/patcher --repo . --repro tests/repro_test.go --patch fix.patch --max-diff-lines 40',
    fileTree: `minpatch-verifier/
├── cmd/patcher/main.go
├── internal/repro/worktree.go
├── internal/diff/minimal.go
├── docs/RULES.md
├── docs/THREAT_MODEL.md
└── go.mod`,
    persistenceChoice: null,
  },

  triagem: {
    id: 'triagem',
    label: 'Triagem / Relatório & Dedup',
    keywords: /\b(triagem|relat[óo]rio|vrp|hackerone|huntr|bounty|dedup|cvss|laudo)\b/i,
    defaultToolName: 'triage-dedup-gate',
    mission:
      'Ingere lotes JSONL/SARIF de achados até 10 MB, calcula vetor CVSS 3.1 determinístico, deduplica por chave SHA-256 estável, separa achados sem evidência/repro para backlog e emite relatório Markdown pronto para submissão.',
    nonObjectives: [
      'Não re-executa scanners ativos sobre alvos externos.',
      'Não envia relatórios automaticamente para plataformas VRP.',
    ],
    stack: [
      { layer: 'Runtime', spec: 'Node.js', version: '22.14.0', license: 'MIT', rationale: 'Executa TypeScript nativo e JSONL streaming com baixo consumo.' },
      { layer: 'Banco', spec: 'better-sqlite3', version: '11.8.0', license: 'MIT', rationale: 'Persistência síncrona e deduplicação transacional entre rodadas.' },
      { layer: 'Validação', spec: 'zod', version: '3.23.8', license: 'MIT', rationale: 'Valida contratos de entrada/saída com mensagens por campo.' },
    ],
    cliFlags: [
      { flag: '--input', type: 'string', defaultVal: 'findings.jsonl', description: 'Entrada JSONL/SARIF (<= 10485760 bytes)' },
      { flag: '--dedup-db', type: 'string', defaultVal: 'triage.sqlite', description: 'Banco SQLite de deduplicação' },
      { flag: '--max-bytes', type: 'int64', defaultVal: '10485760', description: 'Limite máximo de entrada (10 MB)' },
      { flag: '--out', type: 'string', defaultVal: 'report.md', description: 'Relatório final em Markdown' },
    ],
    schemaId: 'https://triage-dedup-gate.local/schemas/triage.v1.json',
    inputSchema: `{ "$id": "https://triage-dedup-gate.local/schemas/input.v1.json", "input": "string", "dedupDb": "string", "maxBytes": 10485760 }`,
    outputSchema: `{ "$id": "https://triage-dedup-gate.local/schemas/triage.v1.json", "readyCount": "number", "backlogCount": "number", "dedupMerged": "number", "topCvss": "number", "anchor": "string", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "recordsIngested": "number", "checkpointHash": "sha256" }`,
    inputExample: '{"input":"findings.jsonl","dedupDb":"triage.sqlite","maxBytes":10485760}',
    outputExample:
      '{"readyCount":2,"backlogCount":5,"dedupMerged":3,"topCvss":8.1,"anchor":"artifacts/poc_01.http:1","dedupKey":"81ca40","status":"ready"}',
    intermediateStruct: `interface TriageItem {
  ruleId: string;
  anchor: string;
  hasRepro: boolean;
  cvssVector: string;
  dedupKey: string;
}`,
    complexity: 'Tempo: O(N) com lookup O(1) indexado em SQLite. Espaço: O(N).',
    cycleHandling: 'Registros duplicados no mesmo lote são fundidos em ordem determinística mantendo a âncora mais específica.',
    motorSteps: [
      '1. Validar entrada <= 10485760 bytes e esquema Zod linha por linha.',
      '2. Calcular score e vetor CVSS 3.1 para cada achado.',
      '3. Mascarar tokens/cookies/PII antes de gravar no SQLite.',
      '4. Enviar itens sem âncora ou sem reprodução para `backlog` e deduplicar `ready` por SHA-256.',
    ],
    domainHoles: [
      { index: 1, title: 'Mascaramento automático de PII e Tokens', detail: 'Redige headers `Authorization` e cookies de sessão antes de persistir evidência.' },
      { index: 2, title: 'Separação Rígida Ready vs Backlog', detail: 'Nenhum achado sem âncora e repro entra no relatório pronto.' },
    ],
    ruleCatalog: makeGenericRules('TRIAGE', [
      ['MISSING_ANCHOR_OR_REPRO', 'Achado submetido sem arquivo:linha/request nem passo determinístico de repro', 'input.jsonl:line', 0.0, 'CVSS:3.1/AV:N/AC:H/PR:H/UI:R/S:U/C:N/I:N/A:N', 'Nenhum', 'Mover obrigatoriamente para `backlog` até anexar repro'],
      ['EXPOSED_TOKEN_IN_EVIDENCE', 'Token/Cookie literal detectado dentro de payload de evidência', 'input.jsonl:line', 7.5, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 'Token de exemplo sintético `demo-123`', 'Redigir segredo com `[REDACTED]` antes da exportação'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'Lote com 3 achados duplicados e 1 achado sem âncora', when: 'Executar `triage-dedup-gate`', then: 'Funde duplicatas em 1 item `ready` e move item sem âncora para `backlog`.' },
      { id: 'AC-08', given: 'Evidência contendo header `Authorization: Bearer eyJ...`', when: 'Gerar relatório', then: 'Saída grava `Authorization: Bearer [REDACTED]`.' },
    ],
    courtesyRatePolicy: 'Processamento offline local; zero chamadas HTTP.',
    robotsPolicy: 'Inaplicável: ferramenta local de triagem.',
    legalGrayZone: 'Zona cinzenta: armazenamento de evidências com PII de cliente. Mitigação: mascaramento na ingestão e retenção máxima de 30 dias.',
    calibrationDataset: '100 lotes JSONL rotulados (50 com duplicatas/PII, 50 limpos) pinados por SHA-256.',
    fpBaseline: 'Precisão 1.00 na deduplicação e redação de segredos.',
    mutationCommand: 'node --test tests/*.test.ts',
    packaging: 'Pacote Node ESM com lockfile pinado.',
    runCommand: 'npx tsx src/cli.ts --input findings.jsonl --dedup-db triage.sqlite --max-bytes 10485760 --out report.md',
    fileTree: `triage-dedup-gate/
├── src/cli.ts
├── src/cvss/calculator.ts
├── src/dedup/sqlite.ts
├── tests/triage.test.ts
├── docs/RULES.md
├── docs/THREAT_MODEL.md
└── package.json`,
    persistenceChoice: {
      choice: 'SQLite único via better-sqlite3 v11.8.0 com schema e índice único em dedupKey',
      rationale: 'Garante deduplicação persistente entre relatórios sem servidor externo.',
    },
  },

  forense: {
    id: 'forense',
    label: 'Forense & Engenharia Reversa',
    keywords: /\b(forense|reversa|apk|elf|bin[áa]rio|android|mem[óo]ria|pcap|cust[óo]dia|malware)\b/i,
    defaultToolName: 'custody-forensic-lab',
    mission:
      'Ingere artefatos binários/APK em modo read-only até 10 MB, registra cadeia de custódia SHA-256 imutável, inspeciona seções/manifesto com magic bytes validados e emite achados ancorados em offset/XML.',
    nonObjectives: [
      'Não executa ou detona binários não confiáveis dinamicamente.',
      'Não modifica o artefato original analisado.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Python', version: '3.12.7', license: 'PSF-2.0', rationale: 'Bindings estáveis para LIEF e análise estática de APK/ELF.' },
      { layer: 'Parser Binário', spec: 'lief', version: '0.15.1', license: 'Apache-2.0', rationale: 'Lê headers ELF/PE/Mach-O sem executar código.' },
      { layer: 'YARA', spec: 'yara-python', version: '4.5.1', license: 'Apache-2.0', rationale: 'Assinaturas determinísticas com âncora em offset.' },
    ],
    cliFlags: [
      { flag: '--artifact', type: 'string', defaultVal: 'sample.bin', description: 'Artefato alvo read-only (<= 10485760 bytes)' },
      { flag: '--case', type: 'string', defaultVal: 'CASE-01', description: 'Identificador da cadeia de custódia' },
      { flag: '--max-bytes', type: 'int', defaultVal: '10485760', description: 'Limite máximo do artefato nesta camada (10 MB)' },
      { flag: '--out', type: 'string', defaultVal: './evidence', description: 'Diretório de saída imutável' },
    ],
    schemaId: 'https://custody-forensic-lab.local/schemas/evidence.v1.json',
    inputSchema: `{ "$id": "https://custody-forensic-lab.local/schemas/input.v1.json", "artifactPath": "string", "caseId": "string", "maxBytes": 10485760 }`,
    outputSchema: `{ "$id": "https://custody-forensic-lab.local/schemas/evidence.v1.json", "sha256": "string", "magic": "string", "ruleId": "string", "anchor": "offset|xml:line", "cvss": "number", "cvssVector": "string", "confidence": "number (0-100)", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "caseId": "string", "custodyEntries": "number", "sha256Verified": "boolean" }`,
    inputExample: '{"artifactPath":"sample.bin","caseId":"CASE-2026-01","maxBytes":10485760}',
    outputExample:
      '{"sha256":"9a0f12...","magic":"7f454c46","ruleId":"FOR_ELF_NO_PIE","anchor":"elf_header:0x10","cvss":5.3,"cvssVector":"CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N","confidence":96,"dedupKey":"9a0f12-nopie","status":"ready"}',
    intermediateStruct: `class CustodyRecord(BaseModel):
    step: str
    sha256_before: str
    sha256_after: str
    utc_timestamp: str`,
    complexity: 'Tempo: O(B) linear no tamanho do artefato <= 10 MB. Espaço: O(B).',
    cycleHandling: 'Arquivos compactados internos limitados a profundidade 2 e taxa <= 10x para prevenir zip-bomb.',
    motorSteps: [
      '1. Validar magic bytes e tamanho <= 10485760 bytes antes de abrir parser.',
      '2. Calcular SHA-256 inicial e gravar entrada append-only no log de custódia.',
      '3. Parsear seções/manifesto em modo read-only aplicando regras YARA/estáticas.',
      '4. Recalcular SHA-256 pós-análise confirmando integridade do artefato e emitir JSONL.',
    ],
    domainHoles: [
      { index: 1, title: 'Cadeia de Custódia Antes e Depois', detail: 'Confirma que o SHA-256 do artefato não mudou após o parseamento.' },
    ],
    ruleCatalog: makeGenericRules('FOR', [
      ['ELF_NO_PIE_RELRO', 'Binário ELF compilado sem PIE ou Full RELRO', 'elf_header:offset', 5.3, 'CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N', 'Binário estático de bootstrap intencional', 'Compilar com `-fPIE -pie -Wl,-z,relro,-z,now`'],
      ['APK_DEBUGGABLE_TRUE', 'Manifesto Android com `android:debuggable="true"`', 'AndroidManifest.xml:line', 6.8, 'CVSS:3.1/AV:P/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N', 'Build explicitamente marcada como `dev`', 'Remover `android:debuggable` em builds release'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'ELF sem PIE nem RELRO', when: 'Analisar em modo read-only', then: 'Emite `FOR_ELF_NO_PIE_RELRO` e confirma `sha256_before == sha256_after`.' },
      { id: 'AC-08', given: 'Arquivo texto disfarçado com extensão `.elf`', when: 'Executar preflight', then: 'Rejeita por magic bytes inválidos com exit code 2.' },
    ],
    courtesyRatePolicy: 'Offline read-only; sem rede.',
    robotsPolicy: 'Inaplicável: análise estática de artefato local.',
    legalGrayZone: 'Zona cinzenta: engenharia reversa de binário proprietário. Mitigação: executar apenas sobre artefatos autorizados em ambiente isolado offline.',
    calibrationDataset: '100 binários/manifestos de teste rotulados pinados por SHA-256.',
    fpBaseline: 'Precisão >= 0.98 na checagem de flags binárias.',
    mutationCommand: 'pytest -q',
    packaging: 'Ambiente Python isolado read-only.',
    runCommand: 'python -m forensic.ingest --artifact sample.bin --case CASE-2026-01 --max-bytes 10485760 --out ./evidence',
    fileTree: `custody-forensic-lab/
├── forensic/ingest.py
├── forensic/custody.py
├── forensic/rules.py
├── tests/test_custody.py
├── docs/RULES.md
└── pyproject.toml`,
    persistenceChoice: null,
  },

  benchmark: {
    id: 'benchmark',
    label: 'Benchmark & Medição de Modelos',
    keywords: /\b(benchmark|ablation|abla[çc][ãa]o|dataset|m[é]trica|open-weight|vllm|ollama|eval|precis[ãa]o)\b/i,
    defaultToolName: 'sec-eval-harness',
    mission:
      'Executa inferência determinística (temperature=0.0, seed=42) sobre dataset rotulado >= 100 casos pinado por SHA-256, compara ablações contra baseline regex e emite precisão, recall, F1 e latência p50/p95 em JSON.',
    nonObjectives: [
      'Não envia datasets confidenciais para modelos externos pagos.',
      'Não altera pesos do modelo durante a avaliação.',
    ],
    stack: [
      { layer: 'Linguagem', spec: 'Python', version: '3.12.7', license: 'PSF-2.0', rationale: 'Orquestra runner e cálculo exato de métricas F1/p95.' },
      { layer: 'Inferência Local', spec: 'llama-cpp-python (Qwen2.5-Coder-14B Q4_K_M)', version: '0.3.1', license: 'MIT', rationale: 'Executa modelo open-weight local com seed e temperature=0.0.' },
      { layer: 'Métricas', spec: 'scikit-learn', version: '1.5.2', license: 'BSD-3-Clause', rationale: 'Calcula precisão, recall e matriz de confusão determinística.' },
    ],
    cliFlags: [
      { flag: '--dataset', type: 'string', defaultVal: 'datasets/vuln_100.jsonl', description: 'Dataset rotulado (<= 10485760 bytes)' },
      { flag: '--min-precision', type: 'float64', defaultVal: '0.95', description: 'Limiar mínimo de precisão no CI' },
      { flag: '--min-recall', type: 'float64', defaultVal: '0.90', description: 'Limiar mínimo de recall no CI' },
      { flag: '--max-bytes', type: 'int64', defaultVal: '10485760', description: 'Limite máximo do dataset (10 MB)' },
    ],
    schemaId: 'https://sec-eval-harness.local/schemas/metrics.v1.json',
    inputSchema: `{ "$id": "https://sec-eval-harness.local/schemas/input.v1.json", "dataset": "string", "seed": 42, "temperature": 0.0, "maxBytes": 10485760 }`,
    outputSchema: `{ "$id": "https://sec-eval-harness.local/schemas/metrics.v1.json", "precision": "number", "recall": "number", "f1": "number", "p50Ms": "number", "p95Ms": "number", "deterministicMatch": "boolean", "anchor": "dataset:sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "runId": "uuid", "casesEvaluated": "number", "checkpointHash": "sha256" }`,
    inputExample: '{"dataset":"datasets/vuln_100.jsonl","seed":42,"temperature":0.0,"maxBytes":10485760}',
    outputExample:
      '{"precision":0.96,"recall":0.92,"f1":0.94,"p50Ms":410,"p95Ms":920,"deterministicMatch":true,"anchor":"datasets/vuln_100.jsonl:4b21a0","status":"ready"}',
    intermediateStruct: `class EvalPrediction(BaseModel):
    case_id: str
    expected: bool
    predicted: bool
    latency_ms: float`,
    complexity: 'Tempo: O(N * T_inf) linear no total de casos do dataset. Espaço: O(N).',
    cycleHandling: 'Fallback determinístico para baseline regex quando GPU/llama.cpp indisponível, registrando `mode: "regex_fallback"`.',
    motorSteps: [
      '1. Verificar hash SHA-256 e limite <= 10485760 bytes do dataset.',
      '2. Executar inferência com `temperature=0.0` e `seed=42` (ou fallback regex).',
      '3. Computar precisão, recall, F1 e latências p50/p95.',
      '4. Falhar com exit code 1 se precisão < 0.95 ou recall < 0.90.',
    ],
    domainHoles: [
      { index: 1, title: 'Ablação Obrigatória vs Baseline Regex', detail: 'Mede quanto o modelo melhora sobre regex puro para justificar custo computacional.' },
    ],
    ruleCatalog: makeGenericRules('BENCH', [
      ['REGRESSION_BELOW_THRESHOLD', 'Precisão < 0.95 ou Recall < 0.90 na rodada', 'dataset:sha256', 0.0, 'CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N', 'Nenhum', 'Bloquear merge no CI até restaurar métricas'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'Dataset de 100 casos executado duas vezes com seed 42', when: 'Comparar outputs', then: 'Precisão, recall e predições coincidem 100% (`deterministicMatch: true`).' },
    ],
    courtesyRatePolicy: 'Inferência 100% local offline.',
    robotsPolicy: 'Inaplicável: benchmark local.',
    legalGrayZone: 'Zona cinzenta: contaminação de benchmark ou vazamento de código restrito. Mitigação: modelo open-weight local e dataset pinado por SHA-256.',
    calibrationDataset: '100 casos rotulados (50 positivos, 50 negativos) pinados por SHA-256.',
    fpBaseline: 'Precisão >= 0.95 e Recall >= 0.90 obrigatórios.',
    mutationCommand: 'pytest -q',
    packaging: 'Pacote Python + manifest SHA-256 do dataset.',
    runCommand: 'python -m bench.run --dataset datasets/vuln_100.jsonl --min-precision 0.95 --min-recall 0.90',
    fileTree: `sec-eval-harness/
├── bench/run.py
├── bench/scorer.py
├── datasets/vuln_100.jsonl
├── tests/test_bench.py
└── pyproject.toml`,
    persistenceChoice: null,
  },

  devsecops: {
    id: 'devsecops',
    label: 'Produto / DevSecOps Interno',
    keywords: /\b(devsecops|pipeline|ci\/cd|slo|runbook|plataforma interna|dashboard|controle|auditoria)\b/i,
    defaultToolName: 'devsec-gate-service',
    mission:
      'Recebe relatórios SARIF até 10 MB via endpoint /v1/gates, avalia políticas de bloqueio por limiar CVSS e regras ativas em SQLite com migração versionada e devolve decisão PASS/BLOCK em < 300 ms p95.',
    nonObjectives: [
      'Não substitui scanners SAST/SCA originais; apenas aplica policy gate sobre SARIF.',
      'Não aceita CORS `*` com credenciais.',
    ],
    stack: [
      { layer: 'Backend', spec: 'Node.js + Express', version: '22.14.0 / 4.21.2', license: 'MIT', rationale: 'API HTTP REST v1 leve com middlewares tipados.' },
      { layer: 'Banco', spec: 'better-sqlite3', version: '11.8.0', license: 'MIT', rationale: 'Armazena histórico de gates com schema SQL e migração.' },
      { layer: 'Validação', spec: 'zod', version: '3.23.8', license: 'MIT', rationale: 'Rejeita payload inválido antes de tocar no motor de policy.' },
    ],
    cliFlags: [
      { flag: '--port', type: 'int', defaultVal: '3000', description: 'Porta HTTP do serviço' },
      { flag: '--max-bytes', type: 'int', defaultVal: '10485760', description: 'Limite máximo do payload SARIF (10 MB)' },
      { flag: '--db', type: 'string', defaultVal: 'gates.sqlite', description: 'Arquivo SQLite com migrações' },
    ],
    schemaId: 'https://devsec-gate-service.local/schemas/gate.v1.json',
    inputSchema: `{ "$id": "https://devsec-gate-service.local/schemas/input.v1.json", "service": "string", "sarif": "object", "maxCvss": 7.0, "maxBytes": 10485760 }`,
    outputSchema: `{ "$id": "https://devsec-gate-service.local/schemas/gate.v1.json", "gateDecision": "PASS|BLOCK", "blockingCount": "number", "anchor": "sarif:resultIndex", "latencyMs": "number", "dedupKey": "sha256", "status": "ready|backlog" }`,
    stateSchema: `{ "service": "string", "lastRunId": "uuid", "migratedVersion": "number" }`,
    inputExample: '{"service":"billing-api","maxCvss":7.0,"maxBytes":10485760}',
    outputExample:
      '{"gateDecision":"BLOCK","blockingCount":1,"anchor":"sarif:results[0]","latencyMs":42,"dedupKey":"98bc21","status":"ready"}',
    intermediateStruct: `interface GateEvaluation {
  decision: 'PASS' | 'BLOCK';
  blockingFindings: number;
  maxObservedCvss: number;
}`,
    complexity: 'Tempo: O(R) linear nos resultados do SARIF <= 10 MB (< 300 ms p95). Espaço: O(R).',
    cycleHandling: 'Payload > 10 MB rejeitado no parser Express com HTTP 413 antes de parsear JSON.',
    motorSteps: [
      '1. Validar autenticação Bearer token e teto de 10485760 bytes no middleware.',
      '2. Validar schema SARIF com Zod.',
      '3. Avaliar limiar CVSS e deduplicar achados por `SHA-256(service + ruleId + anchor)`.',
      '4. Persistir decisão no SQLite com rollback em erro e retornar PASS/BLOCK.',
    ],
    domainHoles: [
      { index: 1, title: 'Migração Versionada e Rollback', detail: 'Schema SQLite versionado com tabela `schema_migrations` e teste de rollback.' },
    ],
    ruleCatalog: makeGenericRules('GATE', [
      ['CVSS_THRESHOLD_EXCEEDED', 'Achado no SARIF excede `--max-cvss` configurado', 'sarif:results[i]', 7.0, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 'Exceção documentada com data de expiração em allowlist', 'Corrigir vulnerabilidade ou registrar waiver assinado com TTL'],
    ]),
    analysisACs: [
      { id: 'AC-07', given: 'SARIF contendo 1 achado CVSS 8.8 e política `maxCvss: 7.0`', when: 'POST `/v1/gates`', then: 'Retorna HTTP 200 com `gateDecision: "BLOCK"` e `blockingCount: 1`.' },
      { id: 'AC-08', given: 'Payload > 10485760 bytes', when: 'POST `/v1/gates`', then: 'Retorna HTTP 413 antes de alocar JSON em memória.' },
    ],
    courtesyRatePolicy: 'Rate limit de 60 req/min por token de serviço no gateway.',
    robotsPolicy: 'Inaplicável: API interna autenticada.',
    legalGrayZone: 'Zona cinzenta: tokens CI/CD armazenados no serviço. Mitigação: hash SHA-256 de tokens em banco e variáveis apenas via env.',
    calibrationDataset: '100 payloads SARIF (50 BLOCK, 50 PASS) pinados por SHA-256.',
    fpBaseline: 'Precisão 1.00 na avaliação determinística de limiar CVSS.',
    mutationCommand: 'node --test tests/*.test.ts',
    packaging: 'Imagem Node 22 distroless + SQLite volume.',
    runCommand: 'npm run db:migrate && npm start',
    fileTree: `devsec-gate-service/
├── src/server.ts
├── src/db/schema.sql
├── src/routes/v1/gates.ts
├── tests/gates.test.ts
├── docs/RULES.md
└── package.json`,
    persistenceChoice: {
      choice: 'SQLite único via better-sqlite3 v11.8.0 com migrações SQL e rollback',
      rationale: 'Persiste decisões de gate e waivers com zero configuração.',
    },
  },
};
