import { useMemo, useState } from 'react';
import { Download, Info, Tags, Upload } from 'lucide-react';
import Papa from 'papaparse';
import { useApp } from '../../context/AppContext';
import { BarChart, Card, EmptyState, MetricCard } from '../../components/ui/Primitives';
import { Badge } from '../../components/ui/Badge';
import {
  analyzeTagIntelligence,
  COVERAGE_BAND_LABELS,
  type CoverageBand,
} from '../../engine/tagIntelligence';

export function TagIntelligenceView() {
  const { projectData, setActiveModule, notify } = useApp();
  const [bandFilter, setBandFilter] = useState<CoverageBand | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [comboSize, setComboSize] = useState<2 | 3 | 4>(2);
  const [activeTab, setActiveTab] = useState<'ranking' | 'cooccurrence' | 'comparison' | 'variants'>('ranking');

  const summary = useMemo(() => {
    if (!projectData) return null;
    return analyzeTagIntelligence(projectData.products, projectData.tags);
  }, [projectData]);

  if (!projectData || projectData.products.length === 0 || !summary) {
    return (
      <EmptyState
        icon={<Tags size={24} />}
        title="Sin datos de etiquetas para analizar"
        description="Importa al menos un informe con productos y etiquetas en tu proyecto activo para calcular frecuencias, cobertura, coocurrencias y similitud Jaccard."
        action={
          <button type="button" className="btn-primary" onClick={() => setActiveModule('import')}>
            <Upload size={15} />
            Importar informe
          </button>
        }
      />
    );
  }

  const productTitleMap = new Map(
    projectData.products.map((p) => [p.id, p.title.normalized ?? p.id])
  );

  const filteredTags = summary.tags.filter((t) => {
    if (bandFilter !== 'all' && t.coverageBand !== bandFilter) return false;
    if (searchTerm.trim() && !t.normalized.includes(searchTerm.trim().toLowerCase())) return false;
    return true;
  });

  const activeCombinations =
    comboSize === 2
      ? summary.cooccurrences.pairs
      : comboSize === 3
        ? summary.cooccurrences.triplets
        : summary.cooccurrences.quadruplets;

  const downloadCsv = (filename: string, rows: Record<string, unknown>[]) => {
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', `Archivo "${filename}" descargado.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700 }}>Tag Intelligence 1.1</h1>
          <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
            Estadísticas objetivas y reproducibles de etiquetas en <strong>{projectData.project.name}</strong>.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() =>
            downloadCsv(
              'viselia-etiquetas-frecuencias.csv',
              summary.tags.map((t) => ({
                ranking: t.rank,
                etiqueta_normalizada: t.normalized,
                variantes_originales: t.originalVariants.join(' | '),
                frecuencia_total: t.totalOccurrences,
                productos_unicos: t.productCount,
                denominador_cobertura: summary.coverageDenominator,
                cobertura_pct: t.coveragePct ?? '',
                segmento_cobertura: t.coverageBand,
                product_ids: t.productIds.join(';'),
              }))
            )
          }
        >
          <Download size={14} />
          Exportar frecuencias CSV
        </button>
      </div>

      {/* Nota metodológica de denominador y objetividad */}
      <div
        role="note"
        style={{
          padding: '12px 16px',
          borderRadius: 'var(--radius-sm)',
          backgroundColor: 'var(--status-info-bg)',
          color: 'var(--status-info-text)',
          border: 'none',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          fontSize: '12.5px',
        }}
      >
        <Info size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Fórmula de cobertura:</strong> {summary.coverageDenominatorNote} Las etiquetas duplicadas dentro de un mismo producto no se cuentan dos veces en cobertura. Viselia no clasifica etiquetas como buenas, malas o comerciales.
        </div>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
        <MetricCard label="Etiquetas distintas" value={summary.uniqueTagCount} hint={`${summary.totalTagOccurrences} apariciones totales`} />
        <MetricCard label="Denominador válido" value={summary.coverageDenominator} hint={`de ${summary.totalProducts} productos`} />
        <MetricCard
          label="Media por producto"
          value={summary.avgTagsPerCompleteProduct !== null ? summary.avgTagsPerCompleteProduct : 'N/D'}
          hint="Solo listas completas"
        />
        <MetricCard label="Pares coocurrentes" value={summary.cooccurrences.pairs.length} hint="En ≥ 2 productos" />
        <MetricCard label="Tríos coocurrentes" value={summary.cooccurrences.triplets.length} />
        <MetricCard label="Exclusivas (1 prod.)" value={summary.byCoverageBand.exclusiva.length} />
      </div>

      {/* Navegación por subsecciones */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }} role="tablist" aria-label="Vistas de Tag Intelligence">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ranking'}
          className={activeTab === 'ranking' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('ranking')}
        >
          Ranking y Cobertura ({summary.tags.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'cooccurrence'}
          className={activeTab === 'cooccurrence' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('cooccurrence')}
        >
          Coocurrencia y Matriz
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'comparison'}
          className={activeTab === 'comparison' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('comparison')}
        >
          Comparación Jaccard ({summary.comparisons.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'variants'}
          className={activeTab === 'variants' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('variants')}
        >
          Coincidencias sugeridas ({summary.suggestedVariants.length})
        </button>
      </div>

      {/* TAB 1: Ranking, distribución y tabla completa */}
      {activeTab === 'ranking' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
            <Card>
              <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>Top 10 etiquetas por productos únicos</h2>
              <BarChart
                items={summary.tags.slice(0, 10).map((t) => ({
                  label: `#${t.rank} ${t.normalized}`,
                  value: t.productCount,
                  sublabel: t.coveragePct !== null ? `${t.coveragePct}%` : undefined,
                  accent: t.coverageBand === 'alta',
                }))}
              />
            </Card>

            <Card>
              <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>Distribución de cantidad de etiquetas</h2>
              <BarChart
                items={summary.distributionHistogram.map((d) => ({
                  label: d.bucket,
                  value: d.productCount,
                  sublabel: 'productos',
                }))}
              />
            </Card>
          </div>

          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>Tabla de frecuencia y cobertura ({filteredTags.length})</h2>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  type="search"
                  aria-label="Buscar etiqueta"
                  className="input-field"
                  style={{ width: '200px' }}
                  placeholder="Buscar etiqueta..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <select
                  aria-label="Filtrar por cobertura"
                  className="input-field"
                  style={{ width: 'auto' }}
                  value={bandFilter}
                  onChange={(e) => setBandFilter(e.target.value as CoverageBand | 'all')}
                >
                  <option value="all">Todos los rangos de cobertura</option>
                  {(Object.keys(COVERAGE_BAND_LABELS) as CoverageBand[]).map((k) => (
                    <option key={k} value={k}>
                      {COVERAGE_BAND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '8px' }}>#</th>
                    <th style={{ padding: '8px' }}>Normalizada</th>
                    <th style={{ padding: '8px' }}>Originales</th>
                    <th style={{ padding: '8px' }}>Frec. total</th>
                    <th style={{ padding: '8px' }}>Productos</th>
                    <th style={{ padding: '8px' }}>Cobertura</th>
                    <th style={{ padding: '8px' }}>Productos de origen</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTags.slice(0, 100).map((t) => (
                    <tr key={t.normalized} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '8px', color: 'var(--text-muted)' }}>{t.rank}</td>
                      <td style={{ padding: '8px', fontWeight: 600 }}>{t.normalized}</td>
                      <td style={{ padding: '8px', color: 'var(--text-secondary)', maxWidth: '200px' }}>
                        {t.originalVariants.join(' / ')}
                      </td>
                      <td style={{ padding: '8px' }}>{t.totalOccurrences}</td>
                      <td style={{ padding: '8px', fontWeight: 600 }}>{t.productCount}</td>
                      <td style={{ padding: '8px' }}>
                        <Badge variant={t.coverageBand === 'alta' ? 'accent' : t.coverageBand === 'intermedia' ? 'info' : 'neutral'}>
                          {t.coveragePct !== null ? `${t.coveragePct}%` : 'N/D'}
                        </Badge>
                      </td>
                      <td style={{ padding: '8px', color: 'var(--text-secondary)', maxWidth: '240px' }}>
                        {t.productIds
                          .slice(0, 2)
                          .map((pid) => productTitleMap.get(pid) ?? pid)
                          .join('; ')}
                        {t.productIds.length > 2 ? ` (+${t.productIds.length - 2})` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* TAB 2: Coocurrencia y Matriz */}
      {activeTab === 'cooccurrence' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Card>
            <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>
              Matriz de coocurrencia (Top {summary.cooccurrenceMatrix.labels.length} etiquetas)
            </h2>
            {summary.cooccurrenceMatrix.labels.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>Sin suficientes datos para construir la matriz.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', fontSize: '11.5px', width: '100%' }}>
                  <thead>
                    <tr>
                      <th style={{ padding: '6px', textAlign: 'left', borderBottom: '1px solid var(--border-default)' }}>Etiqueta</th>
                      {summary.cooccurrenceMatrix.labels.map((lbl, idx) => (
                        <th key={idx} style={{ padding: '6px', textAlign: 'center', borderBottom: '1px solid var(--border-default)', maxWidth: '90px' }} title={lbl}>
                          #{idx + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {summary.cooccurrenceMatrix.labels.map((rowLbl, i) => (
                      <tr key={rowLbl} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '6px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                          #{i + 1} {rowLbl}
                        </td>
                        {summary.cooccurrenceMatrix.matrix[i].map((val, j) => (
                          <td
                            key={j}
                            style={{
                              padding: '6px',
                              textAlign: 'center',
                              fontWeight: val > 0 ? 600 : 400,
                              backgroundColor:
                                i === j
                                  ? 'var(--accent-100)'
                                  : val >= 2
                                    ? 'var(--accent-50)'
                                    : 'transparent',
                              color: val > 0 ? 'var(--text-primary)' : 'var(--text-muted)',
                            }}
                          >
                            {val}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {([2, 3, 4] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    className={comboSize === sz ? 'btn-primary' : 'btn-secondary'}
                    style={{ padding: '5px 10px', fontSize: '12px' }}
                    onClick={() => setComboSize(sz)}
                  >
                    {sz === 2 ? `Pares (${summary.cooccurrences.pairs.length})` : sz === 3 ? `Tríos (${summary.cooccurrences.triplets.length})` : `Cuartetos (${summary.cooccurrences.quadruplets.length})`}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '5px 10px', fontSize: '12px' }}
                onClick={() =>
                  downloadCsv(
                    `viselia-coocurrencias-${comboSize}.csv`,
                    activeCombinations.map((c) => ({
                      tamano: c.size,
                      combinacion: c.tags.join(' + '),
                      productos: c.productCount,
                      cobertura_pct: c.coveragePct ?? '',
                      product_ids: c.productIds.join(';'),
                    }))
                  )
                }
              >
                <Download size={13} />
                Exportar CSV
              </button>
            </div>

            {activeCombinations.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>
                No existen combinaciones de {comboSize} etiquetas repetidas en 2 o más productos válidos.
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '8px' }}>Combinación de etiquetas</th>
                      <th style={{ padding: '8px' }}>Productos</th>
                      <th style={{ padding: '8px' }}>Cobertura</th>
                      <th style={{ padding: '8px' }}>Productos de origen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeCombinations.map((c, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '8px' }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {c.tags.map((t) => (
                              <Badge key={t} variant="accent">
                                {t}
                              </Badge>
                            ))}
                          </div>
                        </td>
                        <td style={{ padding: '8px', fontWeight: 600 }}>{c.productCount}</td>
                        <td style={{ padding: '8px' }}>{c.coveragePct !== null ? `${c.coveragePct}%` : 'N/D'}</td>
                        <td style={{ padding: '8px', color: 'var(--text-secondary)', maxWidth: '280px' }}>
                          {c.productIds.map((pid) => productTitleMap.get(pid) ?? pid).join('; ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: Comparación entre productos (Jaccard) */}
      {activeTab === 'comparison' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
                Top 3 pares de productos con mayor coincidencia de etiquetas (Jaccard)
              </h2>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '5px 10px', fontSize: '12px' }}
                onClick={() =>
                  downloadCsv(
                    'viselia-comparaciones-jaccard.csv',
                    summary.comparisons.map((c) => ({
                      producto_a_id: c.productAId,
                      producto_a: c.productATitle,
                      producto_b_id: c.productBId,
                      producto_b: c.productBTitle,
                      etiquetas_compartidas: c.sharedCount,
                      union: c.unionCount,
                      similitud_jaccard: c.jaccardSimilarity,
                      coincidencia_pct: c.matchPercentage,
                      detalle_compartidas: c.sharedTags.join(' | '),
                    }))
                  )
                }
              >
                <Download size={13} />
                Exportar comparaciones CSV
              </button>
            </div>

            {summary.top3ProductPairs.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>
                Se necesitan al menos 2 productos con listas de etiquetas completas para calcular similitud Jaccard.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {summary.top3ProductPairs.map((pair, idx) => (
                  <div
                    key={`${pair.productAId}-${pair.productBId}`}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-surface-subtle)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '12.5px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <strong>
                        #{idx + 1} · {pair.productATitle} ↔ {pair.productBTitle}
                      </strong>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <Badge variant="accent">Jaccard: {pair.jaccardSimilarity}</Badge>
                        <Badge variant="info">{pair.matchPercentage}% coincidencia</Badge>
                        <Badge variant="neutral">{pair.sharedCount} / {pair.unionCount} unión</Badge>
                      </div>
                    </div>
                    <div style={{ color: 'var(--text-secondary)' }}>
                      <strong>Compartidas ({pair.sharedCount}):</strong>{' '}
                      {pair.sharedTags.length > 0 ? pair.sharedTags.join(', ') : 'Ninguna'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {summary.excludedFromComparison.length > 0 && (
              <div style={{ marginTop: '14px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                <strong>Productos excluidos de la comparación ({summary.excludedFromComparison.length}):</strong>{' '}
                {summary.excludedFromComparison.map((e) => `${e.title} (${e.reason})`).join('; ')}
              </div>
            )}
          </Card>

          {summary.comparisons.length > 3 && (
            <Card>
              <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>
                Todas las comparaciones válidas ({summary.comparisons.length} pares)
              </h2>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '8px' }}>Producto A</th>
                      <th style={{ padding: '8px' }}>Producto B</th>
                      <th style={{ padding: '8px' }}>Compartidas</th>
                      <th style={{ padding: '8px' }}>Unión</th>
                      <th style={{ padding: '8px' }}>Jaccard</th>
                      <th style={{ padding: '8px' }}>% Coincidencia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.comparisons.slice(0, 50).map((c) => (
                      <tr key={`${c.productAId}-${c.productBId}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '8px', maxWidth: '240px' }}>{c.productATitle}</td>
                        <td style={{ padding: '8px', maxWidth: '240px' }}>{c.productBTitle}</td>
                        <td style={{ padding: '8px', fontWeight: 600 }}>{c.sharedCount}</td>
                        <td style={{ padding: '8px' }}>{c.unionCount}</td>
                        <td style={{ padding: '8px', fontFamily: 'var(--font-mono)' }}>{c.jaccardSimilarity}</td>
                        <td style={{ padding: '8px' }}>{c.matchPercentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: Coincidencias sugeridas (sin fusión automática) */}
      {activeTab === 'variants' && (
        <Card>
          <h2 style={{ margin: '0 0 8px', fontSize: '15px', fontWeight: 700 }}>
            Coincidencias ortográficas sugeridas ({summary.suggestedVariants.length})
          </h2>
          <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            Viselia aplica normalización conservadora y nunca fusiona etiquetas automáticamente. Estas parejas se muestran únicamente como sugerencias para revisión manual o análisis externo.
          </p>
          {summary.suggestedVariants.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>No se detectaron variantes cercanas.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {summary.suggestedVariants.slice(0, 40).map((v, i) => (
                <div
                  key={i}
                  style={{
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--bg-surface-subtle)',
                    fontSize: '12.5px',
                  }}
                >
                  <strong>{v.tagA}</strong> ↔ <strong>{v.tagB}</strong>{' '}
                  <span style={{ color: 'var(--text-secondary)' }}>— {v.note}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
