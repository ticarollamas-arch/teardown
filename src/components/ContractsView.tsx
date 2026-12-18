import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { ANTI_GENERIC_CONTRACT, RECONSTRUCTION_CONTRACT } from '../engines/taxonomy';

export function ContractsView() {
  const [copiedKey, setCopiedKey] = useState<'reconstruction' | 'antigeneric' | null>(null);

  async function copyContract(key: 'reconstruction' | 'antigeneric', title: string, rules: string[]) {
    const text = `${title}\n\n${rules.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback ignored cleanly
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  return (
    <section className="space-y-5">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Contratos Portáteis
        </h1>
        <p className="mt-1 text-xs text-slate-600 max-w-xl">
          Regras de reconstrução e disciplina anti-genérica prontas para copiar.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Contrato de Reconstrução (TEARDOWN)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                14 invariantes pós-demolição · Anexado ao Artefato 2
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                copyContract(
                  'reconstruction',
                  'CONTRATO DE RECONSTRUÇÃO — o código que sair daqui não pode repetir o que foi demolido.',
                  RECONSTRUCTION_CONTRACT
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'reconstruction' ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copiar contrato
                </>
              )}
            </button>
          </div>

          <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed font-mono">
            {RECONSTRUCTION_CONTRACT.map((line) => (
              <li key={line} className="pb-2 border-b border-slate-100 last:border-b-0 last:pb-0">
                {line}
              </li>
            ))}
          </ol>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Contrato Anti-Genérico (FORGE)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                12 regras portáteis de especificação · Aplicado em toda geração
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                copyContract(
                  'antigeneric',
                  'CONTRATO ANTI-GENÉRICO — vale para toda resposta técnica.',
                  ANTI_GENERIC_CONTRACT
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'antigeneric' ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copiar contrato
                </>
              )}
            </button>
          </div>

          <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed font-mono">
            {ANTI_GENERIC_CONTRACT.map((line) => (
              <li key={line} className="pb-2 border-b border-slate-100 last:border-b-0 last:pb-0">
                {line}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
