import { useMemo, useState } from 'react';
import { ShieldAlert, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Card, EmptyState, MetricCard } from '../../components/ui/Primitives';
import { Badge, DataStatusBadge } from '../../components/ui/Badge';
import { evaluateDataQuality, type QualityDomain } from '../../engine/dataQuality';

const DOMAIN_LABELS: Record<QualityDomain, string> = {
  productos: 'Productos',
  etiquetas: 'Etiquetas',
  consultas: 'Consultas',
  precios: 'Precios',
  informes: 'Informes',
};

export function DataQualityView() {
  const { projectData, setActiveModule } = useApp();
  const [domainFilter, setDomainFilter] = useState<QualityDomain | 'all'>('all');

  const report = useMemo(() => {
    if (!projectData) return null;
    return evaluateDataQuality(
      projectData.reports,
      projectData.products,
      projectData.tags,
      projectData.queries
    );
  }, [projectData]);

  if (!projectData || projectData.products.length === 0 || !report) {
    return (
      <EmptyState
        icon={<ShieldAlert size={24} />}
        title="Sin datos para auditar"
        description="Importa al menos un informe en tu proyecto activo para inspeccionar la integridad y calidad de los registros."
        action={
          <button type="button" className="btn-primary" onClick={() => setActiveModule('import')}>
            <Upload size={15} />
            Importar informe
          </button>
        }
      />
    );
  }

  const filteredIssues =
    domainFilter === 'all'
      ? report.issues
      : report.issues.filter((i) => i.domain === domainFilter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700 }}>Data Quality</h1>
        <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
          Auditoría objetiva de estructura e integridad en <strong>{projectData.project.name}</strong>. Viselia conserva siempre los valores originales sin corregirlos automáticamente.
        </p>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
        <MetricCard label="Productos auditados" value={report.totalProducts} />
        <MetricCard label="Etiquetas válidas completas" value={report.productsWithValidCompleteTags} hint="Denominador de cobertura" />
        <MetricCard label="Consultas truncadas" value={report.productsWithTruncatedQueries} />
        <MetricCard label="Etiquetas de categoría" value={report.productsWithCategoryLikeTags} hint="Listas cortas genéricas" />
        <MetricCard label="Duplicados detectados" value={report.duplicateProductsCount} />
        <MetricCard label="Hallazgos totales" value={report.totalIssues} />
      </div>

      {/* Integridad por informe */}
      <Card>
        <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>Estado de integridad por informe</h2>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '8px' }}>Informe</th>
                <th style={{ padding: '8px' }}>Fecha captura</th>
                <th style={{ padding: '8px' }}>Fuente</th>
                <th style={{ padding: '8px' }}>Productos</th>
                <th style={{ padding: '8px' }}>Incompletos</th>
                <th style={{ padding: '8px' }}>Duplicados</th>
                <th style={{ padding: '8px' }}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {report.reportIntegrity.map((rep) => (
                <tr key={rep.reportId} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px', fontWeight: 600 }}>{rep.reportName}</td>
                  <td style={{ padding: '8px' }}>{rep.capturedAt || 'Ausente'}</td>
                  <td style={{ padding: '8px' }}>{rep.sourceLabel || 'Ausente'}</td>
                  <td style={{ padding: '8px' }}>{rep.productCount}</td>
                  <td style={{ padding: '8px' }}>{rep.incompleteCount}</td>
                  <td style={{ padding: '8px' }}>{rep.duplicateCount}</td>
                  <td style={{ padding: '8px' }}>
                    <Badge
                      variant={
                        rep.integrityStatus === 'integro'
                          ? 'success'
                          : rep.integrityStatus === 'con_advertencias'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      {rep.integrityStatus === 'integro'
                        ? 'Íntegro'
                        : rep.integrityStatus === 'con_advertencias'
                          ? 'Con advertencias'
                          : 'Crítico'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Detalle de hallazgos filtrable */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
            Registro de advertencias y validaciones ({filteredIssues.length})
          </h2>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={domainFilter === 'all' ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '5px 10px', fontSize: '12px' }}
              onClick={() => setDomainFilter('all')}
            >
              Todos ({report.totalIssues})
            </button>
            {(Object.keys(DOMAIN_LABELS) as QualityDomain[]).map((dom) => (
              <button
                key={dom}
                type="button"
                className={domainFilter === dom ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '5px 10px', fontSize: '12px' }}
                onClick={() => setDomainFilter(dom)}
              >
                {DOMAIN_LABELS[dom]} ({report.issuesByDomain[dom]})
              </button>
            ))}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '13px' }}>
            No se encontraron hallazgos en esta categoría.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '8px' }}>Dominio</th>
                  <th style={{ padding: '8px' }}>Registro</th>
                  <th style={{ padding: '8px' }}>Campo</th>
                  <th style={{ padding: '8px' }}>Estado</th>
                  <th style={{ padding: '8px' }}>Motivo de advertencia</th>
                </tr>
              </thead>
              <tbody>
                {filteredIssues.map((iss) => (
                  <tr key={iss.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '8px' }}>
                      <Badge variant="neutral">{DOMAIN_LABELS[iss.domain]}</Badge>
                    </td>
                    <td style={{ padding: '8px', maxWidth: '240px' }}>
                      <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={iss.entityLabel}>
                        {iss.entityLabel}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{iss.entityId}</div>
                    </td>
                    <td style={{ padding: '8px', fontFamily: 'var(--font-mono)', fontSize: '11.5px' }}>{iss.field}</td>
                    <td style={{ padding: '8px' }}>
                      <DataStatusBadge status={iss.status} />
                    </td>
                    <td style={{ padding: '8px', color: 'var(--text-primary)' }}>{iss.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
