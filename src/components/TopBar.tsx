import { Download, Menu, X } from 'lucide-react';
import { useState } from 'react';

export type ActiveWorkspace = 'teardown' | 'forge' | 'taxonomy' | 'contracts';

interface TopBarProps {
  activeWorkspace: ActiveWorkspace;
  onSelectWorkspace: (workspace: ActiveWorkspace) => void;
  canExport: boolean;
  onExportMarkdown: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveWorkspace; label: string }> = [
  { id: 'teardown', label: 'Autópsia ZIP' },
  { id: 'forge', label: 'Forja 10/10' },
  { id: 'taxonomy', label: 'Taxonomia G01-G22' },
  { id: 'contracts', label: 'Contratos' },
];

export function TopBar({
  activeWorkspace,
  onSelectWorkspace,
  canExport,
  onExportMarkdown,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function handleSelect(id: ActiveWorkspace) {
    onSelectWorkspace(id);
    setMobileMenuOpen(false);
  }

  return (
    <header className="bg-white border-b border-slate-200 relative z-30">
      <div className="max-w-[1320px] mx-auto px-4 md:px-6 h-14 flex items-center justify-between gap-4 md:gap-8">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleSelect('teardown');
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Teardown &amp; Forge
          </a>
        </div>

        <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const isActive = activeWorkspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-blue-700 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportMarkdown}
            disabled={!canExport}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
              canExport
                ? 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exportar .md</span>
          </button>
        </div>
      </div>

      {/* Mobile hamburger drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Menu mobile"
          className="md:hidden border-t border-slate-200 bg-white px-4 py-2 space-y-1 shadow-sm"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeWorkspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full text-left px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-100 text-slate-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
