import type { DataStatus, Product, QueryRecord, Report, TagRecord } from '../types/domain';

export type QualityDomain = 'productos' | 'etiquetas' | 'consultas' | 'precios' | 'informes';
export type QualitySeverity = 'warning' | 'error' | 'info';

export interface QualityIssue {
  id: string;
  domain: QualityDomain;
  severity: QualitySeverity;
  entityId: string;
  entityLabel: string;
  field: string;
  status: DataStatus;
  originalValue: string | null;
  normalizedValue: string | null;
  reason: string;
}

export interface ReportIntegritySummary {
  reportId: string;
  reportName: string;
  sourceLabel: string;
  capturedAt: string;
  productCount: number;
  duplicateCount: number;
  incompleteCount: number;
  integrityStatus: 'integro' | 'con_advertencias' | 'critico';
}

export interface DataQualityReport {
  totalProducts: number;
  productsWithoutIssues: number;
  productsWithWarnings: number;
  duplicateProductsCount: number;
  productsWithValidCompleteTags: number;
  productsWithCategoryLikeTags: number;
  productsWithTruncatedQueries: number;
  productsWithPriceIssues: number;
  totalIssues: number;
  issuesByDomain: Record<QualityDomain, number>;
  issues: QualityIssue[];
  reportIntegrity: ReportIntegritySummary[];
}

/**
 * Motor objetivo de Data Quality (Viselia 1.1).
 * Audita productos, etiquetas, consultas, precios e informes sin modificar valores originales.
 */
export function evaluateDataQuality(
  reports: Report[],
  products: Product[],
  tags: TagRecord[],
  queries: QueryRecord[]
): DataQualityReport {
  const issues: QualityIssue[] = [];
  let seq = 0;

  const pushIssue = (issue: Omit<QualityIssue, 'id'>) => {
    seq += 1;
    issues.push({ id: `dq_${seq}`, ...issue });
  };

  const tagsByProduct = new Map<string, TagRecord[]>();
  for (const t of tags) {
    if (!tagsByProduct.has(t.productId)) tagsByProduct.set(t.productId, []);
    tagsByProduct.get(t.productId)!.push(t);
  }

  const queriesByProduct = new Map<string, QueryRecord[]>();
  for (const q of queries) {
    if (!queriesByProduct.has(q.productId)) queriesByProduct.set(q.productId, []);
    queriesByProduct.get(q.productId)!.push(q);
  }

  const productsWithIssueSet = new Set<string>();
  let productsWithValidCompleteTags = 0;
  let productsWithPriceIssues = 0;

  for (const p of products) {
    const label = p.title.normalized ?? p.id;
    let hasPriceIssue = false;

    // 1. Productos: título, URL, duplicados
    if (p.title.status !== 'available') {
      productsWithIssueSet.add(p.id);
      pushIssue({
        domain: 'productos',
        severity: p.title.status === 'missing' ? 'error' : 'warning',
        entityId: p.id,
        entityLabel: label,
        field: 'title',
        status: p.title.status,
        originalValue: p.title.original,
        normalizedValue: p.title.normalized,
        reason: p.title.note ?? 'Título ausente o incompleto.',
      });
    }

    if (p.url.status !== 'available') {
      productsWithIssueSet.add(p.id);
      pushIssue({
        domain: 'productos',
        severity: p.url.status === 'invalid' ? 'error' : 'warning',
        entityId: p.id,
        entityLabel: label,
        field: 'url',
        status: p.url.status,
        originalValue: p.url.original,
        normalizedValue: p.url.normalized,
        reason: p.url.note ?? 'URL ausente o con formato no reconocido.',
      });
    }

    if (p.quality.isDuplicate) {
      productsWithIssueSet.add(p.id);
      pushIssue({
        domain: 'productos',
        severity: 'warning',
        entityId: p.id,
        entityLabel: label,
        field: 'duplicate',
        status: 'invalid',
        originalValue: p.url.original ?? p.title.original,
        normalizedValue: p.quality.duplicateOfProductId ?? null,
        reason: `Posible registro duplicado del producto ${p.quality.duplicateOfProductId ?? 'existente'}.`,
      });
    }

    // 2. Etiquetas: existencia, conteo, vacías, duplicados exactos, malformadas, truncamientos, categoría
    const pTags = tagsByProduct.get(p.id) ?? [];
    if (pTags.length === 0) {
      productsWithIssueSet.add(p.id);
      pushIssue({
        domain: 'etiquetas',
        severity: 'warning',
        entityId: p.id,
        entityLabel: label,
        field: 'tags',
        status: 'missing',
        originalValue: p.tagsMeta.originalRaw,
        normalizedValue: null,
        reason: 'El producto no contiene lista de etiquetas.',
      });
    } else {
      if (!p.tagsMeta.isTruncated) {
        productsWithValidCompleteTags += 1;
      } else {
        productsWithIssueSet.add(p.id);
        pushIssue({
          domain: 'etiquetas',
          severity: 'warning',
          entityId: p.id,
          entityLabel: label,
          field: 'tags',
          status: 'incomplete',
          originalValue: p.tagsMeta.originalRaw,
          normalizedValue: `${pTags.length} etiqueta(s)`,
          reason:
            p.tagsMeta.declaredCount !== null && pTags.length < p.tagsMeta.declaredCount
              ? `Lista de etiquetas truncada (${pTags.length} de ${p.tagsMeta.declaredCount} declaradas).`
              : 'Lista de etiquetas con indicador de truncamiento.',
        });
      }

      if (p.quality.hasCategoryLikeTags) {
        productsWithIssueSet.add(p.id);
        pushIssue({
          domain: 'etiquetas',
          severity: 'info',
          entityId: p.id,
          entityLabel: label,
          field: 'tags',
          status: 'available',
          originalValue: p.tagsMeta.originalRaw,
          normalizedValue: `${pTags.length} etiqueta(s)`,
          reason: `Lista reducida (${pTags.length} etiquetas) con etiquetas genéricas de categoría/taxonomía.`,
        });
      }

      // Duplicados exactos intra-producto
      const seen = new Set<string>();
      const dupes = new Set<string>();
      for (const t of pTags) {
        if (seen.has(t.normalized)) dupes.add(t.normalized);
        seen.add(t.normalized);
      }
      if (dupes.size > 0) {
        productsWithIssueSet.add(p.id);
        pushIssue({
          domain: 'etiquetas',
          severity: 'warning',
          entityId: p.id,
          entityLabel: label,
          field: 'tags_duplicates',
          status: 'available',
          originalValue: Array.from(dupes).join(', '),
          normalizedValue: Array.from(dupes).join(', '),
          reason: `${dupes.size} etiqueta(s) duplicada(s) exactamente dentro del mismo producto.`,
        });
      }

      if (p.tagsMeta.emptyCount > 0 || p.tagsMeta.malformedCount > 0) {
        productsWithIssueSet.add(p.id);
        pushIssue({
          domain: 'etiquetas',
          severity: 'warning',
          entityId: p.id,
          entityLabel: label,
          field: 'tags_format',
          status: 'unrecognized',
          originalValue: p.tagsMeta.originalRaw,
          normalizedValue: null,
          reason: `Se detectaron ${p.tagsMeta.emptyCount} elemento(s) vacío(s) y ${p.tagsMeta.malformedCount} malformado(s) en etiquetas.`,
        });
      }
    }

    // 3. Consultas: existencia, vacías, duplicados exactos, malformadas, truncamientos
    const pQueries = queriesByProduct.get(p.id) ?? [];
    if (pQueries.length === 0) {
      productsWithIssueSet.add(p.id);
      pushIssue({
        domain: 'consultas',
        severity: 'info',
        entityId: p.id,
        entityLabel: label,
        field: 'queries',
        status: 'missing',
        originalValue: p.queriesMeta.originalRaw,
        normalizedValue: null,
        reason: 'El producto no contiene consultas registradas.',
      });
    } else {
      if (p.queriesMeta.isTruncated || p.queriesMeta.truncatedFragmentCount > 0) {
        productsWithIssueSet.add(p.id);
        const declared = p.reportedQueryCount.normalized;
        pushIssue({
          domain: 'consultas',
          severity: 'warning',
          entityId: p.id,
          entityLabel: label,
          field: 'queries',
          status: 'incomplete',
          originalValue: declared !== null ? `Metadato original: ${declared}` : null,
          normalizedValue: `${pQueries.length} frase(s) extraídas (${p.queriesMeta.truncatedFragmentCount} truncada(s))`,
          reason:
            declared !== null && pQueries.length < declared
              ? `Lista parcial: ${pQueries.length} frases registradas frente al metadato original (${declared}); ${p.queriesMeta.truncatedFragmentCount} fragmento(s) truncado(s).`
              : `Se detectaron ${p.queriesMeta.truncatedFragmentCount} fragmento(s) de consulta truncados.`,
        });
      }

      const seenQ = new Set<string>();
      const dupeQ = new Set<string>();
      for (const q of pQueries) {
        if (seenQ.has(q.normalized)) dupeQ.add(q.normalized);
        seenQ.add(q.normalized);
      }
      if (dupeQ.size > 0) {
        productsWithIssueSet.add(p.id);
        pushIssue({
          domain: 'consultas',
          severity: 'info',
          entityId: p.id,
          entityLabel: label,
          field: 'queries_duplicates',
          status: 'available',
          originalValue: Array.from(dupeQ).slice(0, 5).join(', '),
          normalizedValue: `${dupeQ.size} duplicada(s)`,
          reason: `${dupeQ.size} consulta(s) repetida(s) exactamente dentro del mismo producto.`,
        });
      }

      if (p.queriesMeta.malformedCount > 0 || p.queriesMeta.emptyCount > 0) {
        productsWithIssueSet.add(p.id);
        pushIssue({
          domain: 'consultas',
          severity: 'warning',
          entityId: p.id,
          entityLabel: label,
          field: 'queries_format',
          status: 'unrecognized',
          originalValue: null,
          normalizedValue: `${p.queriesMeta.malformedCount} malformada(s), ${p.queriesMeta.emptyCount} vacía(s)`,
          reason: 'Se detectaron comillas desbalanceadas o puntuación malformada en la lista de consultas.',
        });
      }
    }

    // 4. Precios: formato, moneda, negativos, original vs actual, coherencia descuento
    if (p.currentPrice.status !== 'available') {
      hasPriceIssue = true;
      productsWithIssueSet.add(p.id);
      pushIssue({
        domain: 'precios',
        severity: p.currentPrice.status === 'invalid' ? 'error' : 'warning',
        entityId: p.id,
        entityLabel: label,
        field: 'currentPrice',
        status: p.currentPrice.status,
        originalValue: p.currentPrice.original,
        normalizedValue: null,
        reason: p.currentPrice.note ?? 'Precio actual ausente o no reconocido (no se convierte en 0).',
      });
    }

    if (p.currentPrice.status === 'available' && p.currency.status !== 'available') {
      hasPriceIssue = true;
      productsWithIssueSet.add(p.id);
      pushIssue({
        domain: 'precios',
        severity: 'warning',
        entityId: p.id,
        entityLabel: label,
        field: 'currency',
        status: p.currency.status,
        originalValue: p.currentPrice.original,
        normalizedValue: null,
        reason: 'Precio presente sin moneda identificable.',
      });
    }

    if (
      p.currentPrice.status === 'available' &&
      p.originalPrice.status === 'available' &&
      p.currentPrice.normalized !== null &&
      p.originalPrice.normalized !== null
    ) {
      if (p.originalPrice.normalized < p.currentPrice.normalized) {
        hasPriceIssue = true;
        productsWithIssueSet.add(p.id);
        pushIssue({
          domain: 'precios',
          severity: 'error',
          entityId: p.id,
          entityLabel: label,
          field: 'originalPrice',
          status: 'invalid',
          originalValue: `${p.originalPrice.original} vs ${p.currentPrice.original}`,
          normalizedValue: `${p.originalPrice.normalized} < ${p.currentPrice.normalized}`,
          reason: 'El precio original es menor que el precio actual.',
        });
      } else if (
        p.discountPercent.status === 'available' &&
        p.discountPercent.normalized !== null &&
        p.originalPrice.normalized > 0
      ) {
        const expected =
          ((p.originalPrice.normalized - p.currentPrice.normalized) / p.originalPrice.normalized) * 100;
        if (Math.abs(expected - p.discountPercent.normalized) > 2.5) {
          hasPriceIssue = true;
          productsWithIssueSet.add(p.id);
          pushIssue({
            domain: 'precios',
            severity: 'warning',
            entityId: p.id,
            entityLabel: label,
            field: 'discountPercent',
            status: 'invalid',
            originalValue: p.discountPercent.original,
            normalizedValue: `${Math.round(expected)}% calculado`,
            reason: `El descuento declarado (${p.discountPercent.normalized}%) no coincide con la diferencia entre precio original y actual (${Math.round(expected)}%).`,
          });
        }
      }
    }

    if (hasPriceIssue) productsWithPriceIssues += 1;
  }

  // 5. Informes: fecha de captura, fuente, conteo, duplicados, integridad
  const reportIntegrity: ReportIntegritySummary[] = reports.map((r) => {
    const repProds = products.filter((p) => p.reportId === r.id);
    const missingCapture = !r.capturedAt || r.capturedAt.trim() === '';
    const missingSource = !r.sourceLabel || r.sourceLabel.trim() === '';

    if (missingCapture) {
      pushIssue({
        domain: 'informes',
        severity: 'warning',
        entityId: r.id,
        entityLabel: r.name,
        field: 'capturedAt',
        status: 'missing',
        originalValue: r.capturedAt,
        normalizedValue: null,
        reason: 'El informe no registra fecha de captura.',
      });
    }
    if (missingSource) {
      pushIssue({
        domain: 'informes',
        severity: 'warning',
        entityId: r.id,
        entityLabel: r.name,
        field: 'sourceLabel',
        status: 'missing',
        originalValue: r.sourceLabel,
        normalizedValue: null,
        reason: 'El informe no especifica fuente de origen.',
      });
    }

    const dupes = repProds.filter((p) => p.quality.isDuplicate).length;
    const incompletes = repProds.filter((p) => p.quality.isIncomplete).length;
    const hasCritical = repProds.some((p) => p.quality.hasInvalidFields || p.title.status === 'missing');

    const integrityStatus: ReportIntegritySummary['integrityStatus'] = hasCritical
      ? 'critico'
      : dupes > 0 || incompletes > 0 || missingCapture || missingSource
        ? 'con_advertencias'
        : 'integro';

    return {
      reportId: r.id,
      reportName: r.name,
      sourceLabel: r.sourceLabel,
      capturedAt: r.capturedAt,
      productCount: repProds.length,
      duplicateCount: dupes,
      incompleteCount: incompletes,
      integrityStatus,
    };
  });

  const issuesByDomain: Record<QualityDomain, number> = {
    productos: 0,
    etiquetas: 0,
    consultas: 0,
    precios: 0,
    informes: 0,
  };
  for (const iss of issues) {
    issuesByDomain[iss.domain] += 1;
  }

  return {
    totalProducts: products.length,
    productsWithoutIssues: Math.max(0, products.length - productsWithIssueSet.size),
    productsWithWarnings: productsWithIssueSet.size,
    duplicateProductsCount: products.filter((p) => p.quality.isDuplicate).length,
    productsWithValidCompleteTags,
    productsWithCategoryLikeTags: products.filter((p) => p.quality.hasCategoryLikeTags).length,
    productsWithTruncatedQueries: products.filter((p) => p.queriesMeta.isTruncated).length,
    productsWithPriceIssues,
    totalIssues: issues.length,
    issuesByDomain,
    issues,
    reportIntegrity,
  };
}
