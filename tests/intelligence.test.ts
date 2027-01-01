import { describe, expect, it } from 'vitest';
import { parseMarkdownSource } from '../src/engine/importers/markdownImporter';
import { buildImportPreview } from '../src/engine/importers/fieldMapper';
import { analyzeTagIntelligence } from '../src/engine/tagIntelligence';
import { analyzeQueryIntelligence } from '../src/engine/queryIntelligence';
import { analyzePricingIntelligence } from '../src/engine/pricingIntelligence';
import { evaluateDataQuality } from '../src/engine/dataQuality';
import { REPRESENTATIVE_MARKDOWN } from './fixtures/sampleMarketData';

function buildFixtureDataset() {
  const parsed = parseMarkdownSource(REPRESENTATIVE_MARKDOWN);
  return buildImportPreview({
    projectId: 'prj_1',
    format: 'markdown-paste',
    fileName: null,
    fileSizeBytes: REPRESENTATIVE_MARKDOWN.length,
    reportName: 'Informe Base',
    sourceLabel: 'Test Suite',
    capturedAt: '2026-04-01',
    notes: '',
    rawRecords: parsed.records,
    detectedColumns: parsed.columns,
  });
}

describe('Motores estadísticos 1.1 — Casos límite', () => {
  it('calcula cobertura usando únicamente productos con listas válidas y completas y excluye truncadas de Jaccard', () => {
    const ds = buildFixtureDataset();
    const uniqueProds = ds.products.slice(0, 3);
    const uniqueIds = new Set(uniqueProds.map((p) => p.id));
    const uniqueTags = ds.tags.filter((t) => uniqueIds.has(t.productId));

    const summary = analyzeTagIntelligence(uniqueProds, uniqueTags);

    // p1 (13 completas), p2 (4 truncadas -> excluido de denominador), p3 (4 completas) => denominador = 2
    expect(summary.coverageDenominator).toBe(2);
    expect(summary.excludedFromComparison).toHaveLength(1);
    expect(summary.avgTagsPerCompleteProduct).toBe(8.5);

    const plantillaPdf = summary.tags.find((t) => t.normalized === 'plantilla pdf');
    expect(plantillaPdf?.productCount).toBe(2);
    expect(plantillaPdf?.coveragePct).toBe(100);
  });

  it('organiza Click Queries sin inventar frases derivadas ni métricas de demanda', () => {
    const ds = buildFixtureDataset();
    const summary = analyzeQueryIntelligence(ds.products, ds.queries);

    const agendaQ = summary.queries.find((q) => q.normalized === 'agenda digital 2026');
    expect(agendaQ).toBeDefined();
    expect(agendaQ?.totalOccurrences).toBe(3);
    expect(agendaQ?.hasDuplicateWithinProduct).toBe(true);
    expect(summary.byProduct[0].reportedMetadataCount).toBe(142);
  });

  it('separa monedas en estadísticas de precios e ignora valores ausentes sin convertirlos en cero', () => {
    const ds = buildFixtureDataset();
    const uniqueProds = ds.products.slice(0, 3);
    const pricing = analyzePricingIntelligence(uniqueProds);

    expect(pricing.productsWithValidPrice).toBe(2);
    expect(pricing.productsMissingOrInvalidPrice).toBe(1);
    expect(pricing.byCurrency).toHaveLength(2); // EUR y USD separados
    expect(pricing.hasMixedCurrenciesWarning).toBe(true);
  });

  it('detecta precios negativos y descuentos incoherentes en Data Quality', () => {
    const badMd = `## Producto Inválido
- Precio actual: -10.00 USD
- Precio original: 20.00 USD
- Descuento: 50%
- Etiquetas: etiqueta a, etiqueta a`;

    const parsed = parseMarkdownSource(badMd);
    const preview = buildImportPreview({
      projectId: 'prj_bad',
      format: 'markdown-paste',
      fileName: null,
      fileSizeBytes: badMd.length,
      reportName: 'Bad',
      sourceLabel: 'Test',
      capturedAt: '2026-04-01',
      notes: '',
      rawRecords: parsed.records,
      detectedColumns: parsed.columns,
    });

    expect(preview.products[0].currentPrice.status).toBe('invalid');
    const dq = evaluateDataQuality([], preview.products, preview.tags, preview.queries);
    expect(dq.issuesByDomain.precios).toBeGreaterThan(0);
    expect(dq.issuesByDomain.etiquetas).toBeGreaterThan(0);
  });
});
