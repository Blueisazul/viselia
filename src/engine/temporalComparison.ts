import type { Product, QueryRecord, Report, TagRecord } from '../types/domain';
import { analyzeTagIntelligence } from './tagIntelligence';
import { analyzeQueryIntelligence } from './queryIntelligence';
import { analyzePricingIntelligence } from './pricingIntelligence';
import { normalizeTextKey } from './normalizer';

export interface TemporalTagShift {
  tag: string;
  coverageA: number;
  coverageB: number;
  deltaPctPoints: number;
}

export interface TemporalComparisonResult {
  reportA: Report;
  reportB: Report;
  sampleSizeA: number;
  sampleSizeB: number;
  sampleSizeChanged: boolean;
  productsSharedCount: number;
  productsAddedInB: number;
  productsRemovedFromA: number;
  uniqueTagsA: number;
  uniqueTagsB: number;
  newTagsInB: string[];
  droppedTagsFromA: string[];
  topTagCoverageShifts: TemporalTagShift[];
  cooccurringPairsA: number;
  cooccurringPairsB: number;
  uniqueQueriesA: number;
  uniqueQueriesB: number;
  newQueriesInBCount: number;
  pricingComparison: Array<{
    currency: string;
    meanA: number | null;
    meanB: number | null;
    medianA: number | null;
    medianB: number | null;
  }>;
  methodologicalNote: string;
}

function productSignature(p: Product): string {
  if (p.url.normalized) return `url:${p.url.normalized.toLowerCase()}`;
  return `title:${normalizeTextKey(p.title.normalized ?? p.id)}`;
}

/**
 * Comparación temporal objetiva entre dos capturas (Report A vs Report B).
 * Utiliza porcentajes de cobertura cuando cambia el tamaño de la muestra y nunca
 * interpreta cambios de frecuencia como crecimiento de demanda.
 */
export function compareReportsTemporally(
  reportA: Report,
  reportB: Report,
  allProducts: Product[],
  allTags: TagRecord[],
  allQueries: QueryRecord[]
): TemporalComparisonResult {
  const prodsA = allProducts.filter((p) => p.reportId === reportA.id);
  const prodsB = allProducts.filter((p) => p.reportId === reportB.id);
  const tagsA = allTags.filter((t) => t.reportId === reportA.id);
  const tagsB = allTags.filter((t) => t.reportId === reportB.id);
  const queriesA = allQueries.filter((q) => q.reportId === reportA.id);
  const queriesB = allQueries.filter((q) => q.reportId === reportB.id);

  // Composición de productos
  const sigsA = new Set(prodsA.map(productSignature));
  const sigsB = new Set(prodsB.map(productSignature));
  let sharedProds = 0;
  for (const s of sigsB) {
    if (sigsA.has(s)) sharedProds += 1;
  }

  // Etiquetas y coocurrencias
  const tagIntelA = analyzeTagIntelligence(prodsA, tagsA);
  const tagIntelB = analyzeTagIntelligence(prodsB, tagsB);

  const covMapA = new Map(tagIntelA.tags.map((t) => [t.normalized, t.coveragePct ?? 0]));
  const covMapB = new Map(tagIntelB.tags.map((t) => [t.normalized, t.coveragePct ?? 0]));

  const allTagKeys = new Set([...covMapA.keys(), ...covMapB.keys()]);
  const newTagsInB = Array.from(covMapB.keys()).filter((k) => !covMapA.has(k)).sort();
  const droppedTagsFromA = Array.from(covMapA.keys()).filter((k) => !covMapB.has(k)).sort();

  const shifts: TemporalTagShift[] = Array.from(allTagKeys)
    .map((tag) => {
      const cA = covMapA.get(tag) ?? 0;
      const cB = covMapB.get(tag) ?? 0;
      return {
        tag,
        coverageA: cA,
        coverageB: cB,
        deltaPctPoints: Math.round((cB - cA) * 10) / 10,
      };
    })
    .filter((s) => s.deltaPctPoints !== 0)
    .sort((a, b) => Math.abs(b.deltaPctPoints) - Math.abs(a.deltaPctPoints) || a.tag.localeCompare(b.tag))
    .slice(0, 15);

  // Consultas
  const qIntelA = analyzeQueryIntelligence(prodsA, queriesA);
  const qIntelB = analyzeQueryIntelligence(prodsB, queriesB);
  const qSetA = new Set(qIntelA.queries.map((q) => q.normalized));
  const newQueriesInBCount = qIntelB.queries.filter((q) => !qSetA.has(q.normalized)).length;

  // Precios por moneda
  const priceA = analyzePricingIntelligence(prodsA);
  const priceB = analyzePricingIntelligence(prodsB);
  const currencies = new Set([
    ...priceA.byCurrency.map((c) => c.currency),
    ...priceB.byCurrency.map((c) => c.currency),
  ]);
  const pricingComparison = Array.from(currencies)
    .sort()
    .map((currency) => {
      const a = priceA.byCurrency.find((c) => c.currency === currency);
      const b = priceB.byCurrency.find((c) => c.currency === currency);
      return {
        currency,
        meanA: a?.mean ?? null,
        meanB: b?.mean ?? null,
        medianA: a?.median ?? null,
        medianB: b?.median ?? null,
      };
    });

  return {
    reportA,
    reportB,
    sampleSizeA: prodsA.length,
    sampleSizeB: prodsB.length,
    sampleSizeChanged: prodsA.length !== prodsB.length,
    productsSharedCount: sharedProds,
    productsAddedInB: Math.max(0, sigsB.size - sharedProds),
    productsRemovedFromA: Math.max(0, sigsA.size - sharedProds),
    uniqueTagsA: tagIntelA.uniqueTagCount,
    uniqueTagsB: tagIntelB.uniqueTagCount,
    newTagsInB,
    droppedTagsFromA,
    topTagCoverageShifts: shifts,
    cooccurringPairsA: tagIntelA.cooccurrences.pairs.length,
    cooccurringPairsB: tagIntelB.cooccurrences.pairs.length,
    uniqueQueriesA: qIntelA.uniquePhraseCount,
    uniqueQueriesB: qIntelB.uniquePhraseCount,
    newQueriesInBCount,
    pricingComparison,
    methodologicalNote:
      'Las variaciones mostradas en puntos porcentuales describen cambios en la composición de las capturas comparadas; no demuestran crecimiento ni caída de demanda del mercado.',
  };
}
