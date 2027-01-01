import { useMemo, useState } from 'react';
import { Download, Info, Search, Upload } from 'lucide-react';
import Papa from 'papaparse';
import { useApp } from '../../context/AppContext';
import { BarChart, Card, EmptyState, MetricCard } from '../../components/ui/Primitives';
import { Badge } from '../../components/ui/Badge';
import { analyzeQueryIntelligence } from '../../engine/queryIntelligence';

export function QueryIntelligenceView() {
  const { projectData, setActiveModule, notify } = useApp();
  const [filterMode, setFilterMode] = useState<'all' | 'shared' | 'exclusive' | 'truncated'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const summary = useMemo(() => {
    if (!projectData) return null;
    return analyzeQueryIntelligence(projectData.products, projectData.queries);
  }, [projectData]);

  if (!projectData || projectData.products.length === 0 || !summary) {
    return (
      <EmptyState
        icon={<Search size={24} />}
        title="Sin consultas registradas"
        description="Importa informes con Click Queries asociadas a productos para organizarlas y calcular estadísticas objetivas."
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

  const filteredQueries = summary.queries.filter((q) => {
    if (filterMode === 'shared' && !q.isShared) return false;
    if (filterMode === 'exclusive' && !q.isExclusive) return false;
    if (filterMode === 'truncated' && !q.hasTruncatedFragment) return false;
    if (searchTerm.trim() && !q.normalized.includes(searchTerm.trim().toLowerCase())) return false;
    return true;
  });

  const exportQueriesCsv = () => {
    const rows = projectData.queries.map((q) => ({
      query_id: q.id,
      product_id: q.productId,
      producto: productTitleMap.get(q.productId) ?? q.productId,
      report_id: q.reportId,
      frase_original: q.original,
      frase_normalizada: q.normalized,
      idioma_detectado: q.detectedLanguage ?? '',
      fragmento_truncado: q.isTruncatedFragment ? 'si' : 'no',
      lista_incompleta: q.isFromTruncatedList ? 'si' : 'no',
    }));
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'viselia-consultas-por-producto.csv';
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Consultas exportadas en CSV con su producto de origen.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700 }}>Query Intelligence 1.1</h1>
          <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
            Organización y estadísticas objetivas de las frases registradas en la muestra de <strong>{projectData.project.name}</strong>.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={exportQueriesCsv}>
          <Download size={14} />
          Exportar consultas CSV
        </button>
      </div>

      {/* Nota metodológica obligatoria sobre Click Queries */}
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
          <strong>Alcance de Click Queries:</strong> Las consultas mostradas describen exclusivamente las frases registradas en los productos importados. No representan número de clics, volumen de búsqueda, tráfico, ventas ni demanda demostrada. El número que acompaña a la sección original se conserva únicamente como metadato sin interpretación de rendimiento.
        </div>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
        <MetricCard label="Frases almacenadas" value={summary.totalStoredPhrases} />
        <MetricCard label="Frases distintas" value={summary.uniquePhraseCount} />
        <MetricCard label="Compartidas (≥ 2 prod.)" value={summary.sharedQueryCount} />
        <MetricCard label="Exclusivas (1 prod.)" value={summary.exclusiveQueryCount} />
        <MetricCard label="Fragmentos truncados" value={summary.truncatedFragmentCount} hint="Conservados sin completar" />
        <MetricCard label="Productos incompletos" value={summary.productsWithIncompleteQueries} />
      </div>

      {/* Idiomas y Top compartidas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
        <Card>
          <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>Consultas más compartidas entre productos</h2>
          <BarChart
            items={summary.queries
              .filter((q) => q.isShared)
              .slice(0, 10)
              .map((q) => ({
                label: q.normalized,
                value: q.productCount,
                sublabel: `${q.totalOccurrences} menciones`,
                accent: true,
              }))}
            emptyMessage="No hay consultas compartidas entre 2 o más productos."
          />
        </Card>
        <Card>
          <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>Idiomas detectados en la muestra</h2>
          <BarChart
            items={summary.languageDistribution.map((l) => ({
              label: l.language.toUpperCase(),
              value: l.count,
              sublabel: 'frases distintas',
            }))}
          />
        </Card>
      </div>

      {/* Consultas por producto */}
      <Card>
        <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>
          Resumen de consultas por producto ({summary.byProduct.length})
        </h2>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '8px' }}>Producto</th>
                <th style={{ padding: '8px' }}>Frases almacenadas</th>
                <th style={{ padding: '8px' }}>Distintas</th>
                <th style={{ padding: '8px' }}>Duplicados exactos</th>
                <th style={{ padding: '8px' }}>Truncadas</th>
                <th style={{ padding: '8px' }}>Metadato original</th>
                <th style={{ padding: '8px' }}>Integridad</th>
              </tr>
            </thead>
            <tbody>
              {summary.byProduct.map((row) => (
                <tr key={row.productId} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px', fontWeight: 600, maxWidth: '280px' }}>{row.title}</td>
                  <td style={{ padding: '8px' }}>{row.storedPhraseCount}</td>
                  <td style={{ padding: '8px' }}>{row.distinctPhraseCount}</td>
                  <td style={{ padding: '8px' }}>{row.exactDuplicateCount}</td>
                  <td style={{ padding: '8px' }}>{row.truncatedFragmentCount}</td>
                  <td style={{ padding: '8px', color: 'var(--text-secondary)' }}>
                    {row.reportedMetadataCount !== null ? row.reportedMetadataCount : 'Ausente'}
                  </td>
                  <td style={{ padding: '8px' }}>
                    {row.isIncomplete ? (
                      <Badge variant="warning">Incompleta</Badge>
                    ) : (
                      <Badge variant="success">Completa</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Catálogo completo de consultas observadas */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
            Consultas registradas ({filteredQueries.length})
          </h2>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="search"
              aria-label="Buscar consulta"
              className="input-field"
              style={{ width: '200px' }}
              placeholder="Buscar frase..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              aria-label="Filtrar consultas"
              className="input-field"
              style={{ width: 'auto' }}
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as typeof filterMode)}
            >
              <option value="all">Todas ({summary.queries.length})</option>
              <option value="shared">Compartidas ({summary.sharedQueryCount})</option>
              <option value="exclusive">Exclusivas ({summary.exclusiveQueryCount})</option>
              <option value="truncated">Fragmentos truncados</option>
            </select>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '8px' }}>Frase normalizada</th>
                <th style={{ padding: '8px' }}>Texto original</th>
                <th style={{ padding: '8px' }}>Productos</th>
                <th style={{ padding: '8px' }}>Menciones</th>
                <th style={{ padding: '8px' }}>Idioma</th>
                <th style={{ padding: '8px' }}>Estado</th>
                <th style={{ padding: '8px' }}>Productos de origen</th>
              </tr>
            </thead>
            <tbody>
              {filteredQueries.slice(0, 120).map((q) => (
                <tr key={q.normalized} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{q.normalized}</td>
                  <td style={{ padding: '8px', color: 'var(--text-secondary)', maxWidth: '200px' }}>
                    {q.originalPhrases.slice(0, 2).join(' / ')}
                  </td>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{q.productCount}</td>
                  <td style={{ padding: '8px' }}>{q.totalOccurrences}</td>
                  <td style={{ padding: '8px' }}>
                    <Badge variant="neutral">{q.language ? q.language.toUpperCase() : 'N/D'}</Badge>
                  </td>
                  <td style={{ padding: '8px' }}>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {q.isShared && <Badge variant="accent">Compartida</Badge>}
                      {q.hasDuplicateWithinProduct && <Badge variant="info">Duplicada en prod.</Badge>}
                      {q.hasTruncatedFragment && <Badge variant="warning">Truncada</Badge>}
                    </div>
                  </td>
                  <td style={{ padding: '8px', color: 'var(--text-secondary)', maxWidth: '240px' }}>
                    {q.productIds
                      .slice(0, 2)
                      .map((pid) => productTitleMap.get(pid) ?? pid)
                      .join('; ')}
                    {q.productIds.length > 2 ? ` (+${q.productIds.length - 2})` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredQueries.length > 120 && (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
              Mostrando las primeras 120 de {filteredQueries.length} consultas. Usa la búsqueda o exporta a CSV para ver el listado completo.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
