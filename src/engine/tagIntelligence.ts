import type { Product, TagRecord } from '../types/domain';
import { levenshteinDistance, normalizeConservative, normalizeTextKey } from './normalizer';

export type CoverageBand = 'alta' | 'intermedia' | 'baja' | 'exclusiva';

export const COVERAGE_BAND_LABELS: Record<CoverageBand, string> = {
  alta: 'Mayor cobertura (≥ 50%)',
  intermedia: 'Cobertura intermedia (20–49%)',
  baja: 'Baja cobertura (< 20%, ≥ 2 prod.)',
  exclusiva: 'Exclusiva (1 producto)',
};

export interface AnalyzedTag {
  rank: number;
  normalized: string;
  originalVariants: string[];
  totalOccurrences: number;     // Apariciones originales totales (incluye repeticiones intra-producto)
  productCount: number;         // Productos únicos que utilizan la etiqueta (sin doble conteo)
  coveragePct: number | null;   // productCount / denominatorValidProducts * 100
  productIds: string[];
  reportIds: string[];
  coverageBand: CoverageBand;
  hasTruncatedSources: boolean;
}

export interface SuggestedVariantMatch {
  tagA: string;
  tagB: string;
  distance: number;
  note: string;
}

export interface TagCooccurrence {
  size: 2 | 3 | 4;
  tags: string[];
  productCount: number;
  coveragePct: number | null;
  productIds: string[];
}

export interface ProductTagComparison {
  productAId: string;
  productATitle: string;
  productBId: string;
  productBTitle: string;
  sharedTags: string[];
  sharedCount: number;
  exclusiveToA: string[];
  exclusiveToB: string[];
  unionCount: number;
  jaccardSimilarity: number; // 0..1 (4 decimals)
  matchPercentage: number;   // 0..100 (1 decimal)
}

export interface ExcludedProductComparison {
  productId: string;
  title: string;
  reason: string;
}

export interface TagCooccurrenceMatrix {
  labels: string[];
  matrix: number[][]; // matrix[i][j] = número de productos válidos que contienen labels[i] y labels[j]
}

export interface TagIntelligenceSummary {
  totalProducts: number;
  /** Denominador documentado para cobertura: productos con listas de etiquetas válidas y completas */
  coverageDenominator: number;
  coverageDenominatorNote: string;
  totalTagOccurrences: number;
  uniqueTagCount: number;
  productsWithTruncatedTags: number;
  productsWithCategoryLikeTags: number;
  avgTagsPerCompleteProduct: number | null;

  tags: AnalyzedTag[];
  byCoverageBand: Record<CoverageBand, AnalyzedTag[]>;
  suggestedVariants: SuggestedVariantMatch[];

  cooccurrences: {
    pairs: TagCooccurrence[];
    triplets: TagCooccurrence[];
    quadruplets: TagCooccurrence[];
  };
  cooccurrenceMatrix: TagCooccurrenceMatrix;

  comparisons: ProductTagComparison[];
  top3ProductPairs: ProductTagComparison[];
  excludedFromComparison: ExcludedProductComparison[];

  distributionHistogram: Array<{ bucket: string; productCount: number }>;
  duplicateTagsByProduct: Array<{ productId: string; title: string; duplicates: string[] }>;
}

/**
 * Motor estadístico objetivo Tag Intelligence 1.1.
 * - Normalización conservadora sin fusión automática de sinónimos.
 * - Cobertura calculada sobre productos con listas válidas y completas (denominador documentado).
 * - Coocurrencia de pares, tríos y cuartetos acotada y determinista.
 * - Similitud Jaccard entre productos válidos con ordenamiento determinista y Top 3.
 * - Sin clasificaciones valorativas ("buena", "mala", "irrelevante", "comercial").
 */
export function analyzeTagIntelligence(
  products: Product[],
  tagRecords: TagRecord[]
): TagIntelligenceSummary {
  const tagsByProduct = new Map<string, TagRecord[]>();
  for (const t of tagRecords) {
    if (!tagsByProduct.has(t.productId)) tagsByProduct.set(t.productId, []);
    tagsByProduct.get(t.productId)!.push(t);
  }

  // Determinar productos con lista de etiquetas válida y completa para el denominador de cobertura y Jaccard
  const validCompleteProductIds = new Set<string>();
  const excludedFromComparison: ExcludedProductComparison[] = [];
  const uniqueTagsByValidProduct = new Map<string, Set<string>>();

  const buckets: Record<string, number> = {
    '0 (ausentes)': 0,
    '1–4 etiquetas': 0,
    '5–10 etiquetas': 0,
    '11–13 etiquetas': 0,
    '14+ etiquetas': 0,
  };

  const duplicateTagsByProduct: Array<{ productId: string; title: string; duplicates: string[] }> = [];
  let completeTagSum = 0;

  for (const p of products) {
    const pTags = tagsByProduct.get(p.id) ?? [];
    const title = p.title.normalized ?? p.id;
    const count = pTags.length;

    if (count === 0) buckets['0 (ausentes)'] += 1;
    else if (count <= 4) buckets['1–4 etiquetas'] += 1;
    else if (count <= 10) buckets['5–10 etiquetas'] += 1;
    else if (count <= 13) buckets['11–13 etiquetas'] += 1;
    else buckets['14+ etiquetas'] += 1;

    // Detectar duplicados exactos intra-producto
    const seen = new Set<string>();
    const dupes = new Set<string>();
    for (const rec of pTags) {
      const norm = normalizeConservative(rec.normalized);
      if (!norm) continue;
      if (seen.has(norm)) dupes.add(norm);
      seen.add(norm);
    }
    if (dupes.size > 0) {
      duplicateTagsByProduct.push({
        productId: p.id,
        title,
        duplicates: Array.from(dupes).sort(),
      });
    }

    if (count === 0) {
      excludedFromComparison.push({
        productId: p.id,
        title,
        reason: 'Sin lista de etiquetas registrada.',
      });
    } else if (p.tagsMeta.isTruncated) {
      excludedFromComparison.push({
        productId: p.id,
        title,
        reason: 'Lista de etiquetas incompleta o truncada.',
      });
    } else {
      validCompleteProductIds.add(p.id);
      uniqueTagsByValidProduct.set(p.id, seen);
      completeTagSum += count;
    }
  }

  const coverageDenominator = validCompleteProductIds.size;
  const coverageDenominatorNote = `Cobertura = (productos únicos que usan la etiqueta / ${coverageDenominator} producto(s) con lista de etiquetas válida y completa) × 100.`;

  // Agregar etiquetas de forma conservadora (clave = normalizeConservative)
  interface TagAcc {
    normalized: string;
    originals: Set<string>;
    totalOccurrences: number;
    allProductIds: Set<string>;
    validProductIds: Set<string>;
    reportIds: Set<string>;
    hasTruncatedSources: boolean;
  }

  const accMap = new Map<string, TagAcc>();
  for (const rec of tagRecords) {
    const norm = normalizeConservative(rec.normalized);
    if (!norm) continue;

    let acc = accMap.get(norm);
    if (!acc) {
      acc = {
        normalized: norm,
        originals: new Set(),
        totalOccurrences: 0,
        allProductIds: new Set(),
        validProductIds: new Set(),
        reportIds: new Set(),
        hasTruncatedSources: false,
      };
      accMap.set(norm, acc);
    }

    acc.originals.add(rec.original);
    acc.totalOccurrences += 1;
    acc.allProductIds.add(rec.productId);
    if (validCompleteProductIds.has(rec.productId)) {
      acc.validProductIds.add(rec.productId);
    }
    acc.reportIds.add(rec.reportId);
    if (rec.isFromTruncatedList) acc.hasTruncatedSources = true;
  }

  const analyzedTags: AnalyzedTag[] = Array.from(accMap.values())
    .map((acc) => {
      const productCount = acc.allProductIds.size;
      const validCount = acc.validProductIds.size;
      const coveragePct =
        coverageDenominator > 0
          ? Math.round((validCount / coverageDenominator) * 1000) / 10
          : null;

      let coverageBand: CoverageBand;
      if (productCount <= 1) {
        coverageBand = 'exclusiva';
      } else if (coveragePct !== null && coveragePct >= 50) {
        coverageBand = 'alta';
      } else if (coveragePct !== null && coveragePct >= 20) {
        coverageBand = 'intermedia';
      } else {
        coverageBand = 'baja';
      }

      return {
        rank: 0,
        normalized: acc.normalized,
        originalVariants: Array.from(acc.originals).sort(),
        totalOccurrences: acc.totalOccurrences,
        productCount,
        coveragePct,
        productIds: Array.from(acc.allProductIds),
        reportIds: Array.from(acc.reportIds),
        coverageBand,
        hasTruncatedSources: acc.hasTruncatedSources,
      };
    })
    .sort(
      (a, b) =>
        b.productCount - a.productCount ||
        b.totalOccurrences - a.totalOccurrences ||
        a.normalized.localeCompare(b.normalized)
    );

  analyzedTags.forEach((t, idx) => {
    t.rank = idx + 1;
  });

  const byCoverageBand: Record<CoverageBand, AnalyzedTag[]> = {
    alta: analyzedTags.filter((t) => t.coverageBand === 'alta'),
    intermedia: analyzedTags.filter((t) => t.coverageBand === 'intermedia'),
    baja: analyzedTags.filter((t) => t.coverageBand === 'baja'),
    exclusiva: analyzedTags.filter((t) => t.coverageBand === 'exclusiva'),
  };

  // Coincidencias sugeridas (sin fusionar automáticamente)
  const suggestedVariants: SuggestedVariantMatch[] = [];
  const seenPairs = new Set<string>();
  const sampleForVariants = analyzedTags.slice(0, 150);

  for (let i = 0; i < sampleForVariants.length; i++) {
    for (let j = i + 1; j < sampleForVariants.length; j++) {
      const a = sampleForVariants[i];
      const b = sampleForVariants[j];
      const keyA = normalizeTextKey(a.normalized);
      const keyB = normalizeTextKey(b.normalized);
      if (keyA.length < 4 || keyB.length < 4) continue;

      const pairKey = [a.normalized, b.normalized].sort().join('||');
      if (seenPairs.has(pairKey)) continue;

      const dist = levenshteinDistance(keyA, keyB);
      const maxDist = Math.min(keyA.length, keyB.length) >= 9 ? 2 : 1;
      if (dist <= maxDist) {
        seenPairs.add(pairKey);
        suggestedVariants.push({
          tagA: a.normalized,
          tagB: b.normalized,
          distance: dist,
          note:
            dist === 0
              ? 'Difieren únicamente en puntuación o acentuación (no fusionadas automáticamente).'
              : `Distancia ortográfica de ${dist} carácter(es) (coincidencia sugerida, no confirmada).`,
        });
      }
    }
  }

  // Coocurrencias (pares, tríos y cuartetos acotados a etiquetas con productCount >= 2 para evitar explosión combinatoria)
  const recurringTags = analyzedTags.filter((t) => t.productCount >= 2).map((t) => t.normalized);
  const recurringSet = new Set(recurringTags);

  const pairMap = new Map<string, Set<string>>();
  const tripletMap = new Map<string, Set<string>>();
  const quadMap = new Map<string, Set<string>>();

  for (const [productId, tagSet] of uniqueTagsByValidProduct.entries()) {
    const filtered = Array.from(tagSet)
      .filter((t) => recurringSet.has(t))
      .sort();

    // Pares (size 2)
    for (let i = 0; i < filtered.length; i++) {
      for (let j = i + 1; j < filtered.length; j++) {
        const key = `${filtered[i]}|||${filtered[j]}`;
        if (!pairMap.has(key)) pairMap.set(key, new Set());
        pairMap.get(key)!.add(productId);
      }
    }

    // Tríos (size 3) — acotado si el producto tiene <= 20 etiquetas recurrentes
    const cappedForTriplets = filtered.slice(0, 20);
    for (let i = 0; i < cappedForTriplets.length; i++) {
      for (let j = i + 1; j < cappedForTriplets.length; j++) {
        for (let k = j + 1; k < cappedForTriplets.length; k++) {
          const key = `${cappedForTriplets[i]}|||${cappedForTriplets[j]}|||${cappedForTriplets[k]}`;
          if (!tripletMap.has(key)) tripletMap.set(key, new Set());
          tripletMap.get(key)!.add(productId);
        }
      }
    }

    // Cuartetos (size 4) — acotado a máx 15 etiquetas recurrentes por producto
    const cappedForQuads = filtered.slice(0, 15);
    for (let i = 0; i < cappedForQuads.length; i++) {
      for (let j = i + 1; j < cappedForQuads.length; j++) {
        for (let k = j + 1; k < cappedForQuads.length; k++) {
          for (let l = k + 1; l < cappedForQuads.length; l++) {
            const key = `${cappedForQuads[i]}|||${cappedForQuads[j]}|||${cappedForQuads[k]}|||${cappedForQuads[l]}`;
            if (!quadMap.has(key)) quadMap.set(key, new Set());
            quadMap.get(key)!.add(productId);
          }
        }
      }
    }
  }

  const formatCooccurrences = (
    map: Map<string, Set<string>>,
    size: 2 | 3 | 4,
    limit: number
  ): TagCooccurrence[] =>
    Array.from(map.entries())
      .filter(([, pids]) => pids.size >= 2)
      .map(([key, pids]) => ({
        size,
        tags: key.split('|||'),
        productCount: pids.size,
        coveragePct:
          coverageDenominator > 0
            ? Math.round((pids.size / coverageDenominator) * 1000) / 10
            : null,
        productIds: Array.from(pids).sort(),
      }))
      .sort(
        (a, b) =>
          b.productCount - a.productCount || a.tags.join('|').localeCompare(b.tags.join('|'))
      )
      .slice(0, limit);

  const pairs = formatCooccurrences(pairMap, 2, 100);
  const triplets = formatCooccurrences(tripletMap, 3, 60);
  const quadruplets = formatCooccurrences(quadMap, 4, 40);

  // Matriz de coocurrencia (top 10 etiquetas)
  const matrixLabels = analyzedTags.slice(0, 10).map((t) => t.normalized);
  const matrix: number[][] = matrixLabels.map((labelA, i) =>
    matrixLabels.map((labelB, j) => {
      let count = 0;
      for (const tagSet of uniqueTagsByValidProduct.values()) {
        if (i === j ? tagSet.has(labelA) : tagSet.has(labelA) && tagSet.has(labelB)) {
          count += 1;
        }
      }
      return count;
    })
  );

  // Comparación Jaccard entre todos los pares de productos válidos y completos
  const validProducts = products.filter((p) => validCompleteProductIds.has(p.id));
  const comparisons: ProductTagComparison[] = [];

  for (let i = 0; i < validProducts.length; i++) {
    const pA = validProducts[i];
    const setA = uniqueTagsByValidProduct.get(pA.id) ?? new Set<string>();
    const titleA = pA.title.normalized ?? pA.id;

    for (let j = i + 1; j < validProducts.length; j++) {
      const pB = validProducts[j];
      const setB = uniqueTagsByValidProduct.get(pB.id) ?? new Set<string>();
      const titleB = pB.title.normalized ?? pB.id;

      const sharedTags: string[] = [];
      const exclusiveToA: string[] = [];
      const exclusiveToB: string[] = [];

      for (const t of setA) {
        if (setB.has(t)) sharedTags.push(t);
        else exclusiveToA.push(t);
      }
      for (const t of setB) {
        if (!setA.has(t)) exclusiveToB.push(t);
      }

      sharedTags.sort();
      exclusiveToA.sort();
      exclusiveToB.sort();

      const unionCount = sharedTags.length + exclusiveToA.length + exclusiveToB.length;
      const jaccard = unionCount > 0 ? Math.round((sharedTags.length / unionCount) * 10000) / 10000 : 0;
      const matchPercentage = Math.round(jaccard * 1000) / 10;

      comparisons.push({
        productAId: pA.id,
        productATitle: titleA,
        productBId: pB.id,
        productBTitle: titleB,
        sharedTags,
        sharedCount: sharedTags.length,
        exclusiveToA,
        exclusiveToB,
        unionCount,
        jaccardSimilarity: jaccard,
        matchPercentage,
      });
    }
  }

  // Orden determinista para empates: Jaccard DESC, compartidas DESC, título A ASC, título B ASC
  comparisons.sort(
    (a, b) =>
      b.jaccardSimilarity - a.jaccardSimilarity ||
      b.sharedCount - a.sharedCount ||
      a.productATitle.localeCompare(b.productATitle) ||
      a.productBTitle.localeCompare(b.productBTitle)
  );

  return {
    totalProducts: products.length,
    coverageDenominator,
    coverageDenominatorNote,
    totalTagOccurrences: tagRecords.length,
    uniqueTagCount: analyzedTags.length,
    productsWithTruncatedTags: products.filter((p) => p.tagsMeta.isTruncated).length,
    productsWithCategoryLikeTags: products.filter((p) => p.quality.hasCategoryLikeTags).length,
    avgTagsPerCompleteProduct:
      coverageDenominator > 0 ? Math.round((completeTagSum / coverageDenominator) * 10) / 10 : null,
    tags: analyzedTags,
    byCoverageBand,
    suggestedVariants,
    cooccurrences: { pairs, triplets, quadruplets },
    cooccurrenceMatrix: { labels: matrixLabels, matrix },
    comparisons,
    top3ProductPairs: comparisons.slice(0, 3),
    excludedFromComparison,
    distributionHistogram: Object.entries(buckets).map(([bucket, productCount]) => ({
      bucket,
      productCount,
    })),
    duplicateTagsByProduct,
  };
}
