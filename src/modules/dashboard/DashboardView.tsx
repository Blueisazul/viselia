import {
  Activity,
  FileSpreadsheet,
  FolderKanban,
  FolderPlus,
  Layers,
  Package,
  Search,
  Tags,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Card, EmptyState, MetricCard } from '../../components/ui/Primitives';
import { Badge } from '../../components/ui/Badge';
import { normalizeTextKey } from '../../engine/normalizer';

export function DashboardView() {
  const { globalData, setActiveModule, setActiveProjectId, loading } = useApp();

  if (loading) {
    return (
      <Card>
        <p style={{ margin: 0, color: 'var(--text-secondary)' }}>Cargando datos locales...</p>
      </Card>
    );
  }

  const projects = globalData?.projects ?? [];
  const reports = globalData?.reports ?? [];
  const products = globalData?.products ?? [];
  const tags = globalData?.tags ?? [];
  const queries = globalData?.queries ?? [];
  const activities = globalData?.activities ?? [];

  const uniqueCategories = new Set(
    products.map((p) => p.category.normalized).filter((c): c is string => Boolean(c)).map(normalizeTextKey)
  ).size;

  const uniqueTags = new Set(tags.map((t) => normalizeTextKey(t.normalized)).filter(Boolean)).size;
  const uniqueObservedQueries = new Set(
    queries.map((q) => normalizeTextKey(q.normalized)).filter(Boolean)
  ).size;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700 }}>Dashboard</h1>
          <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
            Resumen global en tiempo real de todos los datos almacenados localmente en tu dispositivo.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" onClick={() => setActiveModule('projects')}>
            <FolderPlus size={15} />
            Nuevo proyecto
          </button>
          <button type="button" className="btn-primary" onClick={() => setActiveModule('import')}>
            <Upload size={15} />
            Importar informe
          </button>
        </div>
      </div>

      {/* KPI Grid (100% reales de IndexedDB) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '14px',
        }}
      >
        <MetricCard label="Proyectos" value={projects.length} icon={<FolderKanban size={18} />} />
        <MetricCard label="Informes importados" value={reports.length} icon={<FileSpreadsheet size={18} />} />
        <MetricCard label="Productos analizados" value={products.length} icon={<Package size={18} />} />
        <MetricCard label="Categorías identificadas" value={uniqueCategories} icon={<Layers size={18} />} />
        <MetricCard
          label="Etiquetas registradas"
          value={uniqueTags}
          hint={`${tags.length} ocurrencias totales`}
          icon={<Tags size={18} />}
        />
        <MetricCard
          label="Consultas recopiladas"
          value={uniqueObservedQueries}
          hint={`${queries.length} menciones observadas`}
          icon={<Search size={18} />}
        />
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban size={24} />}
          title="Tu espacio de trabajo está vacío"
          description="Crea tu primer proyecto de mercado e importa informes manualmente (Markdown, JSON, CSV o XLSX) para comenzar el análisis local."
          action={
            <button type="button" className="btn-primary" onClick={() => setActiveModule('projects')}>
              <FolderPlus size={15} />
              Crear primer proyecto
            </button>
          }
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
            gap: '16px',
          }}
        >
          {/* Proyectos existentes */}
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>Proyectos existentes</h2>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '5px 10px', fontSize: '12px' }}
                onClick={() => setActiveModule('projects')}
              >
                Gestionar
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {projects.map((proj) => {
                const projReports = reports.filter((r) => r.projectId === proj.id);
                const projProducts = products.filter((p) => p.projectId === proj.id);
                return (
                  <div
                    key={proj.id}
                    style={{
                      padding: '12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '13.5px', color: 'var(--text-primary)' }}>
                        {proj.name}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {projReports.length} informe(s) · {projProducts.length} producto(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '12px', flexShrink: 0 }}
                      onClick={() => {
                        setActiveProjectId(proj.id);
                        setActiveModule(projProducts.length > 0 ? 'tags' : 'import');
                      }}
                    >
                      Abrir
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Actividad reciente */}
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Activity size={16} style={{ color: 'var(--accent-600)' }} />
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>Últimas actividades</h2>
            </div>
            {activities.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
                Aún no hay actividad registrada.
              </p>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {activities.slice(0, 8).map((act) => (
                  <li
                    key={act.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '10px',
                      paddingBottom: '8px',
                      borderBottom: '1px solid var(--border-subtle)',
                      fontSize: '12.5px',
                    }}
                  >
                    <span style={{ color: 'var(--text-primary)' }}>{act.summary}</span>
                    <Badge variant="neutral">
                      {new Date(act.timestamp).toLocaleDateString('es-ES', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
