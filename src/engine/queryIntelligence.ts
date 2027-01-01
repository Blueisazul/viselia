import type { Product, QueryRecord } from '../types/domain';
import { detectLanguageHeuristic, normalizeConservative } from './normalizer';

export interface ObservedQuerySummaryRow {
  normalized: string;
  originalPhrases: string[];
  totalOccurrences: number;
  productCount: number;
  productIds: string[];
  reportIds: string[];
  language: string | null;
  isShared: boolean;
  isExclusive: boolean;
  hasDuplicateWithinProduct: boolean;
  hasTruncatedFragment: boolean;
}

export interface ProductQueryOverview {
  productId: string;
  title: string;
  storedPhraseCount: number;
  distinctPhraseCount: number;
  exactDuplicateCount: number;
  truncatedFragmentCount: number;
  reportedMetadataCount: number | null; // Metadato original (no representa clics ni demanda)
  isIncomplete: boolean;
}

export interface QueryIntelligenceSummary {
  totalStoredPhrases: number;
  uniquePhraseCount: number;
  sharedQueryCount: number;
  exclusiveQueryCount: number;
  truncatedFragmentCount: number;
  productsWithQueries: number;
  productsWithIncompleteQueries: number;
  languageDistribution: Array<{ language: string; count: number }>;
  queries: ObservedQuerySummaryRow[];
  byProduct: ProductQueryOverview[];
}

/**
 * Query Intelligence 1.1:
 * Organización y estadística objetiva de Click Queries registradas.
 * - Conserva frases originales tal como aparecen (sin completar truncamientos).
 * - Sin puntuaciones de demanda, tráfico, volumen ni consultas artificiales.
 */
export function analyzeQueryIntelligence(
  products: Product[],
  queryRecords: QueryRecord[]
): QueryIntelligenceSummary {
  interface QueryAcc {
    normalized: string;
    originals: Set<string>;
    occurrences: number;
    productCounts: Map<string, number>;
    reportIds: Set<string>;
    languages: Map<string, number>;
    hasTruncatedFragment: boolean;
  }

  const accMap = new Map<string, QueryAcc>();
  const recordsByProduct = new Map<string, QueryRecord[]>();
  let truncatedFragmentCount = 0;

  for (const rec of queryRecords) {
    if (!recordsByProduct.has(rec.productId)) recordsByProduct.set(rec.productId, []);
    recordsByProduct.get(rec.productId)!.push(rec);

    if (rec.isTruncatedFragment) truncatedFragmentCount += 1;

    const norm = normalizeConservative(rec.normalized);
    if (!norm) continue;

    let acc = accMap.get(norm);
    if (!acc) {
      acc = {
        normalized: norm,
        originals: new Set(),
        occurrences: 0,
        productCounts: new Map(),
        reportIds: new Set(),
        languages: new Map(),
        hasTruncatedFragment: false,
      };
      accMap.set(norm, acc);
    }

    acc.originals.add(rec.original);
    acc.occurrences += 1;
    acc.productCounts.set(rec.productId, (acc.productCounts.get(rec.productId) ?? 0) + 1);
    acc.reportIds.add(rec.reportId);
    if (rec.isTruncatedFragment) acc.hasTruncatedFragment = true;

    const lang = rec.detectedLanguage ?? detectLanguageHeuristic(norm);
    if (lang) {
      acc.languages.set(lang, (acc.languages.get(lang) ?? 0) + 1);
    }
  }

  const queries: ObservedQuerySummaryRow[] = Array.from(accMap.values())
    .map((acc) => {
      const productIds = Array.from(acc.productCounts.keys()).sort();
      const hasDuplicateWithinProduct = Array.from(acc.productCounts.values()).some((c) => c > 1);
      const dominantLang =
        Array.from(acc.languages.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

      return {
        normalized: acc.normalized,
        originalPhrases: Array.from(acc.originals).sort(),
        totalOccurrences: acc.occurrences,
        productCount: productIds.length,
        productIds,
        reportIds: Array.from(acc.reportIds).sort(),
        language: dominantLang,
        isShared: productIds.length >= 2,
        isExclusive: productIds.length === 1,
        hasDuplicateWithinProduct,
        hasTruncatedFragment: acc.hasTruncatedFragment,
      };
    })
    .sort(
      (a, b) =>
        b.productCount - a.productCount ||
        b.totalOccurrences - a.totalOccurrences ||
        a.normalized.localeCompare(b.normalized)
    );

  // Idiomas
  const langCounts = new Map<string, number>();
  for (const q of queries) {
    const l = q.language ?? 'no identificado';
    langCounts.set(l, (langCounts.get(l) ?? 0) + 1);
  }
  const languageDistribution = Array.from(langCounts.entries())
    .map(([language, count]) => ({ language, count }))
    .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));

  // Resumen por producto
  const byProduct: ProductQueryOverview[] = products.map((p) => {
    const list = recordsByProduct.get(p.id) ?? [];
    const distinct = new Set(list.map((q) => normalizeConservative(q.normalized)).filter(Boolean));
    const exactDuplicateCount = Math.max(0, list.length - distinct.size);
    const truncCount = list.filter((q) => q.isTruncatedFragment).length;

    return {
      productId: p.id,
      title: p.title.normalized ?? p.id,
      storedPhraseCount: list.length,
      distinctPhraseCount: distinct.size,
      exactDuplicateCount,
      truncatedFragmentCount: truncCount,
      reportedMetadataCount: p.reportedQueryCount.normalized,
      isIncomplete: p.queriesMeta.isTruncated || truncCount > 0,
    };
  });

  return {
    totalStoredPhrases: queryRecords.length,
    uniquePhraseCount: queries.length,
    sharedQueryCount: queries.filter((q) => q.isShared).length,
    exclusiveQueryCount: queries.filter((q) => q.isExclusive).length,
    truncatedFragmentCount,
    productsWithQueries: byProduct.filter((b) => b.storedPhraseCount > 0).length,
    productsWithIncompleteQueries: byProduct.filter((b) => b.isIncomplete).length,
    languageDistribution,
    queries,
    byProduct,
  };
}
