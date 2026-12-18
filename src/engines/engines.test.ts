import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalibrationZipBuffer } from './calibrationFixtures';
import { analyzeProjectFiles, extractFilesFromZip } from './teardownEngine';
import {
  detectArchetypes,
  generateForgeSpec,
  HARDEN_CALIBRATION_SPEC,
  lintAndReplaceBannedWords,
} from './forgeEngine';

test('TEARDOWN: SecurityScan AI ZIP unpacks and scores as casca (SUR <= 25) with exact file:line anchors', async () => {
  const { buffer } = await buildCalibrationZipBuffer('securityscan-ai');
  const { projectName, files } = await extractFilesFromZip(buffer);
  assert.equal(projectName, 'securityscan-ai');
  assert.ok(files.length >= 6);

  const report = analyzeProjectFiles(projectName, files, 'autopsia');
  assert.ok(report.sur <= 25, `Expected SUR <= 25, got ${report.sur}`);
  assert.equal(report.verdictBand, 'casca');

  const routeRow = report.matrix.find((m) => m.path === 'app/api/scan/route.ts');
  assert.ok(routeRow);
  assert.equal(routeRow.decision, 'REWRITE');
  assert.ok(routeRow.codes.includes('G02'));
  assert.ok(routeRow.codes.includes('G07'));

  const utilsRow = report.matrix.find((m) => m.path === 'lib/utils.ts');
  assert.ok(utilsRow);
  assert.equal(utilsRow.decision, 'DELETE');
  assert.ok(utilsRow.codes.includes('G14'));

  const scoreCardRow = report.matrix.find((m) => m.path === 'components/ScoreCard.tsx');
  assert.ok(scoreCardRow);
  assert.equal(scoreCardRow.decision, 'KEEP');

  assert.ok(report.promiseDiff.some((p) => p.status === 'FALSO'));
  assert.ok(report.promiseDiff.every((p) => p.status === 'FALSO'));
  assert.ok(!report.promiseDiff.some((p) => p.claim === 'SecurityScan AI'));

  assert.ok(report.hardGates.every((g) => g.passed), 'All Module H hard gates should pass');
  assert.ok(report.matrix.every((m) => (m.decision as string).toLowerCase() !== 'refatorar'));
});

test('TEARDOWN: KubeGuard partial skeleton detects real rules + test and scores higher than casca', async () => {
  const { buffer } = await buildCalibrationZipBuffer('kubeguard-partial');
  const { projectName, files } = await extractFilesFromZip(buffer);
  const report = analyzeProjectFiles(projectName, files, 'cirurgico');

  assert.ok(report.sur > 25, `Expected partial skeleton SUR > 25, got ${report.sur}`);
  const rulesRow = report.matrix.find((m) => m.path === 'src/scanner/rules.ts');
  assert.ok(rulesRow);
  assert.equal(rulesRow.decision, 'KEEP');

  const testRow = report.matrix.find((m) => m.path === 'src/scanner/rules.test.ts');
  assert.ok(testRow);
  assert.equal(testRow.decision, 'KEEP');
});

test('FORGE 10/10: recon spec eliminates banned words, avoids invented LLM, and hits 10/10 gates', () => {
  const raw = 'Quero uma plataforma robusta, escalável, moderna e inteligente com IA para achar subdomínio e painel esquecido sem ser bloqueado';
  const lint = lintAndReplaceBannedWords(raw);
  assert.ok(lint.findings.length >= 4);

  const spec = generateForgeSpec({ rawIdea: raw, mode: 'deep' });
  assert.equal(spec.archetypes[0], 'recon');
  assert.equal(spec.scoreEstimate, 10);
  assert.ok(!spec.markdown.includes('Qwen2.5-Coder'), 'Should not invent an LLM for recon CLI');
  assert.ok(spec.subagentPrompts.length === 5);
  assert.ok(spec.hardGates.every((g) => g.passed), 'All FORGE Module G hard gates should pass');
});

test('FORGE + HARDEN 10/10: kube-rbac-diff covers all 10 domain holes, 13 CVSS rules, 12 ACs, and HARDEN inventory', () => {
  const spec = generateForgeSpec({
    rawIdea: 'analisador kube-rbac-diff para manifestos RBAC Kubernetes com ClusterRole aggregationRule e SubjectAccessReview',
    mode: 'standard',
    forcedArchetype: 'iac',
    hardenSource: HARDEN_CALIBRATION_SPEC,
  });

  assert.equal(spec.toolName, 'kube-rbac-diff');
  assert.equal(spec.scoreEstimate, 10);
  assert.equal(spec.domainHoles.length, 10);
  assert.ok(spec.ruleCatalog.length >= 12);
  assert.ok(spec.acceptanceCriteria.length >= 12);
  assert.ok(spec.markdown.includes('RBAC_AGGREGATED_PRIVILEGED'));
  assert.ok(spec.markdown.includes('RBAC_RESOURCENAME_LIST_BYPASS'));
  assert.ok(spec.markdown.includes('effectiveSet'));
  assert.ok(spec.markdown.includes('THREAT_MODEL.md'));
  assert.ok(spec.markdown.includes('RULES.md'));
  assert.ok(!spec.markdown.includes('<= 20 MB'));
  assert.ok(!spec.markdown.includes('escopo fechado com catálogo numerado'), 'Templates must not suffer inline banned-word substitution');
  assert.ok(!spec.markdown.includes('validação estrita de entrada, segredos fora do código'), 'Rule table must not suffer inline banned-word substitution');
  assert.ok(spec.hardenInventory && spec.hardenInventory.length >= 8);
  assert.ok(spec.hardenChanges && spec.hardenChanges.length >= 5);
  assert.ok(spec.hardGates.every((g) => g.passed), 'All 10/10 gates must pass');
});

test('FORGE: routes Go SAST/patch idea to sast+patch without inventing DB or LLM', () => {
  const detected = detectArchetypes('um negócio que acha bug em código Go e já me dá o patch pra mandar');
  assert.ok(detected.includes('sast'));
  assert.ok(detected.includes('patch'));

  const spec = generateForgeSpec({ rawIdea: 'um negócio que acha bug em código Go', forcedArchetype: 'sast' });
  assert.equal(spec.scoreEstimate, 10);
  assert.ok(!spec.markdown.includes('Qwen2.5-Coder'));
  assert.ok(spec.hardGates.every((g) => g.passed));
});
