import React, { useMemo, useState } from 'react';
import { Calendar, Edit3, FolderKanban, FolderPlus, GitCompare, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Card, ConfirmDialog, EmptyState } from '../../components/ui/Primitives';
import { Badge } from '../../components/ui/Badge';
import type { Project } from '../../types/domain';
import { compareReportsTemporally } from '../../engine/temporalComparison';

export function ProjectsView() {
  const {
    globalData,
    projectData,
    activeProjectId,
    setActiveProjectId,
    setActiveModule,
    createProject,
    updateProject,
    removeProject,
    removeReport,
  } = useApp();

  const [name, setName] = useState('');
  const [marketScope, setMarketScope] = useState('');
  const [description, setDescription] = useState('');
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'project' | 'report'; id: string; label: string } | null>(null);

  // Comparación temporal entre dos informes del proyecto activo
  const [reportAId, setReportAId] = useState('');
  const [reportBId, setReportBId] = useState('');

  const projects = globalData?.projects ?? [];
  const activeReports = projectData?.reports ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingProject) {
      await updateProject({
        ...editingProject,
        name: name.trim(),
        marketScope: marketScope.trim(),
        description: description.trim(),
      });
      setEditingProject(null);
    } else {
      await createProject({ name, marketScope, description });
    }
    setName('');
    setMarketScope('');
    setDescription('');
  };

  const startEdit = (p: Project) => {
    setEditingProject(p);
    setName(p.name);
    setMarketScope(p.marketScope);
    setDescription(p.description);
  };

  const comparison = useMemo(() => {
    if (!projectData || !reportAId || !reportBId || reportAId === reportBId) return null;
    const repA = projectData.reports.find((r) => r.id === reportAId);
    const repB = projectData.reports.find((r) => r.id === reportBId);
    if (!repA || !repB) return null;

    return compareReportsTemporally(
      repA,
      repB,
      projectData.products,
      projectData.tags,
      projectData.queries
    );
  }, [projectData, reportAId, reportBId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700 }}>Gestor de Proyectos</h1>
        <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
          Cada proyecto aísla su propio conjunto de informes, productos, etiquetas, consultas y propuestas.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', alignItems: 'start' }}>
        {/* Formulario crear / editar proyecto */}
        <Card>
          <h2 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FolderPlus size={16} style={{ color: 'var(--accent-600)' }} />
            {editingProject ? 'Editar proyecto' : 'Crear nuevo proyecto'}
          </h2>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label htmlFor="proj-name" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>
                Nombre del proyecto *
              </label>
              <input
                id="proj-name"
                type="text"
                required
                className="input-field"
                placeholder="Ej. Papelería digital Q2"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="proj-scope" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>
                Ámbito / Categoría de mercado
              </label>
              <input
                id="proj-scope"
                type="text"
                className="input-field"
                placeholder="Ej. Plantillas, regalos personalizados, hogar..."
                value={marketScope}
                onChange={(e) => setMarketScope(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="proj-desc" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px' }}>
                Descripción / Objetivo
              </label>
              <textarea
                id="proj-desc"
                rows={3}
                className="input-field"
                placeholder="Notas sobre el alcance del estudio y criterios de captura..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" className="btn-primary">
                {editingProject ? 'Guardar cambios' : 'Crear proyecto'}
              </button>
              {editingProject && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEditingProject(null);
                    setName('');
                    setMarketScope('');
                    setDescription('');
                  }}
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </Card>

        {/* Lista de proyectos */}
        <Card>
          <h2 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 700 }}>
            Proyectos locales ({projects.length})
          </h2>
          {projects.length === 0 ? (
            <EmptyState
              icon={<FolderKanban size={22} />}
              title="Sin proyectos todavía"
              description="Crea tu primer proyecto usando el formulario."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {projects.map((p) => {
                const isSelected = p.id === activeProjectId;
                return (
                  <div
                    key={p.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${isSelected ? 'var(--accent-500)' : 'var(--border-subtle)'}`,
                      backgroundColor: isSelected ? 'var(--accent-50)' : 'var(--bg-surface)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '10px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '14px' }}>{p.name}</strong>
                        {isSelected && <Badge variant="accent">Activo</Badge>}
                      </div>
                      {p.marketScope && (
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                          {p.marketScope}
                        </div>
                      )}
                      {p.description && (
                        <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                          {p.description}
                        </p>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      {!isSelected && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '6px 10px', fontSize: '12px' }}
                          onClick={() => setActiveProjectId(p.id)}
                        >
                          Seleccionar
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-secondary"
                        aria-label={`Editar ${p.name}`}
                        style={{ padding: '6px' }}
                        onClick={() => startEdit(p)}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-danger"
                        aria-label={`Eliminar ${p.name}`}
                        style={{ padding: '6px' }}
                        onClick={() => setDeleteTarget({ type: 'project', id: p.id, label: p.name })}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Informes del proyecto activo + Comparador temporal */}
      {projectData && (
        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
                Informes en "{projectData.project.name}" ({activeReports.length})
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                Registro de capturas temporales, fuentes y trazabilidad de importaciones.
              </p>
            </div>
            <button type="button" className="btn-primary" onClick={() => setActiveModule('import')}>
              <Upload size={14} />
              Importar nuevo informe
            </button>
          </div>

          {activeReports.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
              Este proyecto aún no tiene informes importados.
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '8px 10px' }}>Informe</th>
                    <th style={{ padding: '8px 10px' }}>Fuente</th>
                    <th style={{ padding: '8px 10px' }}>Fecha captura</th>
                    <th style={{ padding: '8px 10px' }}>Productos</th>
                    <th style={{ padding: '8px 10px' }}>Calidad</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {activeReports.map((rep) => (
                    <tr key={rep.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px' }}>
                        <div style={{ fontWeight: 600 }}>{rep.name}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{rep.id}</div>
                      </td>
                      <td style={{ padding: '10px', color: 'var(--text-secondary)' }}>{rep.sourceLabel}</td>
                      <td style={{ padding: '10px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <Calendar size={13} style={{ color: 'var(--text-muted)' }} />
                          {rep.capturedAt}
                        </span>
                      </td>
                      <td style={{ padding: '10px', fontWeight: 600 }}>{rep.productCount}</td>
                      <td style={{ padding: '10px' }}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {rep.incompleteCount > 0 ? (
                            <Badge variant="warning">{rep.incompleteCount} incompleto(s)</Badge>
                          ) : (
                            <Badge variant="success">Completo</Badge>
                          )}
                          {rep.duplicateCount > 0 && (
                            <Badge variant="info">{rep.duplicateCount} duplicado(s)</Badge>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '10px', textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn-danger"
                          style={{ padding: '5px 8px', fontSize: '12px' }}
                          onClick={() => setDeleteTarget({ type: 'report', id: rep.id, label: rep.name })}
                        >
                          <Trash2 size={13} />
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Comparación de capturas temporales */}
          {activeReports.length >= 2 && (
            <div
              style={{
                marginTop: '20px',
                paddingTop: '16px',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <GitCompare size={15} style={{ color: 'var(--accent-600)' }} />
                Comparar dos capturas temporales
              </h3>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <select
                  aria-label="Informe base A"
                  className="input-field"
                  style={{ width: 'auto', minWidth: '220px' }}
                  value={reportAId}
                  onChange={(e) => setReportAId(e.target.value)}
                >
                  <option value="">Seleccionar captura A...</option>
                  {activeReports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.capturedAt})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Informe comparado B"
                  className="input-field"
                  style={{ width: 'auto', minWidth: '220px' }}
                  value={reportBId}
                  onChange={(e) => setReportBId(e.target.value)}
                >
                  <option value="">Seleccionar captura B...</option>
                  {activeReports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.capturedAt})
                    </option>
                  ))}
                </select>
              </div>

              {comparison && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                      gap: '12px',
                      padding: '14px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-surface-subtle)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '13px',
                    }}
                  >
                    <div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Tamaño de muestra</div>
                      <strong>
                        {comparison.sampleSizeA} → {comparison.sampleSizeB}
                      </strong>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        {comparison.productsSharedCount} comunes · +{comparison.productsAddedInB} en B · −{comparison.productsRemovedFromA} de A
                      </div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Etiquetas distintas</div>
                      <strong>
                        {comparison.uniqueTagsA} → {comparison.uniqueTagsB}
                      </strong>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        +{comparison.newTagsInB.length} nuevas · −{comparison.droppedTagsFromA.length} ausentes
                      </div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Pares coocurrentes</div>
                      <strong>
                        {comparison.cooccurringPairsA} → {comparison.cooccurringPairsB}
                      </strong>
                    </div>
                    <div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Consultas distintas</div>
                      <strong>
                        {comparison.uniqueQueriesA} → {comparison.uniqueQueriesB}
                      </strong>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        +{comparison.newQueriesInBCount} nuevas en B
                      </div>
                    </div>
                    {comparison.pricingComparison.map((pc) => (
                      <div key={pc.currency}>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Precio medio ({pc.currency})</div>
                        <strong>
                          {pc.meanA ?? 'N/D'} → {pc.meanB ?? 'N/D'}
                        </strong>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          Mediana: {pc.medianA ?? 'N/D'} → {pc.medianB ?? 'N/D'}
                        </div>
                      </div>
                    ))}
                  </div>

                  {comparison.topTagCoverageShifts.length > 0 && (
                    <div style={{ fontSize: '12.5px' }}>
                      <strong>Mayores variaciones de cobertura de etiquetas (puntos porcentuales):</strong>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                        {comparison.topTagCoverageShifts.slice(0, 8).map((s) => (
                          <Badge key={s.tag} variant={s.deltaPctPoints > 0 ? 'info' : 'neutral'}>
                            {s.tag}: {s.coverageA}% → {s.coverageB}% ({s.deltaPctPoints > 0 ? '+' : ''}{s.deltaPctPoints} pp)
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    <strong>Nota metodológica:</strong> {comparison.methodologicalNote}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.type === 'project' ? 'Eliminar proyecto' : 'Eliminar informe'}
        message={
          deleteTarget?.type === 'project'
            ? `¿Seguro que deseas eliminar "${deleteTarget.label}"? Se borrarán permanentemente todos sus informes, productos, etiquetas, consultas y propuestas locales.`
            : `¿Seguro que deseas eliminar el informe "${deleteTarget?.label}" y todos los productos asociados?`
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.type === 'project') {
            await removeProject(deleteTarget.id);
          } else {
            await removeReport(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
