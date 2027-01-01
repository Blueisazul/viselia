import { useMemo } from 'react';
import { AlertTriangle, DollarSign, Download, Info, Upload } from 'lucide-react';
import Papa from 'papaparse';
import { useApp } from '../../context/AppContext';
import { BarChart, Card, EmptyState, MetricCard } from '../../components/ui/Primitives';
import { Badge, DataStatusBadge } from '../../components/ui/Badge';
import { analyzePricingIntelligence } from '../../engine/pricingIntelligence';

export function PricingView() {
  const { projectData, setActiveModule, notify } = useApp();

  const summary = useMemo(() => {
    if (!projectData) return null;
    return analyzePricingIntelligence(projectData.products);
  }, [projectData]);

  if (!projectData || projectData.products.length === 0 || !summary) {
    return (
      <EmptyState
        icon={<DollarSign size={24} />}
        title="Sin precios para analizar"
        description="Importa informes con precios y descuentos para consultar estadísticas objetivas agrupadas por moneda."
        action={
          <button type="button" className="btn-primary" onClick={() => setActiveModule('import')}>
            <Upload size={15} />
            Importar informe
          </button>
        }
      />
    );
  }

  const exportPricesCsv = () => {
    const csv = Papa.unparse(
      summary.rows.map((r) => ({
        product_id: r.productId,
        producto: r.title,
        categoria: r.category ?? '',
        moneda: r.currency ?? '',
        precio_actual: r.currentPrice ?? '',
        estado_precio_actual: r.currentPriceStatus,
        precio_original: r.originalPrice ?? '',
        diferencia_absoluta: r.priceDifference ?? '',
        descuento_declarado_pct: r.declaredDiscountPct ?? '',
        descuento_calculado_pct: r.calculatedDiscountPct ?? '',
        coherente: r.isDiscountCoherent === null ? '' : r.isDiscountCoherent ? 'si' : 'no',
      }))
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'viselia-precios.csv';
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Estadísticas de precios exportadas en CSV.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700 }}>Estadísticas de Precios</h1>
          <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
            Distribución, rangos, descuentos declarados y diferencias en <strong>{projectData.project.name}</strong>.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={exportPricesCsv}>
          <Download size={14} />
          Exportar precios CSV
        </button>
      </div>

      {/* Nota metodológica */}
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
          Las estadísticas se calculan por separado para cada moneda y excluyen registros con precios ausentes o inválidos (nunca se convierten en cero). Viselia no infiere rentabilidad, ventas ni disposición de pago.
        </div>
      </div>

      {summary.hasMixedCategoriesWarning && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--status-warning-bg)',
            color: 'var(--status-warning-text)',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '12.5px',
          }}
        >
          <AlertTriangle size={15} />
          <span>
            <strong>Advertencia de homogeneidad:</strong> existen múltiples categorías mezcladas ({summary.categoriesDetected.join(', ')}). Interpreta medias y medianas con cautela.
          </span>
        </div>
      )}

      {/* KPIs globales */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
        <MetricCard label="Productos con precio válido" value={summary.productsWithValidPrice} hint={`de ${summary.totalProducts} totales`} />
        <MetricCard label="Precios ausentes / inválidos" value={summary.productsMissingOrInvalidPrice} />
        <MetricCard label="Monedas detectadas" value={summary.currenciesDetected.join(', ') || 'Sin moneda'} />
      </div>

      {/* Tarjetas por moneda */}
      {summary.byCurrency.map((currStats) => (
        <Card key={currStats.currency}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
              Moneda: {currStats.currency} ({currStats.productCount} producto(s))
            </h2>
            {currStats.avgDeclaredDiscountPct !== null && (
              <Badge variant="accent">
                Descuento medio declarado: {currStats.avgDeclaredDiscountPct}% ({currStats.discountedCount} con descuento &gt; 0%)
              </Badge>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '10px',
              marginBottom: '16px',
              padding: '12px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--bg-surface-subtle)',
              fontSize: '13px',
            }}
          >
            <div><span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Mínimo</span><br /><strong>{currStats.min}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Máximo</span><br /><strong>{currStats.max}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Media</span><br /><strong>{currStats.mean}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Mediana</span><br /><strong>{currStats.median}</strong></div>
            <div>
              <span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Dif. media (Orig − Act)</span><br />
              <strong>{currStats.avgPriceDifference !== null ? currStats.avgPriceDifference : 'N/D'}</strong>
            </div>
          </div>

          <h3 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700 }}>Distribución por bandas</h3>
          <BarChart
            items={currStats.distribution.map((d) => ({
              label: d.band,
              value: d.count,
              sublabel: 'productos',
            }))}
          />
        </Card>
      ))}

      {/* Tabla detallada por producto */}
      <Card>
        <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>Detalle de precios por producto</h2>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '8px' }}>Producto</th>
                <th style={{ padding: '8px' }}>Moneda</th>
                <th style={{ padding: '8px' }}>Precio actual</th>
                <th style={{ padding: '8px' }}>Precio original</th>
                <th style={{ padding: '8px' }}>Diferencia</th>
                <th style={{ padding: '8px' }}>Desc. declarado</th>
                <th style={{ padding: '8px' }}>Desc. calculado</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((r) => (
                <tr key={r.productId} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px', fontWeight: 600, maxWidth: '280px' }}>{r.title}</td>
                  <td style={{ padding: '8px' }}>{r.currency ?? <DataStatusBadge status="missing" />}</td>
                  <td style={{ padding: '8px', fontWeight: 600 }}>
                    {r.currentPrice !== null ? r.currentPrice : <DataStatusBadge status={r.currentPriceStatus} />}
                  </td>
                  <td style={{ padding: '8px' }}>
                    {r.originalPrice !== null ? r.originalPrice : <DataStatusBadge status={r.originalPriceStatus} />}
                  </td>
                  <td style={{ padding: '8px' }}>{r.priceDifference !== null ? r.priceDifference : '—'}</td>
                  <td style={{ padding: '8px' }}>
                    {r.declaredDiscountPct !== null ? `${r.declaredDiscountPct}%` : <DataStatusBadge status={r.declaredDiscountStatus} />}
                  </td>
                  <td style={{ padding: '8px' }}>
                    {r.calculatedDiscountPct !== null ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        {r.calculatedDiscountPct}%
                        {r.isDiscountCoherent === false && <Badge variant="warning">Difiere</Badge>}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
