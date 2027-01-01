import Papa from 'papaparse';
import {
  SCHEMA_VERSION,
  type ImportRecord,
  type Product,
  type Project,
  type QueryRecord,
  type Report,
  type TagRecord,
} from '../types/domain';
import { evaluateDataQuality } from './dataQuality';
import { analyzeTagIntelligence } from './tagIntelligence';
import { analyzeQueryIntelligence } from './queryIntelligence';
import { analyzePricingIntelligence } from './pricingIntelligence';

export type CsvExportTable =
  | 'products'
  | 'tags'
  | 'tag_frequencies'
  | 'cooccurrences'
  | 'comparisons'
  | 'queries'
  | 'prices';

export interface ExportContext {
  project: Project;
  reports: Report[];
  imports: ImportRecord[];
  products: Product[];
  tags: TagRecord[];
  queries: QueryRecord[];
}

export interface ExportOutput {
  fileName: string;
  mimeType: string;
  content: string;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'viselia'
  );
}

/**
 * Genera el informe consolidado objetivo en Markdown (Viselia 1.1).
 */
export function generateMarkdownReport(ctx: ExportContext): ExportOutput {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `${slugify(ctx.project.name)}-informe-viselia-${dateStamp}.md`;

  const quality = evaluateDataQuality(ctx.reports, ctx.products, ctx.tags, ctx.queries);
  const tagIntel = analyzeTagIntelligence(ctx.products, ctx.tags);
  const queryIntel = analyzeQueryIntelligence(ctx.products, ctx.queries);
  const pricingIntel = analyzePricingIntelligence(ctx.products);

  const productTitleMap = new Map(ctx.products.map((p) => [p.id, p.title.normalized ?? p.id]));
  const captureDates = Array.from(new Set(ctx.reports.map((r) => r.capturedAt).filter(Boolean))).sort();

  const lines: string[] = [];
  lines.push(`# Informe Estadístico de Mercado — ${ctx.project.name}`);
  lines.push('');
  lines.push(`- **Generado por:** Viselia 1.1 (procesamiento local)`);
  lines.push(`- **Fecha de exportación:** ${new Date().toISOString()}`);
  lines.push(`- **Fecha(s) de captura:** ${captureDates.join(', ') || 'No registrada'}`);
  lines.push(`- **Informes incluidos:** ${ctx.reports.length}`);
  lines.push(`- **Productos analizados:** ${ctx.products.length}`);
  lines.push('');
  lines.push(
    '> **Separación metodológica:** Este informe contiene exclusivamente datos recopilados manualmente y estadísticas descriptivas reproducibles. Click Queries representan frases registradas en los productos y no equivalen a clics, tráfico, volumen de búsqueda, ventas ni demanda demostrada.'
  );
  lines.push('');

  // 1. Estado de calidad (Data Quality)
  lines.push('## 1. Estado de Calidad de Datos (Data Quality)');
  lines.push('');
  lines.push(`- Productos con listas de etiquetas válidas y completas: **${quality.productsWithValidCompleteTags}** de ${quality.totalProducts}`);
  lines.push(`- Productos con listas cortas tipo categoría: **${quality.productsWithCategoryLikeTags}**`);
  lines.push(`- Productos con listas de consultas truncadas/parciales: **${quality.productsWithTruncatedQueries}**`);
  lines.push(`- Posibles productos duplicados: **${quality.duplicateProductsCount}**`);
  lines.push(`- Productos con incidencias de precio: **${quality.productsWithPriceIssues}**`);
  lines.push(`- Hallazgos totales registrados: **${quality.totalIssues}**`);
  lines.push('');
  lines.push('| ID Informe | Nombre | Fuente | Fecha captura | Productos | Incompletos | Duplicados | Integridad |');
  lines.push('| --- | --- | --- | --- | ---: | ---: | ---: | --- |');
  for (const r of quality.reportIntegrity) {
    lines.push(
      `| \`${r.reportId}\` | ${r.reportName} | ${r.sourceLabel} | ${r.capturedAt} | ${r.productCount} | ${r.incompleteCount} | ${r.duplicateCount} | ${r.integrityStatus} |`
    );
  }
  lines.push('');

  // 2. Tag Intelligence: Frecuencias y Coberturas
  lines.push('## 2. Tag Intelligence — Frecuencias y Coberturas');
  lines.push('');
  lines.push(`- **Fórmula:** ${tagIntel.coverageDenominatorNote}`);
  lines.push(`- Etiquetas distintas: **${tagIntel.uniqueTagCount}** (${tagIntel.totalTagOccurrences} apariciones totales)`);
  lines.push(`- Media de etiquetas por producto completo: **${tagIntel.avgTagsPerCompleteProduct ?? 'N/D'}**`);
  lines.push('');
  lines.push('| # | Etiqueta normalizada | Frec. total | Productos | Cobertura | Productos de origen (muestra) |');
  lines.push('| ---: | --- | ---: | ---: | ---: | --- |');
  for (const t of tagIntel.tags.slice(0, 35)) {
    const refs = t.productIds
      .slice(0, 3)
      .map((pid) => productTitleMap.get(pid) ?? pid)
      .join('; ');
    lines.push(
      `| ${t.rank} | ${t.normalized} | ${t.totalOccurrences} | ${t.productCount} | ${t.coveragePct !== null ? `${t.coveragePct}%` : 'N/D'} | ${refs} |`
    );
  }
  lines.push('');

  // 3. Combinaciones (Coocurrencia)
  lines.push('## 3. Coocurrencia de Etiquetas');
  lines.push('');
  lines.push(`- Pares coocurrentes (≥2 productos): **${tagIntel.cooccurrences.pairs.length}**`);
  lines.push(`- Tríos coocurrentes (≥2 productos): **${tagIntel.cooccurrences.triplets.length}**`);
  lines.push(`- Cuartetos coocurrentes (≥2 productos): **${tagIntel.cooccurrences.quadruplets.length}**`);
  lines.push('');
  if (tagIntel.cooccurrences.pairs.length > 0) {
    lines.push('### Principales pares coocurrentes');
    lines.push('');
    lines.push('| Combinación | Productos | Cobertura | IDs de producto |');
    lines.push('| --- | ---: | ---: | --- |');
    for (const c of tagIntel.cooccurrences.pairs.slice(0, 15)) {
      lines.push(
        `| ${c.tags.join(' + ')} | ${c.productCount} | ${c.coveragePct !== null ? `${c.coveragePct}%` : 'N/D'} | ${c.productIds.join(', ')} |`
      );
    }
    lines.push('');
  }
  if (tagIntel.cooccurrences.triplets.length > 0) {
    lines.push('### Principales tríos coocurrentes');
    lines.push('');
    lines.push('| Combinación | Productos | Cobertura |');
    lines.push('| --- | ---: | ---: |');
    for (const c of tagIntel.cooccurrences.triplets.slice(0, 10)) {
      lines.push(`| ${c.tags.join(' + ')} | ${c.productCount} | ${c.coveragePct !== null ? `${c.coveragePct}%` : 'N/D'} |`);
    }
    lines.push('');
  }

  // 4. Comparaciones entre productos (Jaccard)
  lines.push('## 4. Comparación de Productos por Etiquetas (Top 3 Similitud Jaccard)');
  lines.push('');
  if (tagIntel.top3ProductPairs.length === 0) {
    lines.push('_No hay suficientes productos válidos para comparar._');
  } else {
    lines.push('| # | Producto A | Producto B | Compartidas | Unión | Jaccard | % Coincidencia |');
    lines.push('| ---: | --- | --- | ---: | ---: | ---: | ---: |');
    tagIntel.top3ProductPairs.forEach((p, idx) => {
      lines.push(
        `| ${idx + 1} | ${p.productATitle} | ${p.productBTitle} | ${p.sharedCount} | ${p.unionCount} | ${p.jaccardSimilarity} | ${p.matchPercentage}% |`
      );
    });
  }
  lines.push('');

  // 5. Query Intelligence (Consultas observadas)
  lines.push('## 5. Consultas Registradas (Click Queries Observadas)');
  lines.push('');
  lines.push(`- Frases almacenadas: **${queryIntel.totalStoredPhrases}** (${queryIntel.uniquePhraseCount} distintas)`);
  lines.push(`- Consultas compartidas (≥2 productos): **${queryIntel.sharedQueryCount}**`);
  lines.push(`- Consultas exclusivas (1 producto): **${queryIntel.exclusiveQueryCount}**`);
  lines.push(`- Fragmentos truncados conservados sin completar: **${queryIntel.truncatedFragmentCount}**`);
  lines.push('');
  if (queryIntel.queries.length > 0) {
    lines.push('| Consulta normalizada | Productos | Menciones | Idioma | Truncada |');
    lines.push('| --- | ---: | ---: | --- | --- |');
    for (const q of queryIntel.queries.slice(0, 30)) {
      lines.push(
        `| ${q.normalized} | ${q.productCount} | ${q.totalOccurrences} | ${q.language ?? 'N/D'} | ${q.hasTruncatedFragment ? 'Sí' : 'No'} |`
      );
    }
  }
  lines.push('');

  // 6. Precios
  lines.push('## 6. Estadísticas de Precios');
  lines.push('');
  if (pricingIntel.byCurrency.length === 0) {
    lines.push('_Sin precios válidos registrados._');
  } else {
    lines.push('| Moneda | Productos | Mínimo | Máximo | Media | Mediana | Desc. medio declarado | Dif. media (Orig − Act) |');
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const c of pricingIntel.byCurrency) {
      lines.push(
        `| ${c.currency} | ${c.productCount} | ${c.min} | ${c.max} | ${c.mean} | ${c.median} | ${c.avgDeclaredDiscountPct !== null ? `${c.avgDeclaredDiscountPct}%` : 'N/D'} | ${c.avgPriceDifference !== null ? c.avgPriceDifference : 'N/D'} |`
      );
    }
  }
  lines.push('');

  // 7. Limitaciones
  lines.push('## 7. Limitaciones del Análisis');
  lines.push('');
  lines.push('- Los datos proceden de importación manual; no existe conexión a APIs oficiales ni verificación externa de demanda.');
  lines.push('- Las consultas truncadas se conservan literalmente sin completarse.');
  lines.push('- Los registros con valores ausentes nunca se sustituyen por cero.');
  if (pricingIntel.hasMixedCategoriesWarning) {
    lines.push(`- Existen múltiples categorías mezcladas en el proyecto (${pricingIntel.categoriesDetected.join(', ')}).`);
  }
  if (tagIntel.excludedFromComparison.length > 0) {
    lines.push(`- ${tagIntel.excludedFromComparison.length} producto(s) fueron excluidos de cobertura/Jaccard por falta o truncamiento de etiquetas.`);
  }
  lines.push('');

  return {
    fileName,
    mimeType: 'text/markdown;charset=utf-8',
    content: lines.join('\n'),
  };
}

/**
 * Contrato JSON estructurado completo (Viselia 1.1), suficiente para reconstruir todos los análisis.
 */
export function generateFullJsonExport(ctx: ExportContext): ExportOutput {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `${slugify(ctx.project.name)}-contrato-viselia-${dateStamp}.json`;

  const dataQuality = evaluateDataQuality(ctx.reports, ctx.products, ctx.tags, ctx.queries);
  const tagIntelligence = analyzeTagIntelligence(ctx.products, ctx.tags);
  const queryIntelligence = analyzeQueryIntelligence(ctx.products, ctx.queries);
  const pricingIntelligence = analyzePricingIntelligence(ctx.products);

  const payload = {
    contractVersion: '1.1',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    calculationParameters: {
      tagNormalization: 'conservative_lowercase_nfc_trim_no_synonym_merge',
      coverageFormula: 'unique_products_with_tag / valid_complete_tag_products * 100',
      coverageDenominator: tagIntelligence.coverageDenominator,
      jaccardFormula: 'shared_tags / union_tags (deterministic tie-break: jaccard DESC, shared DESC, titleA ASC, titleB ASC)',
      cooccurrenceBounds: {
        minProductSupport: 2,
        maxPairs: 100,
        maxTriplets: 60,
        maxQuadruplets: 40,
      },
      missingValuesPolicy: 'never_converted_to_zero',
      clickQueriesPolicy: 'observed_sample_phrases_only_not_performance_metrics',
    },
    project: ctx.project,
    imports: ctx.imports,
    reports: ctx.reports,
    products: ctx.products,
    tags: ctx.tags,
    queries: ctx.queries,
    statistics: {
      dataQuality,
      tagIntelligence,
      queryIntelligence,
      pricingIntelligence,
    },
  };

  return {
    fileName,
    mimeType: 'application/json;charset=utf-8',
    content: JSON.stringify(payload, null, 2),
  };
}

/**
 * Exportaciones CSV independientes (7 tablas) con trazabilidad completa hacia registros de origen.
 */
export function generateCsvExport(ctx: ExportContext, table: CsvExportTable): ExportOutput {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `${slugify(ctx.project.name)}-${table}-${dateStamp}.csv`;
  const reportNameMap = new Map(ctx.reports.map((r) => [r.id, r.name]));
  const productTitleMap = new Map(ctx.products.map((p) => [p.id, p.title.normalized ?? p.id]));

  let content = '';

  if (table === 'products') {
    content = Papa.unparse(
      ctx.products.map((p) => ({
        product_id: p.id,
        report_id: p.reportId,
        informe: reportNameMap.get(p.reportId) ?? p.reportId,
        fuente: p.sourceLabel,
        fecha_captura: p.capturedAt,
        titulo_original: p.title.original ?? '',
        titulo_normalizado: p.title.normalized ?? '',
        titulo_estado: p.title.status,
        url: p.url.normalized ?? '',
        categoria: p.category.normalized ?? '',
        precio_actual: p.currentPrice.normalized ?? '',
        precio_actual_estado: p.currentPrice.status,
        precio_original: p.originalPrice.normalized ?? '',
        descuento_declarado_pct: p.discountPercent.normalized ?? '',
        moneda: p.currency.normalized ?? '',
        metadato_consultas_original: p.reportedQueryCount.normalized ?? '',
        etiquetas_truncadas: p.tagsMeta.isTruncated ? 'si' : 'no',
        consultas_truncadas: p.queriesMeta.isTruncated ? 'si' : 'no',
        posible_duplicado: p.quality.isDuplicate ? 'si' : 'no',
      }))
    );
  } else if (table === 'tags') {
    content = Papa.unparse(
      ctx.tags.map((t) => ({
        tag_id: t.id,
        product_id: t.productId,
        producto: productTitleMap.get(t.productId) ?? t.productId,
        report_id: t.reportId,
        fecha_captura: t.capturedAt,
        etiqueta_original: t.original,
        etiqueta_normalizada: t.normalized,
        estado: t.status,
        lista_truncada: t.isFromTruncatedList ? 'si' : 'no',
      }))
    );
  } else if (table === 'tag_frequencies') {
    const tagIntel = analyzeTagIntelligence(ctx.products, ctx.tags);
    content = Papa.unparse(
      tagIntel.tags.map((t) => ({
        ranking: t.rank,
        etiqueta_normalizada: t.normalized,
        variantes_originales: t.originalVariants.join(' | '),
        frecuencia_total: t.totalOccurrences,
        productos_unicos: t.productCount,
        denominador_cobertura: tagIntel.coverageDenominator,
        cobertura_pct: t.coveragePct ?? '',
        segmento_cobertura: t.coverageBand,
        product_ids: t.productIds.join(';'),
        report_ids: t.reportIds.join(';'),
      }))
    );
  } else if (table === 'cooccurrences') {
    const tagIntel = analyzeTagIntelligence(ctx.products, ctx.tags);
    const allCombos = [
      ...tagIntel.cooccurrences.pairs,
      ...tagIntel.cooccurrences.triplets,
      ...tagIntel.cooccurrences.quadruplets,
    ];
    content = Papa.unparse(
      allCombos.map((c) => ({
        tamano: c.size,
        combinacion: c.tags.join(' + '),
        productos: c.productCount,
        denominador_cobertura: tagIntel.coverageDenominator,
        cobertura_pct: c.coveragePct ?? '',
        product_ids: c.productIds.join(';'),
      }))
    );
  } else if (table === 'comparisons') {
    const tagIntel = analyzeTagIntelligence(ctx.products, ctx.tags);
    content = Papa.unparse(
      tagIntel.comparisons.map((c) => ({
        product_a_id: c.productAId,
        product_a: c.productATitle,
        product_b_id: c.productBId,
        product_b: c.productBTitle,
        etiquetas_compartidas: c.sharedCount,
        union: c.unionCount,
        similitud_jaccard: c.jaccardSimilarity,
        coincidencia_pct: c.matchPercentage,
        lista_compartidas: c.sharedTags.join(' | '),
      }))
    );
  } else if (table === 'queries') {
    content = Papa.unparse(
      ctx.queries.map((q) => ({
        query_id: q.id,
        product_id: q.productId,
        producto: productTitleMap.get(q.productId) ?? q.productId,
        report_id: q.reportId,
        fecha_captura: q.capturedAt,
        frase_original: q.original,
        frase_normalizada: q.normalized,
        idioma: q.detectedLanguage ?? '',
        fragmento_truncado: q.isTruncatedFragment ? 'si' : 'no',
        lista_incompleta: q.isFromTruncatedList ? 'si' : 'no',
      }))
    );
  } else {
    const pricing = analyzePricingIntelligence(ctx.products);
    content = Papa.unparse(
      pricing.rows.map((r) => ({
        product_id: r.productId,
        producto: r.title,
        categoria: r.category ?? '',
        moneda: r.currency ?? '',
        precio_actual: r.currentPrice ?? '',
        estado_precio_actual: r.currentPriceStatus,
        precio_original: r.originalPrice ?? '',
        diferencia_orig_actual: r.priceDifference ?? '',
        descuento_declarado_pct: r.declaredDiscountPct ?? '',
        descuento_calculado_pct: r.calculatedDiscountPct ?? '',
        coherente: r.isDiscountCoherent === null ? '' : r.isDiscountCoherent ? 'si' : 'no',
      }))
    );
  }

  return {
    fileName,
    mimeType: 'text/csv;charset=utf-8',
    content,
  };
}
