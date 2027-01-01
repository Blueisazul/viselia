import React, { useState } from 'react';
import {
  DollarSign,
  Download,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tags,
  Upload,
  X,
} from 'lucide-react';
import type { AppModuleId } from '../../types/domain';
import { useApp } from '../../context/AppContext';

const NAV_ITEMS: Array<{ id: AppModuleId; label: string; icon: React.ReactNode }> = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
  { id: 'projects', label: 'Proyectos y Temporal', icon: <FolderKanban size={17} /> },
  { id: 'import', label: 'Importar Datos', icon: <Upload size={17} /> },
  { id: 'quality', label: 'Data Quality', icon: <ShieldAlert size={17} /> },
  { id: 'tags', label: 'Tag Intelligence', icon: <Tags size={17} /> },
  { id: 'queries', label: 'Query Intelligence', icon: <Search size={17} /> },
  { id: 'pricing', label: 'Precios', icon: <DollarSign size={17} /> },
  { id: 'reports', label: 'Informes y Exportación', icon: <Download size={17} /> },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activeModule,
    setActiveModule,
    activeProjectId,
    setActiveProjectId,
    globalData,
    toast,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const projects = globalData?.projects ?? [];

  const handleNav = (id: AppModuleId) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', backgroundColor: 'var(--bg-app)' }}>
      <a href="#main-content" className="skip-link">
        Ir al contenido principal
      </a>

      {/* Sidebar Desktop */}
      <aside
        aria-label="Navegación principal"
        className="hidden lg:flex"
        style={{
          width: '248px',
          flexShrink: 0,
          backgroundColor: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--border-subtle)',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '18px 14px',
          position: 'sticky',
          top: 0,
          height: '100vh',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 8px 18px' }}>
            <img
              src="./logo.png"
              alt="Logo Viselia"
              style={{
                width: '34px',
                height: '34px',
                borderRadius: 'var(--radius-sm)',
                objectFit: 'contain',
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)', lineHeight: 1.2 }}>
                Viselia
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Inteligencia de Mercado</div>
            </div>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            {NAV_ITEMS.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    width: '100%',
                    padding: '9px 11px',
                    borderRadius: 'var(--radius-sm)',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: '13px',
                    fontWeight: active ? 600 : 500,
                    backgroundColor: active ? 'var(--accent-50)' : 'transparent',
                    color: active ? 'var(--accent-700)' : 'var(--text-secondary)',
                    transition: 'background-color 120ms ease, color 120ms ease',
                  }}
                >
                  <span style={{ color: active ? 'var(--accent-600)' : 'var(--text-muted)' }}>{item.icon}</span>
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div
          style={{
            padding: '12px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-subtle)',
            fontSize: '11.5px',
            color: 'var(--text-secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
            <ShieldCheck size={14} style={{ color: 'var(--status-success-text)' }} />
            100% Privado y Local
          </div>
          Tus datos permanecen únicamente en IndexedDB de este navegador. Sin servidores externos.
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(20, 24, 36, 0.45)',
            zIndex: 60,
          }}
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            aria-label="Menú móvil"
            style={{
              width: '264px',
              height: '100%',
              backgroundColor: 'var(--bg-sidebar)',
              padding: '16px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <img
                  src="./logo.png"
                  alt="Logo Viselia"
                  style={{ width: '28px', height: '28px', borderRadius: 'var(--radius-sm)', objectFit: 'contain' }}
                />
                <span style={{ fontWeight: 700, fontSize: '15px' }}>Viselia</span>
              </div>
              <button
                type="button"
                className="btn-secondary"
                aria-label="Cerrar menú"
                style={{ padding: '6px' }}
                onClick={() => setMobileMenuOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            {NAV_ITEMS.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: '13.5px',
                    fontWeight: active ? 600 : 500,
                    backgroundColor: active ? 'var(--accent-50)' : 'transparent',
                    color: active ? 'var(--accent-700)' : 'var(--text-secondary)',
                  }}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top Bar */}
        <header
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderBottom: '1px solid var(--border-subtle)',
            padding: '12px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            position: 'sticky',
            top: 0,
            zIndex: 30,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <button
              type="button"
              className="btn-secondary lg:hidden"
              aria-label="Abrir navegación"
              style={{ padding: '7px 9px' }}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={17} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label
                htmlFor="active-project-selector"
                style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}
              >
                Proyecto activo:
              </label>
              <select
                id="active-project-selector"
                className="input-field"
                style={{ width: 'auto', minWidth: '200px', maxWidth: '300px', padding: '6px 10px' }}
                value={activeProjectId ?? ''}
                onChange={(e) => setActiveProjectId(e.target.value || null)}
                disabled={projects.length === 0}
              >
                {projects.length === 0 ? (
                  <option value="">Sin proyectos creados</option>
                ) : (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setActiveModule('import')}
            >
              <Upload size={15} />
              <span className="hidden sm:inline">Importar datos</span>
            </button>
          </div>
        </header>

        {/* Toast notification */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            style={{
              position: 'fixed',
              bottom: '20px',
              right: '20px',
              zIndex: 70,
              padding: '12px 16px',
              borderRadius: 'var(--radius-sm)',
              boxShadow: 'var(--shadow-md)',
              fontSize: '13px',
              fontWeight: 500,
              border: 'none',
              backgroundColor:
                toast.type === 'success'
                  ? 'var(--status-success-bg)'
                  : toast.type === 'error'
                    ? 'var(--status-danger-bg)'
                    : 'var(--status-info-bg)',
              color:
                toast.type === 'success'
                  ? 'var(--status-success-text)'
                  : toast.type === 'error'
                    ? 'var(--status-danger-text)'
                    : 'var(--status-info-text)',
            }}
          >
            {toast.text}
          </div>
        )}

        <main
          id="main-content"
          style={{
            flex: 1,
            padding: '24px',
            maxWidth: '1360px',
            width: '100%',
            margin: '0 auto',
          }}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
