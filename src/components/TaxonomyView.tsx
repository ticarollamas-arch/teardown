import { useState } from 'react';
import { G_CODES_LIST } from '../engines/taxonomy';

export function TaxonomyView() {
  const [search, setSearch] = useState('');
  const [weightFilter, setWeightFilter] = useState<'all' | '20' | '15' | '5'>('all');

  const filtered = G_CODES_LIST.filter((item) => {
    const matchesWeight = weightFilter === 'all' || String(item.igWeight) === weightFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.id.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q) ||
      item.signature.toLowerCase().includes(q);
    return matchesWeight && matchesQuery;
  });

  return (
    <section className="space-y-5">
      <div className="border-b border-slate-200 pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Taxonomia G01–G22
          </h1>
          <p className="mt-1 text-xs text-slate-600 max-w-xl">
            Pesos de IG, penalidade no SUR e proibições de regressão aplicadas pelo TEARDOWN.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {[
              { id: 'all', label: 'Todos (22)' },
              { id: '20', label: 'Peso 20' },
              { id: '15', label: 'Peso 15' },
              { id: '5', label: 'Peso 5' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setWeightFilter(opt.id as 'all' | '20' | '15' | '5')}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                  weightFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="sr-only" htmlFor="taxonomy-search">
            Filtrar taxonomia
          </label>
          <input
            id="taxonomy-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar código ou assinatura..."
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-md w-60 focus:outline-none focus:border-blue-700"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4 whitespace-nowrap">Código</th>
              <th className="py-3 px-4 whitespace-nowrap">Nome</th>
              <th className="py-3 px-4">Assinatura Forense</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Peso IG</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Penalidade SUR</th>
              <th className="py-3 px-4">Proibição de Regressão</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {filtered.map((g) => (
              <tr key={g.id} className="hover:bg-slate-50/80">
                <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                  {g.id}
                </td>
                <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                  {g.name}
                </td>
                <td className="py-3 px-4 text-slate-700 font-mono">{g.signature}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                  +{g.igWeight}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                  −{g.surPenalty}
                </td>
                <td className="py-3 px-4 text-slate-600">{g.regressionRule}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                  Nenhum código encontrado para os filtros aplicados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
