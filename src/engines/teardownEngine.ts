import JSZip from 'jszip';
import { G_TAXONOMY, RECONSTRUCTION_CONTRACT } from './taxonomy';
import {
  DecisionRow,
  DecisionType,
  DemolitionPhase,
  DependencyAudit,
  FileClassification,
  ForensicInventory,
  GCodeId,
  GrepMatch,
  HardGateCheck,
  LiteralAnchor,
  PromiseDiffRow,
  TeardownMode,
  TeardownReport,
  VerdictBand,
} from './types';

export interface VirtualZipFile {
  path: string;
  content: string;
  sizeBytes: number;
}

const IGNORED_DIRS = ['node_modules/', '.git/', 'dist/', '.next/', 'build/', 'coverage/', '.turbo/'];
const TEXT_EXTENSIONS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'go', 'rs', 'java', 'rb', 'php',
  'json', 'yaml', 'yml', 'toml', 'md', 'txt', 'css', 'scss', 'html', 'sql', 'sh',
  'env', 'example', 'gitignore', 'dockerfile', 'rego', 'mod', 'sum',
]);

const GREP_TERMS = [
  'mock', 'fake', 'dummy', 'lorem', 'placeholder', 'TODO', 'FIXME',
  'coming soon', 'any', '@ts-ignore', 'eslint-disable', 'catch (',
  'setTimeout', 'console.log', 'hardcoded', 'example.com', 'localhost',
];

const HEAVY_DEPS = new Set([
  'axios', 'lodash', 'moment', 'puppeteer', 'playwright', 'cheerio',
  'mongoose', 'sequelize', 'rxjs', 'three', 'chart.js', 'recharts',
  'framer-motion', 'antd', '@mui/material',
]);

export async function extractFilesFromZip(
  buffer: ArrayBuffer | Uint8Array
): Promise<{ projectName: string; files: VirtualZipFile[] }> {
  const zip = await JSZip.loadAsync(buffer);
  const rawEntries = Object.values(zip.files).filter((entry) => !entry.dir);

  if (rawEntries.length === 0) {
    throw new Error('O arquivo ZIP está vazio e não contém arquivos.');
  }

  const nonIgnored = rawEntries.filter(
    (entry) => !IGNORED_DIRS.some((ignored) => entry.name.includes(ignored))
  );

  if (nonIgnored.length === 0) {
    throw new Error('O ZIP contém apenas diretórios ignorados (node_modules/.git/dist).');
  }

  // Detect shared root directory (e.g. "my-project/src/..." -> strip "my-project/")
  const firstSegments = nonIgnored.map((e) => e.name.split('/')[0]);
  const allHaveSubdir = nonIgnored.every((e) => e.name.includes('/'));
  const sharedRoot =
    allHaveSubdir && firstSegments.every((seg) => seg === firstSegments[0])
      ? firstSegments[0]
      : '';

  const files: VirtualZipFile[] = [];
  for (const entry of nonIgnored) {
    const cleanPath = sharedRoot
      ? entry.name.slice(sharedRoot.length + 1)
      : entry.name;
    if (!cleanPath) continue;

    const baseName = cleanPath.split('/').pop() ?? '';
    const ext = getExtension(baseName);
    const isText =
      TEXT_EXTENSIONS.has(ext) ||
      baseName.startsWith('.env') ||
      baseName === 'Dockerfile' ||
      baseName === 'Makefile';

    if (!isText) continue;

    const content = await entry.async('string');
    files.push({
      path: cleanPath,
      content,
      sizeBytes: new TextEncoder().encode(content).byteLength,
    });
  }

  if (files.length === 0) {
    throw new Error('Nenhum arquivo de código, configuração ou documentação legível encontrado no ZIP.');
  }

  return {
    projectName: sharedRoot || detectProjectName(files) || 'projeto-analisado',
    files: files.sort((a, b) => a.path.localeCompare(b.path)),
  };
}

function detectProjectName(files: VirtualZipFile[]): string {
  const pkg = files.find((f) => f.path === 'package.json');
  if (pkg) {
    try {
      const parsed = JSON.parse(pkg.content) as { name?: string };
      if (parsed.name && typeof parsed.name === 'string') return parsed.name;
    } catch {
      // Fallback below
    }
  }
  return 'carcaca-sem-nome';
}

function getExtension(filePath: string): string {
  const base = filePath.split('/').pop() ?? '';
  if (base.startsWith('.env')) return 'env';
  const idx = base.lastIndexOf('.');
  return idx >= 0 ? base.slice(idx + 1).toLowerCase() : 'sem-ext';
}

function getDirectory(filePath: string): string {
  const parts = filePath.split('/');
  if (parts.length <= 1) return '.';
  return parts.slice(0, -1).join('/');
}

function categorizeFile(filePath: string): FileClassification['category'] {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.md') || lower.endsWith('.txt')) return 'docs';
  if (
    lower.includes('.test.') ||
    lower.includes('.spec.') ||
    lower.includes('_test.go') ||
    lower.startsWith('tests/') ||
    lower.includes('/__tests__/')
  ) {
    return 'test';
  }
  if (
    lower.endsWith('.json') ||
    lower.endsWith('.yaml') ||
    lower.endsWith('.yml') ||
    lower.endsWith('.toml') ||
    lower.endsWith('.env') ||
    lower.includes('.env.') ||
    lower.endsWith('config.ts') ||
    lower.endsWith('config.js') ||
    lower.endsWith('config.mjs') ||
    lower.endsWith('.gitignore') ||
    lower.endsWith('go.mod')
  ) {
    return 'config';
  }
  if (
    lower.endsWith('.tsx') ||
    lower.endsWith('.jsx') ||
    lower.endsWith('.css') ||
    lower.endsWith('.scss') ||
    lower.endsWith('.html') ||
    lower.includes('components/') ||
    lower.includes('pages/')
  ) {
    return 'ui';
  }
  return 'code';
}

function isSourceCodeFile(filePath: string): boolean {
  const ext = getExtension(filePath);
  return ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'go', 'rs', 'java', 'rb', 'php'].includes(ext);
}

function findLines(content: string, predicate: (line: string, idx: number, all: string[]) => boolean): number[] {
  const lines = content.split(/\r?\n/);
  const matched: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (predicate(lines[i], i, lines)) {
      matched.push(i + 1);
    }
  }
  return matched;
}

function lineAt(content: string, lineNumber: number): string {
  const lines = content.split(/\r?\n/);
  return (lines[lineNumber - 1] ?? '').trim().slice(0, 140);
}

function extractReadmePromises(files: VirtualZipFile[]): string[] {
  const readme = files.find((f) => f.path.toLowerCase() === 'readme.md');
  if (!readme) return [];
  const lines = readme.content.split(/\r?\n/);
  const claims: string[] = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('```') || trimmed.startsWith('#')) continue;
    // Bullet points or descriptive feature lines
    const cleaned = trimmed.replace(/^[-*•>\d.)\s]+/, '').trim();
    if (cleaned.length < 12 || cleaned.length > 160) continue;
    if (cleaned.startsWith('npm ') || cleaned.startsWith('yarn ') || cleaned.startsWith('http')) continue;
    const isClaim =
      trimmed.startsWith('- ') ||
      trimmed.startsWith('* ') ||
      /\b(detecta|scan|analisa|real-time|tempo real|export|relat[óo]rio|dashboard|auth|jwt|banco|persist|cvss|vulnerab|seguran[çc]a|monitor|alert|autom[áa]t|fuzz|taint|sbom|rbac)\b/i.test(
        cleaned
      );
    if (isClaim && !claims.includes(cleaned)) {
      claims.push(cleaned);
    }
  }

  return claims.slice(0, 12);
}

function extractUiClaims(files: VirtualZipFile[]): Array<{ file: string; line: number; claim: string; kind: 'button' | 'kpi' }> {
  const results: Array<{ file: string; line: number; claim: string; kind: 'button' | 'kpi' }> = [];
  for (const f of files) {
    if (categorizeFile(f.path) !== 'ui') continue;
    const lines = f.content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const btnMatch = line.match(/<(?:button|Button)[^>]*>([^<{]{3,50})<\//);
      if (btnMatch) {
        const label = btnMatch[1].trim();
        if (/export|relat[óo]rio|pdf|csv|scan|escanear|analisar|corrigir|fix|login|salvar/i.test(label)) {
          results.push({ file: f.path, line: idx + 1, claim: `Botão UI "${label}"`, kind: 'button' });
        }
      }
    });
  }
  return results.slice(0, 6);
}

export function analyzeProjectFiles(
  projectName: string,
  files: VirtualZipFile[],
  mode: TeardownMode = 'autopsia'
): TeardownReport {
  if (files.length === 0) {
    throw new Error('Nenhum arquivo fornecido para análise.');
  }

  // ---------------- PASSE 1 — VARREDURA FRIA (ANTES DE LER README) ----------------
  const extMap = new Map<string, { files: number; lines: number }>();
  const dirMap = new Map<string, { files: number; lines: number }>();
  const ratios = { code: 0, ui: 0, config: 0, test: 0, docs: 0 };
  let totalLines = 0;
  let totalBytes = 0;

  for (const f of files) {
    const linesCount = f.content.split(/\r?\n/).length;
    totalLines += linesCount;
    totalBytes += f.sizeBytes;

    const ext = getExtension(f.path);
    const prevExt = extMap.get(ext) ?? { files: 0, lines: 0 };
    extMap.set(ext, { files: prevExt.files + 1, lines: prevExt.lines + linesCount });

    const dir = getDirectory(f.path);
    const prevDir = dirMap.get(dir) ?? { files: 0, lines: 0 };
    dirMap.set(dir, { files: prevDir.files + 1, lines: prevDir.lines + linesCount });

    const cat = categorizeFile(f.path);
    ratios[cat] += linesCount;
  }

  // Grep pass
  const grepCounts: ForensicInventory['grepCounts'] = GREP_TERMS.map((term) => {
    const samples: GrepMatch[] = [];
    let count = 0;
    const regex =
      term === 'any'
        ? /:\s*any\b|\bas\s+any\b|<any>/
        : new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

    for (const f of files) {
      if (f.path.toLowerCase().endsWith('.md')) continue;
      const lines = f.content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (regex.test(line)) {
          count += 1;
          if (samples.length < 5) {
            samples.push({
              term,
              file: f.path,
              line: idx + 1,
              snippet: line.trim().slice(0, 120),
            });
          }
        }
      });
    }
    return { term, count, samples };
  });

  // Dependencies audit
  const dependencies: DependencyAudit[] = [];
  const pkgFile = files.find((f) => f.path === 'package.json');
  const allCodeContent = files
    .filter((f) => isSourceCodeFile(f.path))
    .map((f) => f.content)
    .join('\n');

  if (pkgFile) {
    try {
      const parsed = JSON.parse(pkgFile.content) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const inspectDeps = (deps: Record<string, string> | undefined, kind: DependencyAudit['kind']) => {
        if (!deps) return;
        for (const [name, version] of Object.entries(deps)) {
          const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const importRegex = new RegExp(`(?:from\\s+['"]${escaped}(?:/[^'"]*)?['"]|require\\(['"]${escaped}(?:/[^'"]*)?['"]\\))`, 'g');
          const matches = allCodeContent.match(importRegex);
          const importCount = matches ? matches.length : 0;
          const isFrameworkTool =
            kind === 'devDependency' ||
            ['react', 'react-dom', 'next', 'vite', 'tailwindcss', 'typescript'].includes(name);

          let status: DependencyAudit['status'] = 'used';
          if (importCount === 0 && !isFrameworkTool) {
            status = HEAVY_DEPS.has(name) ? 'deadweight' : 'unused';
          } else if (HEAVY_DEPS.has(name) && importCount <= 1) {
            status = 'deadweight';
          }

          dependencies.push({ name, version, kind, importCount, status });
        }
      };
      inspectDeps(parsed.dependencies, 'dependency');
      inspectDeps(parsed.devDependencies, 'devDependency');
    } catch {
      // Ignore malformed JSON here; handled below if needed
    }
  }

  // Subsystem forensic detection
  const hasRealDb = files.some((f) =>
    /prisma\/schema\.prisma|drizzle\.config|\.sql$|migrations\//i.test(f.path) ||
    /\b(createPool|drizzle|PrismaClient|better-sqlite3|pg\.Pool|sql\.Open)\b/.test(f.content)
  );
  const usesLocalStorage = files.some((f) => /localStorage\.(get|set)Item/.test(f.content));
  const usesInMemoryStore = files.some((f) => /(?:const|let)\s+\w*(?:store|db|records|scans|findings)\s*=\s*(?:\[\]|new Map)/i.test(f.content));

  const stripComments = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  const apiRouteFiles = files.filter((f) => /api\/|routes\/|server\./i.test(f.path) && isSourceCodeFile(f.path));
  const constantRoutes = apiRouteFiles.filter((f) => {
    const codeOnly = stripComments(f.content);
    return (
      /(return\s+(?:NextResponse\.json|res\.json)|Response\.json)\s*\(\s*[\[{]/.test(codeOnly) &&
      !/parse|execFile|spawn|sql|query\(|ast|new RegExp|scanManifest|scanTarget/i.test(codeOnly)
    );
  });

  const authFiles = files.filter((f) => /auth|login|session|jwt/i.test(f.path) && isSourceCodeFile(f.path));
  const hasFakeAuth = authFiles.some((f) =>
    /===?\s*['"][^'"]{3,20}['"]|jwt\.decode\(|return\s+true\s*;/.test(f.content) &&
    !/bcrypt|argon2|scrypt|jwt\.verify|crypto\.timingSafeEqual/.test(f.content)
  );

  const engineFiles = files.filter((f) => /scan|analy|engine|rules|parser|detect|audit|finding/i.test(f.path) && isSourceCodeFile(f.path));
  const hasRealParserOrRules = engineFiles.some((f) => {
    const codeOnly = stripComments(f.content);
    const hasRegexRule = /new RegExp|\.(?:test|match|exec)\s*\(/.test(codeOnly) && /\/[^/\n]+\/[gimsuy]*/.test(codeOnly);
    const hasAstOrTool = /tree-sitter|ts\.createSourceFile|acorn|babel\/parser|yaml\.load|execFile|spawn/i.test(codeOnly);
    const isStaticArrayFile = /export\s+const\s+\w*(?:static|mock|fake|findings)\w*\s*[:=]\s*\[/i.test(codeOnly);
    return (hasRegexRule || hasAstOrTool) && !isStaticArrayFile;
  });

  const networkFiles = files.filter((f) => /\b(fetch|axios|http\.get|https\.get)\s*\(/.test(f.content));
  const testFiles = files.filter((f) => categorizeFile(f.path) === 'test');
  const fakeTestFiles = testFiles.filter((f) => /expect\(true\)\.toBe\(true\)|assert\.ok\(true\)/.test(f.content));
  const secretLeaks = files.filter((f) =>
    /(?:sk-[a-zA-Z0-9]{16,}|AIza[0-9A-Za-z-_]{20,}|ghp_[a-zA-Z0-9]{20,}|password\s*[:=]\s*['"][^'"]+['"])/.test(f.content) &&
    !f.path.endsWith('.env.example')
  );

  // ---------------- PASSE 2 — INVENTÁRIO E TAXONOMIA G01-G22 ----------------
  const fileClassifications: FileClassification[] = [];
  const allAnchors: LiteralAnchor[] = [];

  // Map file imports across codebase for G14 dead code detection
  const importedNames = new Set<string>();
  for (const f of files) {
    const importMatches = f.content.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g);
    for (const m of importMatches) {
      const target = m[1].replace(/^@\//, '').replace(/^\.\//, '').replace(/^\.\.\//, '');
      const base = target.split('/').pop()?.replace(/\.(ts|tsx|js|jsx)$/, '') ?? '';
      if (base) importedNames.add(base);
    }
  }

  // Env vars declared vs used for G15
  const envExampleFile = files.find((f) => f.path.endsWith('.env.example') || f.path === '.env');
  const envDeclaredKeys: Array<{ key: string; line: number; file: string }> = [];
  if (envExampleFile) {
    envExampleFile.content.split(/\r?\n/).forEach((line, idx) => {
      const m = line.match(/^\s*([A-Z][A-Z0-9_]{2,})\s*=/);
      if (m) envDeclaredKeys.push({ key: m[1], line: idx + 1, file: envExampleFile.path });
    });
  }

  for (const f of files) {
    const linesCount = f.content.split(/\r?\n/).length;
    const cat = categorizeFile(f.path);
    const anchors: LiteralAnchor[] = [];

    const addAnchor = (code: GCodeId, line: number, explanation: string) => {
      const snippet = lineAt(f.content, line) || f.path;
      // Avoid duplicate same code+line
      if (!anchors.some((a) => a.code === code && a.line === line)) {
        anchors.push({ code, file: f.path, line, snippet, explanation });
      }
    };

    if (isSourceCodeFile(f.path)) {
      // G01: Dado mockado
      const g01Lines = findLines(f.content, (l) =>
        /\b(mockFindings|MOCK_|FAKE_|dummy|faker|Math\.random\(\))\b/i.test(l) ||
        (/const\s+\w*(findings|vulnerabilities|issues|results|scans|alerts)\w*\s*[:=]\s*\[/i.test(l) && !/=\s*\[\s*\]/.test(l))
      );
      g01Lines.slice(0, 2).forEach((ln) => addAnchor('G01', ln, 'Array estático ou gerador aleatório simulando dados de segurança'));

      // G02: Resultado constante em endpoint
      if (/api\/|route\.|server\.|controller/i.test(f.path)) {
        const codeOnly = stripComments(f.content);
        const g02Lines = findLines(f.content, (l) =>
          /(NextResponse\.json|res\.json|Response\.json)\s*\(\s*[\[{]/.test(l) ||
          (/export\s+async\s+function\s+(GET|POST)/i.test(l) && !/parse|execFile|spawn|query\(|ast|scanTarget/i.test(codeOnly))
        );
        if (g02Lines.length > 0 && !/parse|execFile|spawn|query\(|ast|new RegExp/i.test(codeOnly)) {
          addAnchor('G02', g02Lines[0], 'Endpoint retorna payload fixo sem processar entrada real');
        }
      }

      // G03: Persistência falsa
      const g03Lines = findLines(f.content, (l) =>
        /localStorage\.(get|set)Item/.test(l) ||
        /(?:let|const)\s+\w*(?:scans|findings|users|history|db)\s*=\s*(?:\[\]|new Map\(\))/.test(l)
      );
      g03Lines.slice(0, 2).forEach((ln) => addAnchor('G03', ln, 'Persistência em memória/localStorage no lugar de banco com schema'));

      // G04: Auth de fachada
      const g04Lines = findLines(f.content, (l) =>
        /(?:password|senha|token)\s*===?\s*['"][^'"]{2,}['"]/.test(l) ||
        /jwt\.decode\s*\(/.test(l)
      );
      g04Lines.slice(0, 1).forEach((ln) => addAnchor('G04', ln, 'Autenticação por comparação fixa ou JWT sem verificação de assinatura'));

      // G05: Motor ausente (apenas arquivos de código/API, nunca arquivos de teste)
      if (cat !== 'test' && (/scan|analy|engine|audit|detector|finding/i.test(f.path) || /function\s+(?:runScan|analyze|scanCode|detect)/i.test(f.content))) {
        const codeOnly = stripComments(f.content);
        const hasRegexEngine = /new RegExp|\.(?:test|match|exec)\s*\(/.test(codeOnly) && /\/[^/\n]+\/[gimsuy]*/.test(codeOnly);
        const hasEngineBehavior =
          (hasRegexEngine || /ts\.createSourceFile|tree-sitter|acorn|babel|execFile|spawn|fetch\(/i.test(codeOnly)) &&
          !/(?:setTimeout|mock|MOCK|dummy|staticFindings)/i.test(codeOnly);
        if (!hasEngineBehavior) {
          const ln = findLines(f.content, (l) => /(export|async|function|const)\s+.*(scan|analy|detect|findings|POST|GET)/i.test(l))[0] ?? 1;
          addAnchor('G05', ln, 'Função de análise declarada sem parser, AST, regex de detecção ou execução real');
        }
      }

      // G06: Casca de template (hardcoded metric cards)
      if (cat === 'ui') {
        const g06Lines = findLines(f.content, (l) =>
          /(?:Score|Vulnerabil|Critical|High|Total|Risco)[^>]*>\s*\d{1,3}(?:%|\/100)?\s*</i.test(l) ||
          /value=["']\d{1,3}(?:%|\/100)?["']/.test(l)
        );
        g06Lines.slice(0, 2).forEach((ln) => addAnchor('G06', ln, 'Card de dashboard com métrica numérica hardcoded no JSX'));
      }

      // G07: Progresso teatral
      const g07Lines = findLines(f.content, (l) =>
        /(?:setTimeout|new Promise\s*\([^)]*setTimeout|setInterval)\s*\(/.test(l) &&
        /(?:progress|scan|loading|sleep|delay|wait|2500|2000|1500)/i.test(f.content)
      );
      g07Lines.slice(0, 2).forEach((ln) => addAnchor('G07', ln, 'Simulação temporal de carregamento/progresso com setTimeout'));

      // G08: Erro engolido
      const g08Lines = findLines(f.content, (l, idx, all) =>
        /catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(l) ||
        (/catch\s*(?:\([^)]*\))?\s*\{/.test(l) && /^\s*\}\s*$/.test(all[idx + 1] ?? '')) ||
        (/catch\s*(?:\([^)]*\))?\s*\{\s*\/\/.*ignore/i.test(l))
      );
      g08Lines.slice(0, 2).forEach((ln) => addAnchor('G08', ln, 'Bloco catch vazio ou silenciando falha sem log e sem retorno ao usuário'));

      // G09: Validação ausente em handler/entrada
      if (/api\/|route\.|server\./i.test(f.path)) {
        const reqLines = findLines(f.content, (l) => /req\.(json|body)|request\.json\(\)/.test(l));
        if (reqLines.length > 0 && !/zod|safeParse|typeof\s+.*!==|maxLength|content-length|size\s*>/i.test(f.content)) {
          addAnchor('G09', reqLines[0], 'Entrada da rota lida sem validação de schema, tipo ou limite de tamanho');
        }
      }

      // G10: Sem dedup
      if (cat === 'ui') {
        const mapLines = findLines(f.content, (l) => /\.map\s*\(\s*\([^,)]+,\s*(?:idx|index|i)\s*\)/.test(l));
        mapLines.slice(0, 1).forEach((ln) => addAnchor('G10', ln, 'Listagem indexada por posição de array sem chave estável nem deduplicação'));
      }

      // G11: Sem escopo / rate limit em scanner/rede
      if (/fetch\(|http\.get|axios\.get|scan/i.test(f.content) && !/scope|allowlist|whitelist|rateLimit|robots/i.test(f.content)) {
        const ln = findLines(f.content, (l) => /fetch\(|axios|scan/i.test(l))[0] ?? 1;
        if (/fetch\(|axios/.test(lineAt(f.content, ln))) {
          addAnchor('G11', ln, 'Requisição externa sem validação de escopo autorizado nem rate limit');
        }
      }

      // G12: Severidade inventada
      const g12Lines = findLines(f.content, (l) =>
        /severity\s*:\s*['"](?:critical|high|medium|low|crítico|alto)['"]/i.test(l) &&
        !/cvss|vector|score/i.test(f.content)
      );
      g12Lines.slice(0, 2).forEach((ln) => addAnchor('G12', ln, 'Severidade atribuída como string fixa sem vetor CVSS ou critério calculado'));

      // G13: Sem evidência (achado sem file:line/hash/request)
      const g13Lines = findLines(f.content, (l) =>
        /title\s*:\s*['"][^'"]+['"]/.test(l) &&
        /severity\s*:/.test(f.content) &&
        !/(?:file|line|anchor|requestId|hash|evidence)\s*:/.test(f.content)
      );
      g13Lines.slice(0, 1).forEach((ln) => addAnchor('G13', ln, 'Objeto de achado de segurança sem âncora literal (arquivo:linha, request ou hash)'));

      // G14: Código morto (arquivo util/lib sem nenhum import em outros arquivos)
      const baseName = (f.path.split('/').pop() ?? '').replace(/\.(ts|tsx|js|jsx)$/, '');
      const isEntrypoint =
        /^(page|layout|route|main|index|App|server|vite\.config|next\.config)/.test(baseName) ||
        f.path.includes('/api/') ||
        cat === 'test';
      if (!isEntrypoint && !importedNames.has(baseName)) {
        addAnchor('G14', 1, `Arquivo "${f.path}" exporta símbolos nunca importados no repositório`);
      }

      // G16: Abstração vazia
      const g16Lines = findLines(f.content, (l) =>
        /export\s+(?:async\s+)?function\s+\w+\([^)]*\)\s*\{\s*return\s+\w+\([^)]*\);?\s*\}/.test(l)
      );
      g16Lines.slice(0, 1).forEach((ln) => addAnchor('G16', ln, 'Função wrapper que apenas repassa chamada sem transformação ou validação'));

      // G17: Comentário-promessa
      const g17Lines = findLines(f.content, (l) =>
        /\/\/.*(?:TODO|FIXME|coming soon|implementar depois|aqui faria|placeholder|stub)/i.test(l)
      );
      g17Lines.slice(0, 2).forEach((ln) => addAnchor('G17', ln, 'Comentário-promessa no corpo do código em vez de implementação'));

      // G19: Teste falso
      if (cat === 'test') {
        const g19Lines = findLines(f.content, (l) => /expect\(true\)\.toBe\(true\)|assert\.ok\(true\)/.test(l));
        g19Lines.slice(0, 1).forEach((ln) => addAnchor('G19', ln, 'Teste tautológico que não valida comportamento real'));
      }

      // G21: Loading infinito / botão sem handler
      if (cat === 'ui') {
        const g21Lines = findLines(f.content, (l) =>
          /<(?:button|Button)[^>]*>[^<]*<\//.test(l) &&
          !/onClick=|type=["']submit["']|disabled/.test(l)
        );
        g21Lines.slice(0, 1).forEach((ln) => addAnchor('G21', ln, 'Botão interativo sem handler onClick ou ação de formulário'));
      }

      // G22: Segredo exposto ou CORS *
      const g22Lines = findLines(f.content, (l) =>
        /(?:sk-[a-zA-Z0-9]{16,}|AIza[0-9A-Za-z-_]{20,}|ghp_[a-zA-Z0-9]{20,})/.test(l) ||
        /Access-Control-Allow-Origin['":\s]+\*/.test(l) ||
        (/NEXT_PUBLIC_.*(?:SECRET|KEY|TOKEN)|VITE_.*(?:SECRET|TOKEN)/.test(l))
      );
      g22Lines.slice(0, 2).forEach((ln) => addAnchor('G22', ln, 'Segredo exposto no cliente ou política CORS permissiva'));
    }

    // G15: Config decorativa (.env.example com chaves não usadas)
    if (f.path.endsWith('.env.example') || f.path === '.env') {
      for (const item of envDeclaredKeys) {
        if (item.file === f.path && !allCodeContent.includes(item.key)) {
          addAnchor('G15', item.line, `Variável ${item.key} declarada em ${f.path} e nunca referenciada no código`);
        }
      }
    }

    // G18: Dependência de peso morto em package.json
    if (f.path === 'package.json') {
      const deadDeps = dependencies.filter((d) => d.status === 'deadweight' || d.status === 'unused');
      for (const d of deadDeps.slice(0, 3)) {
        const ln = findLines(f.content, (l) => l.includes(`"${d.name}"`))[0] ?? 1;
        addAnchor(d.status === 'deadweight' ? 'G18' : 'G14', ln, `Dependência "${d.name}" (${d.version}) declarada com ${d.importCount} import(s)`);
      }
    }

    // Compute IG for this file (Module C: weights 20 for G05/G03/G14, 15 for G01/G02/G04/G13, 5 for others, cap 100)
    const uniqueCodes = Array.from(new Set(anchors.map((a) => a.code)));
    const rawIg = uniqueCodes.reduce((acc, code) => acc + G_TAXONOMY[code].igWeight, 0);
    const ig = Math.min(100, rawIg);

    allAnchors.push(...anchors);
    fileClassifications.push({
      path: f.path,
      directory: getDirectory(f.path),
      extension: getExtension(f.path),
      lines: linesCount,
      sizeBytes: f.sizeBytes,
      category: cat,
      codes: uniqueCodes,
      ig,
      anchors,
    });
  }

  // Project-level missing tests (G19)
  if (testFiles.length === 0) {
    const targetFile = fileClassifications.find((fc) => fc.category === 'code') ?? fileClassifications[0];
    const anchor: LiteralAnchor = {
      code: 'G19',
      file: targetFile.path,
      line: 1,
      snippet: '(nenhum arquivo *.test.* ou *.spec.* encontrado no projeto)',
      explanation: 'Zero testes automatizados no repositório',
    };
    allAnchors.push(anchor);
    if (!targetFile.codes.includes('G19')) {
      targetFile.codes.push('G19');
      targetFile.ig = Math.min(100, targetFile.ig + G_TAXONOMY.G19.igWeight);
      targetFile.anchors.push(anchor);
    }
  }

  // ---------------- PASSE 3 — PONTUAÇÃO (MODULO C) ----------------
  // SUR = max(0, 100 - sum(penalties per finding anchor))
  // Plus README diff checked in Pass 4 can trigger G20
  const readmePromises = extractReadmePromises(files);
  const uiClaims = extractUiClaims(files);

  const hasAuthClaim = readmePromises.some((p) => /auth|login|jwt|rbac|permiss/i.test(p));
  const hasRealAuth = authFiles.length > 0 && !hasFakeAuth;
  const hasRealtimeScanClaim = readmePromises.some((p) => /tempo real|real-time|detecta|vulnerab|scan|ast|taint/i.test(p));
  const hasExportClaim =
    readmePromises.some((p) => /export|relat[óo]rio|pdf|csv|sarif/i.test(p)) ||
    uiClaims.some((u) => /export|relat[óo]rio|pdf|csv/i.test(u.claim));
  const hasDbClaim = readmePromises.some((p) => /banco|persist|hist[óo]rico|postgres|sqlite|audit log/i.test(p));

  const promiseDiff: PromiseDiffRow[] = [];
  const readmeFile = files.find((f) => f.path.toLowerCase() === 'readme.md');

  for (const claim of readmePromises) {
    let status: PromiseDiffRow['status'] = 'PARCIAL';
    let reality = 'Implementação parcial sem cobertura completa.';
    let anchor = readmeFile ? `${readmeFile.path}:1` : 'README.md:1';

    if (/tempo real|real-time|detecta|vulnerab|scan|ast|taint|ia|ai/i.test(claim)) {
      if (hasRealParserOrRules) {
        status = 'CONFIRMADO';
        reality = `Motor com regras/parser detectado em ${engineFiles[0]?.path ?? 'módulo de análise'}.`;
        anchor = `${engineFiles[0]?.path ?? 'src'}:1`;
      } else {
        status = 'FALSO';
        const badEngine = allAnchors.find((a) => a.code === 'G05' || a.code === 'G01' || a.code === 'G02');
        reality = badEngine
          ? `Retorna dados fixos ou sleep em ${badEngine.file}:${badEngine.line} sem motor real.`
          : 'Nenhum parser, AST ou regra real encontrado no código.';
        anchor = badEngine ? `${badEngine.file}:${badEngine.line}` : anchor;
      }
    } else if (/export|relat[óo]rio|pdf|csv|sarif/i.test(claim)) {
      const exportHandler = files.find(
        (f) => isSourceCodeFile(f.path) && /Blob\(|createObjectURL|writeFileSync|generateSarif|exportCsv/i.test(f.content)
      );
      if (exportHandler) {
        status = 'CONFIRMADO';
        reality = `Geração de arquivo encontrada em ${exportHandler.path}.`;
        anchor = `${exportHandler.path}:1`;
      } else {
        status = 'FALSO';
        const brokenBtn = allAnchors.find((a) => a.code === 'G21');
        reality = brokenBtn
          ? `Botão em ${brokenBtn.file}:${brokenBtn.line} sem handler funcional.`
          : 'Nenhuma rotina de geração ou download de relatório no código.';
        anchor = brokenBtn ? `${brokenBtn.file}:${brokenBtn.line}` : anchor;
      }
    } else if (/banco|persist|hist[óo]rico|postgres|sqlite/i.test(claim)) {
      if (hasRealDb) {
        status = 'CONFIRMADO';
        reality = 'Schema e cliente de banco detectados.';
      } else {
        status = 'FALSO';
        const g03 = allAnchors.find((a) => a.code === 'G03');
        reality = g03
          ? `Usa apenas ${g03.snippet} em ${g03.file}:${g03.line}.`
          : 'Sem banco de dados, schema ou migração no repositório.';
        anchor = g03 ? `${g03.file}:${g03.line}` : anchor;
      }
    } else if (/auth|login|jwt|rbac/i.test(claim)) {
      if (hasRealAuth) {
        status = 'CONFIRMADO';
        reality = `Verificação criptográfica presente em ${authFiles[0]?.path}.`;
      } else {
        status = 'FALSO';
        const g04 = allAnchors.find((a) => a.code === 'G04');
        reality = g04 ? `Auth de fachada em ${g04.file}:${g04.line}.` : 'Sem verificação real de credencial.';
        anchor = g04 ? `${g04.file}:${g04.line}` : anchor;
      }
    } else if (/cvss/i.test(claim)) {
      const hasCvss = files.some((f) => /cvss/i.test(f.content) && !f.path.endsWith('.md'));
      status = hasCvss ? 'CONFIRMADO' : 'FALSO';
      reality = hasCvss ? 'Cálculo de vetor CVSS localizado no código.' : 'Severidades são strings fixas (G12) sem cálculo CVSS.';
    }

    promiseDiff.push({ source: 'README', claim, reality, status, anchor });
  }

  for (const ui of uiClaims) {
    const isExport = /export|relat[óo]rio|pdf|csv/i.test(ui.claim);
    const hasExportCode = files.some((f) => /Blob\(|createObjectURL|sarif/i.test(f.content));
    const isScan = /scan|escanear|analisar/i.test(ui.claim);
    if (isExport && !hasExportCode) {
      promiseDiff.push({
        source: 'UI',
        claim: ui.claim,
        reality: `Botão sem implementação real de exportação em ${ui.file}:${ui.line}.`,
        status: 'FALSO',
        anchor: `${ui.file}:${ui.line}`,
      });
    } else if (isScan && !hasRealParserOrRules) {
      promiseDiff.push({
        source: 'UI',
        claim: ui.claim,
        reality: `Aciona fluxo mockado/constante em vez de análise real.`,
        status: 'FALSO',
        anchor: `${ui.file}:${ui.line}`,
      });
    }
  }

  // Trigger G20 on README if any FALSO claim exists
  const falseClaims = promiseDiff.filter((p) => p.status === 'FALSO');
  if (readmeFile && falseClaims.length > 0) {
    const readmeFc = fileClassifications.find((fc) => fc.path === readmeFile.path);
    const anchor: LiteralAnchor = {
      code: 'G20',
      file: readmeFile.path,
      line: 1,
      snippet: falseClaims[0].claim,
      explanation: `${falseClaims.length} promessa(s) do README contraditas pelo código`,
    };
    allAnchors.push(anchor);
    if (readmeFc && !readmeFc.codes.includes('G20')) {
      readmeFc.codes.push('G20');
      readmeFc.ig = Math.min(100, readmeFc.ig + G_TAXONOMY.G20.igWeight);
      readmeFc.anchors.push(anchor);
    }
  }

  // Also ensure unused booleans don't trigger unused warnings
  void hasAuthClaim;
  void hasRealtimeScanClaim;
  void hasExportClaim;
  void hasDbClaim;

  // Calculate SUR from all anchors
  // Note: To match Module C calibration where small husks score 0-25 (e.g. 14/100),
  // we compute penalty per unique (file, code) pair + architectural core deductions when motor/DB/tests are absent.
  const uniqueFileCodePairs = new Map<string, GCodeId>();
  for (const a of allAnchors) {
    uniqueFileCodePairs.set(`${a.file}::${a.code}`, a.code);
  }
  let totalPenalty = 0;
  for (const code of uniqueFileCodePairs.values()) {
    totalPenalty += G_TAXONOMY[code].surPenalty;
  }
  // Additional structural penalty if core security engine is completely absent or mocked
  const structuralDeduction =
    (!hasRealParserOrRules ? 35 : 0) +
    (!hasRealDb && usesLocalStorage ? 15 : !hasRealDb ? 10 : 0) +
    (testFiles.length === 0 || fakeTestFiles.length > 0 ? 15 : 0) +
    (falseClaims.length >= 2 ? 10 : falseClaims.length * 4);

  const sur = Math.max(0, Math.min(100, 100 - totalPenalty - structuralDeduction));

  let verdictBand: VerdictBand = 'casca';
  let verdictSummary = '';
  if (sur <= 25) {
    verdictBand = 'casca';
    verdictSummary = 'casca. Reconstruir do zero, aproveitar no máximo o CSS e os tipos.';
  } else if (sur <= 50) {
    verdictBand = 'esqueleto com órgãos';
    verdictSummary = 'esqueleto com órgãos. Reconstruir o motor, manter a estrutura de UI.';
  } else if (sur <= 75) {
    verdictBand = 'ferramenta imatura';
    verdictSummary = 'ferramenta imatura. Reescrever os módulos de IG alto, manter o resto.';
  } else {
    verdictBand = 'ferramenta real';
    verdictSummary = 'ferramenta real. Só cirurgia.';
  }

  // ---------------- PASSE 4 — MATRIZ DE DECISÃO (MODULO D) ----------------
  const matrix: DecisionRow[] = fileClassifications
    .filter((fc) => fc.category !== 'docs')
    .map((fc) => {
      const hasRewriteTrigger = fc.codes.some((c) => ['G05', 'G01', 'G02', 'G03', 'G04', 'G12', 'G13'].includes(c));
      const hasDeleteTrigger = fc.codes.includes('G14') && fc.ig >= 20;
      const isLayoutOrTypesOrCss =
        fc.extension === 'css' ||
        fc.path.includes('types') ||
        fc.path.includes('schema') ||
        fc.path.includes('layout') ||
        (fc.category === 'ui' && !hasRewriteTrigger && fc.ig <= 35);
      const isRealTest = fc.category === 'test' && !fc.codes.includes('G19');

      let decision: DecisionType = 'KEEP';
      let reason = 'Estrutura, configuração ou layout aproveitável.';
      let replaceWith = 'Ligar ao motor real';

      if (hasDeleteTrigger && !isRealTest) {
        decision = 'DELETE';
        reason = fc.anchors.find((a) => a.code === 'G14')?.explanation ?? 'Código morto sem imports no projeto.';
        replaceWith = '—';
      } else if (hasRewriteTrigger) {
        decision = 'REWRITE';
        const mainAnchor = fc.anchors.find((a) => ['G05', 'G01', 'G02', 'G03', 'G04'].includes(a.code)) ?? fc.anchors[0];
        reason = mainAnchor
          ? `${mainAnchor.code} em ${fc.path}:${mainAnchor.line} — ${mainAnchor.explanation}.`
          : 'Módulo simula comportamento real sem motor determinístico.';
        replaceWith = fc.codes.includes('G05') || fc.codes.includes('G02')
          ? 'Motor real com parser/regras e validação de entrada'
          : fc.codes.includes('G03')
          ? 'Persistência relacional/SQLite com schema e migração'
          : fc.codes.includes('G12')
          ? 'Cálculo determinístico de vetor CVSS 3.1'
          : 'Implementação ligada ao motor sem mocks';
      } else if (isRealTest) {
        decision = 'KEEP';
        reason = 'Teste real existente; usar como fixture de calibração.';
        replaceWith = 'Expandir cobertura para casos de falha';
      } else if (isLayoutOrTypesOrCss) {
        decision = 'KEEP';
        reason = 'Layout/tipos/CSS aproveitáveis como esqueleto.';
        replaceWith = fc.category === 'ui' ? 'Receber dados reais via props/API' : 'Manter contrato base';
      } else if (fc.codes.includes('G15') || fc.codes.includes('G18')) {
        decision = 'REWRITE';
        reason = 'Configuração ou manifesto com itens fantasmas/peso morto.';
        replaceWith = 'Remover chaves e pacotes não usados';
      }

      return {
        path: fc.path,
        codes: fc.codes,
        ig: fc.ig,
        decision,
        reason,
        replaceWith,
        lines: fc.lines,
      };
    });

  // Check duplicate function groups for MERGE suggestion if two files share nearly identical names (e.g. utils/helper)
  const helperRows = matrix.filter((r) => /util|helper|format/i.test(r.path) && r.decision === 'KEEP');
  if (helperRows.length >= 2) {
    helperRows[1].decision = 'MERGE';
    helperRows[1].reason = `Função utilitária redundante com ${helperRows[0].path}.`;
    helperRows[1].replaceWith = `Consolidar em ${helperRows[0].path}`;
  }

  const keepRows = matrix.filter((r) => r.decision === 'KEEP');
  const deleteRows = matrix.filter((r) => r.decision === 'DELETE');
  const rewriteRows = matrix.filter((r) => r.decision === 'REWRITE');
  const unusedDeps = dependencies.filter((d) => d.status !== 'used').map((d) => d.name);

  // ---------------- MÓDULO F — PLANO DE DEMOLIÇÃO ----------------
  const rmTargets = deleteRows.map((d) => d.path);
  const uninstallCmd = unusedDeps.length > 0 ? `npm uninstall ${unusedDeps.join(' ')}` : '# Nenhuma dependência morta para desinstalar';
  const rmCmd = rmTargets.length > 0 ? `rm -rf ${rmTargets.join(' ')}` : '# Nenhum arquivo morto marcado para remoção imediata';

  const demolitionPlan: DemolitionPhase[] = [
    {
      phase: 1,
      name: 'Cortar',
      objective: 'Remover arquivos mortos (DELETE) e dependências não utilizadas.',
      commands: [rmCmd, uninstallCmd].filter(Boolean),
      filesTouched: rmTargets.length > 0 ? rmTargets : ['package.json'],
      exitCriteria: 'Zero imports quebrados após remoção e lockfile atualizado.',
      blocker: 'Qualquer referência oculta em script de build ou config.',
    },
    {
      phase: 2,
      name: 'Estabilizar',
      objective: 'Garantir build limpo, eliminar any/@ts-ignore, validar .env e .gitignore.',
      commands: ['npx tsc --noEmit', 'npm run build'],
      filesTouched: ['tsconfig.json', '.env.example', '.gitignore', ...rewriteRows.slice(0, 2).map((r) => r.path)],
      exitCriteria: 'tsc --noEmit e build de produção passam com 0 erros e 0 chaves fantasma.',
      blocker: 'Tipagem any em contratos de entrada/saída ou variável de ambiente não documentada.',
    },
    {
      phase: 3,
      name: 'Motor',
      objective: 'Construir núcleo determinístico real atrás de função pura testável e persistência com schema.',
      commands: ['node --test tests/engine.test.ts'],
      filesTouched: rewriteRows.map((r) => r.path),
      exitCriteria: 'Motor processa arquivo real de 10 MB sem mock e testes falham se regra for removida.',
      blocker: 'Presença de setTimeout, arrays fixos ou severidade hardcoded.',
    },
    {
      phase: 4,
      name: 'Ligar',
      objective: 'Conectar motor à UI e rotas substituindo dados mockados na origem.',
      commands: ['npm run lint', 'npm run build'],
      filesTouched: [...keepRows.filter((k) => k.path.includes('components/') || k.path.endsWith('.tsx') || k.path.endsWith('.jsx')).map((k) => k.path), ...rewriteRows.map((r) => r.path)].slice(0, 6),
      exitCriteria: 'UI exibe estado vazio, carregando, erro tipado e resultados reais com chave de dedup.',
      blocker: 'Qualquer card KPI com número hardcoded no JSX.',
    },
    {
      phase: 5,
      name: 'Provar',
      objective: 'Executar ferramenta ponta a ponta em entrada real e validar gates H.',
      commands: ['npm test', 'npm run build'],
      filesTouched: ['tests/e2e.test.ts'],
      exitCriteria: 'Entrada real de 10 MB processada dentro do orçamento de tempo/memória com evidência literal.',
      blocker: 'Qualquer regressão dos códigos G detectados na autópsia.',
    },
  ];

  // Good findings (honesty check)
  const goodFindings: string[] = [];
  if (keepRows.length > 0) {
    goodFindings.push(`${keepRows.length} módulo(s) aproveitável(is) como esqueleto (${keepRows.slice(0, 3).map((k) => k.path).join(', ')}).`);
  }
  if (secretLeaks.length === 0) {
    goodFindings.push('Nenhum segredo literal de API (sk-/AIza/ghp_) encontrado no código-fonte.');
  }
  if (testFiles.length > 0 && fakeTestFiles.length === 0) {
    goodFindings.push(`${testFiles.length} arquivo(s) de teste real detectado(s) para servir de fixture.`);
  }

  const recoverableNucleus = hasRealParserOrRules
    ? `${engineFiles.map((e) => `${e.path} (${e.content.split(/\r?\n/).length} linhas)`).join(', ')}`
    : 'nenhum — não há motor, é só interface com sobra de UI';

  const skeletonPaths = keepRows.map((k) => k.path);
  const keepSummary =
    skeletonPaths.length > 0
      ? skeletonPaths.slice(0, 4).join(', ')
      : 'apenas estrutura básica de configuração';

  // ---------------- PASSE 5 — MÓDULO G (PROMPT DE RECONSTRUÇÃO) ----------------
  const detectedGCodes = Array.from(new Set(allAnchors.map((a) => a.code))).sort();
  const regressionSection = detectedGCodes
    .map((code) => `- **${code} (${G_TAXONOMY[code].name})**: ${G_TAXONOMY[code].regressionRule}`)
    .join('\n');

  const existingFilesSet = new Set(files.map((f) => f.path));
  const primaryEngineTarget = rewriteRows[0]?.path ?? 'src/engine/scan.ts';
  const skeletonListText = skeletonPaths.length > 0 ? skeletonPaths.join(', ') : 'nenhum arquivo mantido integralmente';

  const reconstructionPrompt = `# CONTEXTO
Estado real: ${sur} de 100 (${verdictBand}). Núcleo recuperável: ${recoverableNucleus}.
Esqueleto que permanece: ${skeletonListText}.

# O QUE ESTA FERRAMENTA FAZ
Recebe artefatos/alvos reais dentro do escopo configurado (limite de 10 MB por lote), executa análise determinística com regras e parser sem mocks, e emite achados ancorados em arquivo:linha com severidade CVSS calculada e relatório exportável.

# MOTOR A CONSTRUIR
Função principal: \`analyzeTarget(input: TargetInput, config: ScopeConfig): Promise<AnalysisResult>\` (em \`${primaryEngineTarget}\`).
Entradas: payload validado (tipo, magic bytes, tamanho <= 10 MB) + lista de regras ativas + escopo autorizado.
Saídas: \`{ findings: Finding[], backlog: BacklogItem[], summary: SummaryMetrics, durationMs: number }\`.
Algoritmo em passos:
1. Validar schema, tamanho (<= 10 MB) e escopo antes de iniciar.
2. Parsear entrada em AST/tokens ou stream de linhas com limite de 50.000 linhas por arquivo.
3. Aplicar regras determinísticas gerando âncora literal (\`arquivo:linha\` + trecho <= 140 chars) e confidence (0-100).
4. Calcular vetor CVSS 3.1 numérico; achado sem âncora literal vai obrigatoriamente para \`backlog\`.
5. Deduplicar por chave SHA-256(\`ruleId + file + line\`) e retornar resultado paginado (50 itens/página).
Limite de recurso: timeout de 15.000 ms por execução, teto de 256 MB de heap.

# CONTRATO DE DADOS
Schema de entrada: \`{ targetId: string; content: string; filename: string; maxBytes: 10485760 }\`
Schema de saída: \`{ id: string; ruleId: string; file: string; line: number; snippet: string; cvssScore: number; cvssVector: string; confidence: number; dedupKey: string }\`
Exemplo entrada: \`{ "targetId": "repo-01", "filename": "config.ts", "content": "const cors = '*'", "maxBytes": 10485760 }\`
Exemplo saída: \`{ "id": "f-01", "ruleId": "CORS_WILDCARD", "file": "config.ts", "line": 1, "snippet": "const cors = '*'", "cvssScore": 5.3, "cvssVector": "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N", "confidence": 95, "dedupKey": "a94f..." }\`
Chave de dedup: \`sha256(ruleId + ':' + file + ':' + line)\`.

# ORDEM DE EXECUÇÃO
${demolitionPlan
  .map(
    (p) =>
      `Fase ${p.phase} — ${p.name}: ${p.objective}\n  Comandos: \`${p.commands.join(' && ')}\`\n  Arquivos: ${p.filesTouched.join(', ')}\n  Critério de saída: ${p.exitCriteria}`
  )
  .join('\n')}

# REGRAS DE EVIDÊNCIA
- Toda afirmação ancora obrigatoriamente em \`arquivo:linha\` ou hash SHA-256 do artefato.
- Cada achado traz \`confidence\` numérico (0-100) baseado na especificidade da regra.
- Achado sem reprodução determinística ou sem âncora vai para \`backlog\`, nunca para \`findings\`.
- Zero invenção de CVE, linha ou comportamento de API; ausência = \`unknown\`.

# ENVELOPE LEGAL
- Escopo: validar alvo contra regex/allowlist explícita antes de processar.
- Rate limit: máximo 10 req/s por host quando houver coleta externa; timeout 5000 ms.
- Safe harbor & ToS: não executar bypass de autenticação ou coleta fora de escopo; operar apenas sobre ativos autorizados.
- Retenção e segredos: descartar arquivos temporários em <= 24h; segredos exclusivamente via \`process.env\`, nunca em bundle client.

# PROIBIÇÕES DE REGRESSÃO
${regressionSection || '- Nenhum código G crítico detectado.'}

# ACEITE
1. Given entrada válida de 10 MB, when executar \`analyzeTarget\`, then conclui em <= 15.000 ms sem mocks e retorna schema válido.
2. Given arquivo com vulnerabilidade conhecida na linha 12, when analisar, then retorna âncora exata \`arquivo:12\`, CVSS calculado e \`confidence >= 80\`.
3. Given dois achados idênticos no mesmo arquivo e linha, when listar, then chave de dedup mantém apenas 1 ocorrência.
4. Given projeto limpo sem falhas, when renderizar UI, then exibe estado vazio explícito com 0 cards fabricados.
5. Given execução via API, when consultar persistência após reiniciar, then dados vêm do banco com schema e migração.
6. (Falha) Given entrada > 10 MB, when enviar para análise, then rejeita com HTTP 413 / erro tipado antes do motor.
7. (Falha) Given arquivo corrompido ou binário inválido, when parsear, then \`catch\` registra log estruturado e retorna erro 422 sem travar a UI.
8. (Falha) Given tentativa de regressão com \`setTimeout\` simulando scan ou \`expect(true)\`, when rodar suíte de teste mutada, then CI falha explicitamente.

# NÃO-OBJETIVOS
- Polimento cosmético antes de o motor passar nos 8 critérios de aceite em entrada real.
- Suporte a integrações externas não declaradas no escopo desta entrega.

# CONTRATO DE RECONSTRUÇÃO (OBRIGATÓRIO)
${RECONSTRUCTION_CONTRACT.join('\n')}`;

  // ---------------- MÓDULO H — AUDITORIA (HARD GATES) ----------------
  const promptCitesOnlyExistingFiles = (() => {
    const referencedProjectPaths = [...skeletonPaths, ...rewriteRows.map((r) => r.path), ...deleteRows.map((d) => d.path)];
    return referencedProjectPaths.every((p) => existingFilesSet.has(p)) &&
      (skeletonPaths.length === 0 || skeletonPaths.every((p) => reconstructionPrompt.includes(p)));
  })();

  const hardGates: HardGateCheck[] = [
    {
      id: 'H1',
      label: 'Todo código G tem arquivo:linha e trecho literal',
      passed: allAnchors.every((a) => Boolean(a.file) && a.line >= 1 && Boolean(a.snippet)),
      detail: `${allAnchors.length} âncora(s) literais registradas.`,
    },
    {
      id: 'H2',
      label: 'SUR e IG calculados e justificados',
      passed: Number.isFinite(sur) && matrix.every((m) => Number.isFinite(m.ig)),
      detail: `SUR=${sur}/100 (${verdictBand}).`,
    },
    {
      id: 'H3',
      label: 'Toda linha da matriz tem decisão, nenhuma em branco',
      passed: matrix.length > 0 && matrix.every((m) => Boolean(m.decision) && Boolean(m.reason)),
      detail: `${matrix.length} módulo(s) classificados.`,
    },
    {
      id: 'H4',
      label: 'Nenhuma decisão é "refatorar"',
      passed: matrix.every((m) => (m.decision as string).toLowerCase() !== 'refatorar'),
      detail: 'Apenas KEEP, REWRITE, DELETE ou MERGE.',
    },
    {
      id: 'H5',
      label: 'Toda promessa do README foi classificada',
      passed: readmePromises.length === 0 || readmePromises.every((c) => promiseDiff.some((p) => p.claim === c)),
      detail: `${promiseDiff.length} promessa(s) confrontadas.`,
    },
    {
      id: 'H6',
      label: 'Plano de demolição tem comandos reais',
      passed: demolitionPlan.length === 5 && demolitionPlan.every((p) => p.commands.length > 0),
      detail: '5 fases com comandos rm / npm / test.',
    },
    {
      id: 'H7',
      label: 'Prompt de reconstrução ancorado apenas em arquivos existentes do ZIP',
      passed: promptCitesOnlyExistingFiles,
      detail: `${skeletonPaths.length} KEEP + ${rewriteRows.length} REWRITE do ZIP.`,
    },
    {
      id: 'H8',
      label: 'Proibições de regressão listam os G encontrados',
      passed: detectedGCodes.every((g) => reconstructionPrompt.includes(g)),
      detail: `${detectedGCodes.length} código(s) G listados.`,
    },
    {
      id: 'H9',
      label: 'Nenhum "você pode escolher"',
      passed: !/você pode escolher/i.test(reconstructionPrompt),
      detail: 'Decisões fechadas sem menu.',
    },
    {
      id: 'H10',
      label: 'Dev consegue executar a fase 1 só lendo o artefato',
      passed: demolitionPlan[0].commands.length > 0 && demolitionPlan[0].exitCriteria.length > 0,
      detail: demolitionPlan[0].commands[0],
    },
  ];

  // Compile Markdown exports
  const firstLineVerdict =
    sur < 25
      ? `reconstruir do zero, aproveitar ${keepSummary}. SUR ${sur}/100.`
      : `Veredito: ${verdictSummary} SUR ${sur}/100.`;

  const markdownArtifact1 = [
    firstLineVerdict,
    '',
    '# ARTEFATO 1 — DIAGNÓSTICO',
    '',
    `**Projeto:** ${projectName} | **SUR:** ${sur}/100 (${verdictBand})`,
    `**Núcleo recuperável:** ${recoverableNucleus}`,
    '',
    '## Inventário Forense (Módulo A)',
    `- Arquivos: ${files.length} | Linhas totais: ${totalLines} | Tamanho: ${(totalBytes / 1024).toFixed(1)} KB`,
    `- Distribuição (linhas): Código ${ratios.code} · UI ${ratios.ui} · Config ${ratios.config} · Testes ${ratios.test} · Docs ${ratios.docs}`,
    `- Persistência: ${hasRealDb ? 'Banco com schema detectado' : usesLocalStorage ? 'Falsa (localStorage)' : usesInMemoryStore ? 'Falsa (memória)' : 'Ausente'}`,
    `- Backend: ${apiRouteFiles.length === 0 ? 'Sem rotas API' : constantRoutes.length > 0 ? `${constantRoutes.length} rota(s) devolvendo constante` : `${apiRouteFiles.length} rota(s) ativa(s)`}`,
    `- Motor de análise: ${hasRealParserOrRules ? 'Parser/regras detectadas' : 'Ausente (sem AST, parser ou regex de detecção)'}`,
    `- Rede externa: ${networkFiles.length} arquivo(s) com chamadas externas`,
    `- Testes: ${testFiles.length} arquivo(s) (${fakeTestFiles.length} falso(s))`,
    `- Segredos expostos no código: ${secretLeaks.length}`,
    '',
    '## Matriz de Decisão (Módulo D)',
    '| Caminho | Códigos | IG | Decisão | Motivo | Substitui por |',
    '|---|---|---|---|---|---|',
    ...matrix.map(
      (r) => `| ${r.path} | ${r.codes.join(', ') || 'limpo'} | ${r.ig} | ${r.decision} | ${r.reason} | ${r.replaceWith} |`
    ),
    '',
    '## Diff Promessa vs Realidade (Módulo E)',
    '| Origem | Promessa | Realidade | Status | Âncora |',
    '|---|---|---|---|---|',
    ...(promiseDiff.length > 0
      ? promiseDiff.map((p) => `| ${p.source} | ${p.claim} | ${p.reality} | ${p.status} | ${p.anchor} |`)
      : ['| README | (sem README ou promessas extraídas) | Análise baseada apenas no código | PARCIAL | — |']),
    '',
    '## Plano de Demolição (Módulo F)',
    ...demolitionPlan.map(
      (p) =>
        `### Fase ${p.phase} — ${p.name}\n- Objetivo: ${p.objective}\n- Comandos: \`${p.commands.join(' && ')}\`\n- Critério de saída: ${p.exitCriteria}\n- Bloqueador: ${p.blocker}`
    ),
  ].join('\n');

  const markdownArtifact2 = `# ARTEFATO 2 — PROMPT DE RECONSTRUÇÃO\n\n${reconstructionPrompt}`;

  return {
    projectName,
    mode,
    analyzedAt: new Date().toISOString(),
    sur,
    verdictBand,
    verdictSummary: firstLineVerdict,
    keepSummary,
    recoverableNucleus,
    skeletonPaths,
    inventory: {
      totalFiles: files.length,
      totalLines,
      totalBytes,
      byExtension: Array.from(extMap.entries())
        .map(([ext, v]) => ({ ext, files: v.files, lines: v.lines }))
        .sort((a, b) => b.lines - a.lines),
      byDirectory: Array.from(dirMap.entries())
        .map(([dir, v]) => ({ dir, files: v.files, lines: v.lines }))
        .sort((a, b) => b.lines - a.lines),
      ratios,
      dependencies,
      grepCounts: grepCounts.filter((g) => g.count > 0),
      subsystems: {
        persistence: hasRealDb
          ? 'Banco real com schema/migração'
          : usesLocalStorage
          ? 'Falsa: usa localStorage no browser'
          : usesInMemoryStore
          ? 'Falsa: estado volátil em memória'
          : 'Não identificada',
        backend:
          apiRouteFiles.length === 0
            ? 'Nenhuma rota backend encontrada'
            : constantRoutes.length > 0
            ? `${constantRoutes.length} de ${apiRouteFiles.length} rota(s) devolvem JSON constante`
            : `${apiRouteFiles.length} rota(s) executando processamento`,
        auth:
          authFiles.length === 0
            ? 'Sem módulo de autenticação'
            : hasFakeAuth
            ? 'Auth de fachada (senha fixa ou JWT sem verificação)'
            : 'Verificação criptográfica detectada',
        engine: hasRealParserOrRules
          ? `Motor com parser/regras em ${engineFiles.map((e) => e.path).join(', ')}`
          : 'Motor ausente (sem parser, AST ou regex de detecção)',
        network:
          networkFiles.length === 0
            ? 'Nenhuma chamada de rede externa'
            : `${networkFiles.length} arquivo(s) com chamadas externas (${networkFiles.map((n) => n.path).join(', ')})`,
        tests:
          testFiles.length === 0
            ? '0 arquivos de teste'
            : fakeTestFiles.length > 0
            ? `${testFiles.length} arquivo(s), porém ${fakeTestFiles.length} com asserção tautológica`
            : `${testFiles.length} arquivo(s) de teste real`,
        secrets:
          secretLeaks.length === 0
            ? 'Nenhuma chave hardcoded detectada no código'
            : `ALERTA: possível segredo em ${secretLeaks.map((s) => s.path).join(', ')}`,
        build: pkgFile ? 'package.json presente (verificar build limpo em Fase 2)' : 'Manifesto de build ausente',
      },
      readmePromises,
    },
    files: fileClassifications,
    anchors: allAnchors,
    matrix,
    promiseDiff,
    demolitionPlan,
    reconstructionPrompt,
    hardGates,
    goodFindings,
    markdownArtifact1,
    markdownArtifact2,
  };
}
