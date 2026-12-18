import JSZip from 'jszip';

export interface CalibrationFixtureMeta {
  id: 'securityscan-ai' | 'kubeguard-partial';
  label: string;
  description: string;
  expectedBand: string;
}

export const CALIBRATION_FIXTURES: CalibrationFixtureMeta[] = [
  {
    id: 'securityscan-ai',
    label: 'SecurityScan AI (Carcaça Next.js)',
    description: 'Dashboard com setTimeout de 2,5s, array fixo, severidade hardcoded, botão sem handler e axios sem uso.',
    expectedBand: 'SUR <= 25 (Casca)',
  },
  {
    id: 'kubeguard-partial',
    label: 'KubeGuard Audit (Esqueleto Parcial)',
    description: 'Possui parser YAML/regex real + teste unitário real, mas persiste em localStorage e rota /api retorna constante.',
    expectedBand: 'SUR 26-50 (Esqueleto)',
  },
];

export async function buildCalibrationZipBuffer(
  fixtureId: CalibrationFixtureMeta['id']
): Promise<{ filename: string; buffer: Uint8Array }> {
  const zip = new JSZip();

  if (fixtureId === 'securityscan-ai') {
    const root = zip.folder('securityscan-ai')!;

    root.file(
      'package.json',
      JSON.stringify(
        {
          name: 'securityscan-ai',
          version: '0.1.0',
          private: true,
          scripts: {
            dev: 'next dev',
            build: 'next build',
          },
          dependencies: {
            next: '15.1.0',
            react: '19.0.0',
            'react-dom': '19.0.0',
            axios: '1.7.9',
            lodash: '4.17.21',
          },
        },
        null,
        2
      )
    );

    root.file(
      '.env.example',
      `OPENAI_API_KEY=sk-placeholder
WEBHOOK_SIGNING_SECRET=change-me
PHANTOM_SCANNER_TOKEN=unused-value
`
    );

    root.file(
      'README.md',
      `# SecurityScan AI

Plataforma inteligente de análise de segurança em tempo real com IA.

- Detecta vulnerabilidades em tempo real usando motor avançado de AST
- Exporta relatório completo em PDF e SARIF com um clique
- Calcula severidade CVSS automaticamente
- Armazena histórico completo em banco de dados auditável
`
    );

    root.file(
      'app/api/scan/route.ts',
      `import { NextResponse } from 'next/server';
import { staticFindings } from '../../../lib/findings';

export async function POST(req: Request) {
  const body = await req.json();
  // TODO: implementar parser real aqui depois
  await new Promise((resolve) => setTimeout(resolve, 2500));
  return NextResponse.json({
    target: body?.url ?? 'localhost',
    score: 84,
    findings: staticFindings,
  });
}
`
    );

    root.file(
      'lib/findings.ts',
      `export interface FindingItem {
  id: string;
  title: string;
  severity: string;
  description: string;
}

export const staticFindings: FindingItem[] = [
  {
    id: '1',
    title: 'Cross-Site Scripting Refletido',
    severity: 'critical',
    description: 'Possível XSS na camada de entrada.',
  },
  {
    id: '2',
    title: 'Cabeçalho CSP Ausente',
    severity: 'high',
    description: 'Política de segurança não configurada.',
  },
  {
    id: '3',
    title: 'Exposição de Versão do Servidor',
    severity: 'medium',
    description: 'Header Server exposto.',
  },
];
`
    );

    root.file(
      'components/ScoreCard.tsx',
      `import React from 'react';

interface ScoreCardProps {
  score: number;
  label: string;
}

export function ScoreCard({ score, label }: ScoreCardProps) {
  return (
    <div className="rounded-lg border p-4 bg-white">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-3xl font-bold">{score}</p>
      <button className="mt-3 px-3 py-1.5 border rounded text-xs">
        Exportar relatório
      </button>
    </div>
  );
}
`
    );

    root.file(
      'app/page.tsx',
      `'use client';
import React, { useState } from 'react';
import { ScoreCard } from '../components/ScoreCard';

export default function DashboardPage() {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<Array<{ title: string; severity: string }>>([]);

  async function handleScan() {
    setLoading(true);
    try {
      const res = await fetch('/api/scan', { method: 'POST', body: JSON.stringify({ url: 'https://example.com' }) });
      const data = await res.json();
      localStorage.setItem('last_scan', JSON.stringify(data));
      setItems(data.findings ?? []);
    } catch {}
    setLoading(false);
  }

  return (
    <main className="p-8">
      <h1>SecurityScan AI</h1>
      <ScoreCard score={84} label="Score de Segurança" />
      <button onClick={handleScan}>{loading ? 'Escaneando...' : 'Escanear'}</button>
      <ul>
        {items.map((item, idx) => (
          <li key={idx}>{item.title} - {item.severity}</li>
        ))}
      </ul>
    </main>
  );
}
`
    );

    root.file(
      'lib/utils.ts',
      `export function unusedFormatter(input: any): string {
  return String(input).trim();
}
`
    );

    const buffer = await zip.generateAsync({ type: 'uint8array' });
    return { filename: 'securityscan-ai.zip', buffer };
  }

  // Fixture 2: KubeGuard Partial
  const root = zip.folder('kubeguard-audit')!;
  root.file(
    'package.json',
    JSON.stringify(
      {
        name: 'kubeguard-audit',
        version: '0.4.2',
        scripts: {
          test: 'node --test src/scanner/rules.test.ts',
          build: 'tsc --noEmit',
        },
        dependencies: {
          react: '19.0.0',
          'react-dom': '19.0.0',
          'js-yaml': '4.1.0',
        },
      },
      null,
      2
    )
  );

  root.file(
    'README.md',
    `# KubeGuard Audit

Auditor de manifestos Kubernetes para detecção de privilégios perigosos.

- Detecta containers privilegiados e hostPath em manifestos YAML
- Exporta relatório SARIF assinado
- Persiste histórico de auditorias em banco PostgreSQL
`
  );

  root.file(
    'src/scanner/rules.ts',
    `export interface K8sFinding {
  ruleId: string;
  file: string;
  line: number;
  snippet: string;
  cvssScore: number;
}

const PRIVILEGED_REGEX = /privileged:\\s*true/;
const HOSTPATH_REGEX = /hostPath:/;

export function scanManifestLines(file: string, content: string): K8sFinding[] {
  const lines = content.split(/\\r?\\n/);
  const out: K8sFinding[] = [];
  lines.forEach((line, idx) => {
    if (PRIVILEGED_REGEX.test(line)) {
      out.push({
        ruleId: 'K8S_PRIVILEGED_CONTAINER',
        file,
        line: idx + 1,
        snippet: line.trim(),
        cvssScore: 8.8,
      });
    }
    if (HOSTPATH_REGEX.test(line)) {
      out.push({
        ruleId: 'K8S_HOSTPATH_MOUNT',
        file,
        line: idx + 1,
        snippet: line.trim(),
        cvssScore: 7.4,
      });
    }
  });
  return out;
}
`
  );

  root.file(
    'src/scanner/rules.test.ts',
    `import test from 'node:test';
import assert from 'node:assert/strict';
import { scanManifestLines } from './rules';

test('detects privileged container with exact line anchor', () => {
  const yaml = 'spec:\\n  securityContext:\\n    privileged: true';
  const findings = scanManifestLines('pod.yaml', yaml);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 3);
  assert.equal(findings[0].ruleId, 'K8S_PRIVILEGED_CONTAINER');
});
`
  );

  root.file(
    'src/api/history.ts',
    `export async function getAuditHistory() {
  return [{ id: 'demo-1', cluster: 'prod-us', critical: 2 }];
}
`
  );

  root.file(
    'src/storage/localStore.ts',
    `export function saveAuditRun(payload: unknown) {
  localStorage.setItem('kubeguard_runs', JSON.stringify(payload));
}
`
  );

  root.file(
    'src/components/FindingsTable.tsx',
    `import React from 'react';
import type { K8sFinding } from '../scanner/rules';

export function FindingsTable({ items }: { items: K8sFinding[] }) {
  return (
    <table>
      <tbody>
        {items.map((f) => (
          <tr key={\`\${f.ruleId}-\${f.file}-\${f.line}\`}>
            <td>{f.ruleId}</td>
            <td>{f.file}:{f.line}</td>
            <td>{f.cvssScore}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
`
  );

  const buffer = await zip.generateAsync({ type: 'uint8array' });
  return { filename: 'kubeguard-audit.zip', buffer };
}
