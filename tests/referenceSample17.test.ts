import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseMarkdownSource } from '../src/engine/importers/markdownImporter';
import { buildImportPreview } from '../src/engine/importers/fieldMapper';
import { evaluateDataQuality } from '../src/engine/dataQuality';
import { analyzeTagIntelligence } from '../src/engine/tagIntelligence';
import { analyzeQueryIntelligence } from '../src/engine/queryIntelligence';
import { analyzePricingIntelligence } from '../src/engine/pricingIntelligence';
import { compareReportsTemporally } from '../src/engine/temporalComparison';
import {
  generateCsvExport,
  generateFullJsonExport,
  generateMarkdownReport,
  type CsvExportTable,
} from '../src/engine/exporter';
import { SCHEMA_VERSION, type ImportRecord, type Project, type Report } from '../src/types/domain';

const SAMPLE_PATH = resolve(__dirname, 'fixtures', 'referenceSample17.md');
const RAW_SAMPLE = readFileSync(SAMPLE_PATH, 'utf-8');

describe('Muestra real de referencia (17 productos) — Viselia 1.1', () => {
  const parsed = parseMarkdownSource(RAW_SAMPLE);
  const preview = buildImportPreview({
    projectId: 'prj_ref17',
    format: 'markdown-file',
    fileName: 'raw.md',
    fileSizeBytes: RAW_SAMPLE.length,
    reportName: parsed.frontmatter?.title ?? 'Muestra 17',
    sourceLabel: 'Referencia manual',
    capturedAt: parsed.frontmatter?.createdAt?.slice(0, 10) ?? '2026-12-29',
    notes: '',
    rawRecords: parsed.records,
    detectedColumns: parsed.columns,
  });

  it('extrae frontmatter YAML e importa exactamente los 17 productos sin registros fantasma', () => {
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.frontmatter?.title).toBe('Funny-Cat-Shirts-1322');
    expect(parsed.frontmatter?.category).toBe('pruebas');
    expect(preview.products).toHaveLength(17);
    expect(preview.stats.duplicateCount).toBe(0);
  });

  it('contabiliza exactamente 212 apariciones de etiquetas (16×13 + 1×4) y detecta etiquetas de categoría', () => {
    expect(preview.tags).toHaveLength(212);

    const fourTagProducts = preview.products.filter(
      (p) => preview.tags.filter((t) => t.productId === p.id).length === 4
    );
    expect(fourTagProducts).toHaveLength(1);
    expect(fourTagProducts[0].title.normalized).toContain('Persian Cat Comfort Colors Shirt');
    expect(fourTagProducts[0].quality.hasCategoryLikeTags).toBe(true);

    const thirteenTagProducts = preview.products.filter(
      (p) => preview.tags.filter((t) => t.productId === p.id).length === 13
    );
    expect(thirteenTagProducts).toHaveLength(16);
  });

  it('conserva originales, decodifica entidades HTML (&ouml;, &rsquo;), detecta idiomas y truncamientos en consultas', () => {
    const queryIntel = analyzeQueryIntelligence(preview.products, preview.queries);

    expect(queryIntel.productsWithQueries).toBe(17);
    expect(queryIntel.totalStoredPhrases).toBeGreaterThan(1300);
    expect(queryIntel.truncatedFragmentCount).toBeGreaterThanOrEqual(10);

    // Verificar entidad HTML &ouml; decodificada y original preservado
    const tisort = preview.queries.find((q) => q.original.includes('&ouml;'));
    expect(tisort).toBeDefined();
    expect(tisort?.normalized).toBe('tisört bestseller');

    // Verificar entidad HTML &rsquo; decodificada
    const rsquo = preview.queries.find((q) => q.original.includes('&rsquo;'));
    expect(rsquo).toBeDefined();
    expect(rsquo?.normalized).toContain("'");

    // Verificar consultas multilingües (en, es, fr, de, tr, it, zh)
    const langs = new Set(queryIntel.languageDistribution.map((l) => l.language));
    expect(langs.has('en')).toBe(true);
    expect(langs.has('tr')).toBe(true);
    expect(langs.has('zh')).toBe(true);
    expect(langs.has('de')).toBe(true);
    expect(langs.has('fr')).toBe(true);
    expect(langs.has('it')).toBe(true);
  });

  it('calcula Data Quality, Tag Intelligence 1.1 (frecuencias, coberturas, coocurrencias, Jaccard Top 3)', () => {
    const rep: Report = {
      id: preview.products[0].reportId,
      projectId: 'prj_ref17',
      schemaVersion: SCHEMA_VERSION,
      name: 'Funny-Cat-Shirts-1322',
      sourceLabel: 'Referencia manual',
      capturedAt: '2026-12-29',
      importedAt: new Date().toISOString(),
      notes: '',
      importId: preview.products[0].importId,
      productCount: 17,
      incompleteCount: preview.stats.incompleteCount,
      duplicateCount: 0,
    };

    const dq = evaluateDataQuality([rep], preview.products, preview.tags, preview.queries);
    expect(dq.totalProducts).toBe(17);
    expect(dq.productsWithValidCompleteTags).toBe(17);
    expect(dq.productsWithCategoryLikeTags).toBe(1);
    expect(dq.productsWithTruncatedQueries).toBe(17);

    const tagIntel = analyzeTagIntelligence(preview.products, preview.tags);
    expect(tagIntel.coverageDenominator).toBe(17);
    expect(tagIntel.totalTagOccurrences).toBe(212);

    // Verificar que "funny cat shirt" aparece en 4 productos (Bigfoot, Rage, Tech Support, What Cats, Screaming -> 5 productos!)
    const funnyCatShirt = tagIntel.tags.find((t) => t.normalized === 'funny cat shirt');
    expect(funnyCatShirt).toBeDefined();
    expect(funnyCatShirt?.productCount).toBe(5);
    expect(funnyCatShirt?.coveragePct).toBe(Math.round((5 / 17) * 1000) / 10);

    // Coocurrencias de pares y tríos presentes
    expect(tagIntel.cooccurrences.pairs.length).toBeGreaterThan(0);

    // Comparaciones Jaccard: 17 * 16 / 2 = 136 pares válidos
    expect(tagIntel.comparisons).toHaveLength(136);
    expect(tagIntel.top3ProductPairs).toHaveLength(3);
    expect(tagIntel.top3ProductPairs[0].jaccardSimilarity).toBeGreaterThanOrEqual(
      tagIntel.top3ProductPairs[1].jaccardSimilarity
    );
    expect(tagIntel.top3ProductPairs[1].jaccardSimilarity).toBeGreaterThanOrEqual(
      tagIntel.top3ProductPairs[2].jaccardSimilarity
    );
  });

  it('calcula estadísticas exactas de precios y descuentos sobre los 17 productos en USD', () => {
    const pricing = analyzePricingIntelligence(preview.products);
    expect(pricing.productsWithValidPrice).toBe(17);
    expect(pricing.productsMissingOrInvalidPrice).toBe(0);
    expect(pricing.byCurrency).toHaveLength(1);

    const usd = pricing.byCurrency[0];
    expect(usd.currency).toBe('USD');
    expect(usd.productCount).toBe(17);
    expect(usd.min).toBe(10.93);
    expect(usd.max).toBe(23.99);
    // 16 productos con descuento > 0% y 1 producto (#10 Starry Night Cat) con 0%
    expect(usd.discountedCount).toBe(16);
  });

  it('ejecuta análisis temporal entre dos capturas y exporta Markdown, JSON completo y las 7 tablas CSV', () => {
    const now = new Date().toISOString();
    const project: Project = {
      id: 'prj_ref17',
      schemaVersion: SCHEMA_VERSION,
      name: 'Funny Cat Shirts',
      description: 'Muestra real',
      marketScope: 'Camisetas',
      createdAt: now,
      updatedAt: now,
    };
    const reportA: Report = {
      id: preview.products[0].reportId,
      projectId: project.id,
      schemaVersion: SCHEMA_VERSION,
      name: 'Captura A',
      sourceLabel: 'raw.md',
      capturedAt: '2026-12-29',
      importedAt: now,
      notes: '',
      importId: preview.products[0].importId,
      productCount: 17,
      incompleteCount: preview.stats.incompleteCount,
      duplicateCount: 0,
    };
    const reportB: Report = {
      ...reportA,
      id: 'rep_b',
      name: 'Captura B',
      capturedAt: '2027-01-01',
      productCount: 5,
    };

    const prodsB = preview.products.slice(0, 5).map((p) => ({ ...p, reportId: 'rep_b' }));
    const tagsB = preview.tags
      .filter((t) => prodsB.some((p) => p.id === t.productId))
      .map((t) => ({ ...t, reportId: 'rep_b' }));
    const queriesB = preview.queries
      .filter((q) => prodsB.some((p) => p.id === q.productId))
      .map((q) => ({ ...q, reportId: 'rep_b' }));

    const temporal = compareReportsTemporally(
      reportA,
      reportB,
      [...preview.products, ...prodsB],
      [...preview.tags, ...tagsB],
      [...preview.queries, ...queriesB]
    );
    expect(temporal.sampleSizeA).toBe(17);
    expect(temporal.sampleSizeB).toBe(5);
    expect(temporal.sampleSizeChanged).toBe(true);
    expect(temporal.productsSharedCount).toBe(5);

    const impRec: ImportRecord = {
      id: preview.products[0].importId,
      projectId: project.id,
      reportId: reportA.id,
      schemaVersion: SCHEMA_VERSION,
      format: 'markdown-file',
      fileName: 'raw.md',
      fileSizeBytes: RAW_SAMPLE.length,
      importedAt: now,
      totalRowsDetected: 17,
      productsImported: 17,
      duplicatesDetected: 0,
      incompleteDetected: preview.stats.incompleteCount,
      errors: [],
      warnings: [],
    };

    const ctx = {
      project,
      reports: [reportA],
      imports: [impRec],
      products: preview.products,
      tags: preview.tags,
      queries: preview.queries,
    };

    const md = generateMarkdownReport(ctx);
    expect(md.content).toContain('Data Quality');
    expect(md.content).toContain('Similitud Jaccard');
    expect(md.content).toContain('Click Queries Observadas');

    const json = generateFullJsonExport(ctx);
    const parsedJson = JSON.parse(json.content);
    expect(parsedJson.contractVersion).toBe('1.1');
    expect(parsedJson.products).toHaveLength(17);
    expect(parsedJson.statistics.tagIntelligence.coverageDenominator).toBe(17);
    expect(parsedJson.calculationParameters.clickQueriesPolicy).toBe(
      'observed_sample_phrases_only_not_performance_metrics'
    );

    const csvTables: CsvExportTable[] = [
      'products',
      'tags',
      'tag_frequencies',
      'cooccurrences',
      'comparisons',
      'queries',
      'prices',
    ];
    for (const table of csvTables) {
      const out = generateCsvExport(ctx, table);
      expect(out.content.length).toBeGreaterThan(30);
    }
  });
});
