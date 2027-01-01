import type { Product } from '../types/domain';

export interface ProductPriceRow {
  productId: string;
  title: string;
  category: string | null;
  currency: string | null;
  currentPrice: number | null;
  currentPriceStatus: Product['currentPrice']['status'];
  originalPrice: number | null;
  originalPriceStatus: Product['originalPrice']['status'];
  priceDifference: number | null; // original - current
  declaredDiscountPct: number | null;
  declaredDiscountStatus: Product['discountPercent']['status'];
  calculatedDiscountPct: number | null;
  isDiscountCoherent: boolean | null;
}

export interface CurrencyPriceStats {
  currency: string;
  productCount: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  discountedCount: number;
  avgDeclaredDiscountPct: number | null;
  avgPriceDifference: number | null;
  distribution: Array<{ band: string; count: number }>;
}

export interface PricingIntelligenceSummary {
  totalProducts: number;
  productsWithValidPrice: number;
  productsMissingOrInvalidPrice: number;
  currenciesDetected: string[];
  categoriesDetected: string[];
  hasMixedCategoriesWarning: boolean;
  hasMixedCurrenciesWarning: boolean;
  byCurrency: CurrencyPriceStats[];
  rows: ProductPriceRow[];
}

function computeMedian(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 100) / 100;
}

/**
 * Motor estadístico objetivo de precios (Viselia 1.1).
 * - Agrupa estrictamente por moneda (no mezcla monedas).
 * - Advierte si existen múltiples categorías mezcladas.
 * - Nunca convierte valores ausentes en cero ni infiere rentabilidad/ventas.
 */
export function analyzePricingIntelligence(products: Product[]): PricingIntelligenceSummary {
  const rows: ProductPriceRow[] = [];
  const byCurrencyMap = new Map<string, ProductPriceRow[]>();
  const categoriesSet = new Set<string>();
  let missingOrInvalid = 0;

  for (const p of products) {
    const cat = p.category.normalized;
    if (cat) categoriesSet.add(cat);

    const curr = p.currentPrice.status === 'available' ? p.currentPrice.normalized : null;
    const orig = p.originalPrice.status === 'available' ? p.originalPrice.normalized : null;
    const currency = p.currency.status === 'available' ? p.currency.normalized : null;

    const priceDifference =
      curr !== null && orig !== null ? Math.round((orig - curr) * 100) / 100 : null;

    const calculatedDiscountPct =
      curr !== null && orig !== null && orig > 0
        ? Math.round(((orig - curr) / orig) * 1000) / 10
        : null;

    const declaredDiscountPct =
      p.discountPercent.status === 'available' || p.discountPercent.status === 'not_applicable'
        ? p.discountPercent.normalized
        : null;

    const isDiscountCoherent =
      declaredDiscountPct !== null && calculatedDiscountPct !== null
        ? Math.abs(declaredDiscountPct - calculatedDiscountPct) <= 2.5
        : null;

    const row: ProductPriceRow = {
      productId: p.id,
      title: p.title.normalized ?? p.id,
      category: cat,
      currency,
      currentPrice: curr,
      currentPriceStatus: p.currentPrice.status,
      originalPrice: orig,
      originalPriceStatus: p.originalPrice.status,
      priceDifference,
      declaredDiscountPct,
      declaredDiscountStatus: p.discountPercent.status,
      calculatedDiscountPct,
      isDiscountCoherent,
    };

    rows.push(row);

    if (curr !== null) {
      const currKey = currency ?? 'SIN_MONEDA';
      if (!byCurrencyMap.has(currKey)) byCurrencyMap.set(currKey, []);
      byCurrencyMap.get(currKey)!.push(row);
    } else {
      missingOrInvalid += 1;
    }
  }

  const bandDefs = [
    { label: '< 10', min: 0, max: 10 },
    { label: '10 – 15', min: 10, max: 15 },
    { label: '15 – 20', min: 15, max: 20 },
    { label: '20 – 30', min: 20, max: 30 },
    { label: '30 – 50', min: 30, max: 50 },
    { label: '50+', min: 50, max: Number.POSITIVE_INFINITY },
  ];

  const byCurrency: CurrencyPriceStats[] = Array.from(byCurrencyMap.entries())
    .map(([currency, list]) => {
      const vals = list
        .map((r) => r.currentPrice as number)
        .sort((a, b) => a - b);
      const mean = Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 100) / 100;
      const median = computeMedian(vals);

      const declaredDiscounts = list
        .map((r) => r.declaredDiscountPct)
        .filter((d): d is number => d !== null);
      const positiveDiscounts = declaredDiscounts.filter((d) => d > 0);

      const diffs = list
        .map((r) => r.priceDifference)
        .filter((d): d is number => d !== null);

      const distribution = bandDefs.map((b) => ({
        band: `${b.label} ${currency === 'SIN_MONEDA' ? '' : currency}`.trim(),
        count: vals.filter((v) => v >= b.min && v < b.max).length,
      }));

      return {
        currency,
        productCount: vals.length,
        min: vals[0],
        max: vals[vals.length - 1],
        mean,
        median,
        discountedCount: positiveDiscounts.length,
        avgDeclaredDiscountPct:
          declaredDiscounts.length > 0
            ? Math.round((declaredDiscounts.reduce((s, v) => s + v, 0) / declaredDiscounts.length) * 10) / 10
            : null,
        avgPriceDifference:
          diffs.length > 0
            ? Math.round((diffs.reduce((s, v) => s + v, 0) / diffs.length) * 100) / 100
            : null,
        distribution,
      };
    })
    .sort((a, b) => b.productCount - a.productCount || a.currency.localeCompare(b.currency));

  const currenciesDetected = byCurrency
    .map((c) => c.currency)
    .filter((c) => c !== 'SIN_MONEDA');

  return {
    totalProducts: products.length,
    productsWithValidPrice: products.length - missingOrInvalid,
    productsMissingOrInvalidPrice: missingOrInvalid,
    currenciesDetected,
    categoriesDetected: Array.from(categoriesSet).sort(),
    hasMixedCategoriesWarning: categoriesSet.size > 1,
    hasMixedCurrenciesWarning: byCurrency.length > 1,
    byCurrency,
    rows,
  };
}
