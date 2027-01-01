import {
  SCHEMA_VERSION,
  type FieldMappingConfig,
  type ImportFormat,
  type ImportPreviewResult,
  type Product,
  type QueryRecord,
  type TagRecord,
  type TargetFieldKey,
} from '../../types/domain';
import {
  buildTextField,
  buildUrlField,
  createId,
  detectCurrency,
  detectLanguageHeuristic,
  normalizeTextKey,
  parseDiscountField,
  parseIntegerField,
  parsePriceField,
  parseTokenList,
} from '../normalizer';

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const FIELD_SYNONYMS: Record<Exclude<TargetFieldKey, 'ignore'>, string[]> = {
  title: [
    'title', 'titulo', 'título', 'name', 'nombre', 'producto', 'product', 'listing', 'item', 'articulo', 'artículo',
  ],
  url: [
    'url', 'link', 'enlace', 'href', 'referencia', 'product_url', 'product url', 'web', 'pagina', 'página',
  ],
  category: [
    'category', 'categoria', 'categoría', 'niche', 'nicho', 'section', 'seccion', 'sección', 'departamento', 'tipo', 'type',
  ],
  currentPrice: [
    'price', 'precio', 'current_price', 'current price', 'precio_actual', 'precio actual', 'sale_price', 'sale price', 'precio_oferta', 'precio oferta', 'valor', 'importe',
  ],
  originalPrice: [
    'original_price', 'original price', 'precio_original', 'precio original', 'regular_price', 'regular price', 'list_price', 'precio_anterior', 'precio anterior', 'pvp', 'before_price',
  ],
  discountPercent: [
    'discount', 'descuento', 'descuento mostrado', 'descuento_mostrado', 'discount_percent', 'descuento_porcentaje', 'off', 'rebaja', 'ahorro', 'promo',
  ],
  currency: [
    'currency', 'moneda', 'divisa', 'curr', 'currency_code',
  ],
  tags: [
    'tags', 'etiquetas', 'keywords', 'palabras clave', 'palabras_clave', 'tag_list', 'etiqueta',
  ],
  queries: [
    'queries', 'click queries', 'click_queries', 'consultas', 'search_terms', 'search terms', 'terminos', 'términos', 'consultas_asociadas', 'consultas asociadas', 'busquedas', 'búsquedas', 'frases',
  ],
  reportedQueryCount: [
    'query_count', 'query count', 'total_queries', 'total consultas', 'consultas_totales', 'num_consultas', 'numero_consultas', 'contador_consultas',
  ],
};

export function inferFieldMapping(columns: string[]): FieldMappingConfig {
  const mapping: FieldMappingConfig = {};
  const assignedTargets = new Set<TargetFieldKey>();

  for (const col of columns) {
    const key = normalizeTextKey(col).replace(/-/g, ' ');
    let matched: TargetFieldKey = 'ignore';

    // Exact synonym match first
    for (const [target, synonyms] of Object.entries(FIELD_SYNONYMS) as Array<
      [Exclude<TargetFieldKey, 'ignore'>, string[]]
    >) {
      if (assignedTargets.has(target)) continue;
      if (synonyms.some((s) => normalizeTextKey(s) === key)) {
        matched = target;
        break;
      }
    }

    // Substring match fallback
    if (matched === 'ignore') {
      for (const [target, synonyms] of Object.entries(FIELD_SYNONYMS) as Array<
        [Exclude<TargetFieldKey, 'ignore'>, string[]]
      >) {
        if (assignedTargets.has(target)) continue;
        if (synonyms.some((s) => key.includes(normalizeTextKey(s)))) {
          matched = target;
          break;
        }
      }
    }

    mapping[col] = matched;
    if (matched !== 'ignore') {
      assignedTargets.add(matched);
    }
  }

  return mapping;
}

export type RawRecord = Record<string, unknown>;

export interface BuildImportPreviewInput {
  projectId: string;
  format: ImportFormat;
  fileName: string | null;
  fileSizeBytes: number;
  reportName: string;
  sourceLabel: string;
  capturedAt: string;
  notes: string;
  rawRecords: RawRecord[];
  detectedColumns: string[];
  fieldMapping?: FieldMappingConfig;
  existingProducts?: Product[];
  parserErrors?: string[];
  parserWarnings?: string[];
}

export function buildImportPreview(input: BuildImportPreviewInput): ImportPreviewResult {
  const mapping = input.fieldMapping ?? inferFieldMapping(input.detectedColumns);
  const reportId = createId('rep');
  const importId = createId('imp');
  const importedAt = new Date().toISOString();

  const errors: string[] = [...(input.parserErrors ?? [])];
  const warnings: string[] = [...(input.parserWarnings ?? [])];

  // Índices para detectar duplicados contra productos existentes y dentro del mismo lote
  const seenUrls = new Map<string, string>();
  const seenTitles = new Map<string, string>();

  for (const existing of input.existingProducts ?? []) {
    if (existing.url.normalized) {
      seenUrls.set(existing.url.normalized.toLowerCase(), existing.id);
    }
    if (existing.title.normalized) {
      seenTitles.set(normalizeTextKey(existing.title.normalized), existing.id);
    }
  }

  const products: Product[] = [];
  const tags: TagRecord[] = [];
  const queries: QueryRecord[] = [];

  input.rawRecords.forEach((row, index) => {
    const mapped: Partial<Record<Exclude<TargetFieldKey, 'ignore'>, unknown>> = {};
    const extraFields: Record<string, string> = {};
    const declaredTagCountRaw = row['__declaredTagCount'];

    for (const [col, val] of Object.entries(row)) {
      if (col.startsWith('__')) continue;
      const target = mapping[col] ?? 'ignore';
      if (target === 'ignore') {
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          extraFields[col] = String(val);
        }
      } else if (mapped[target] === undefined || mapped[target] === null || mapped[target] === '') {
        mapped[target] = val;
      }
    }

    const title = buildTextField(mapped.title);
    const url = buildUrlField(mapped.url);
    const category = buildTextField(mapped.category);

    const parsedCurrent = parsePriceField(mapped.currentPrice);
    const parsedOriginal = parsePriceField(mapped.originalPrice);

    // Determinar moneda explícita o detectada desde los precios
    let currency = buildTextField(mapped.currency);
    if (currency.status === 'available' && currency.normalized) {
      const code = detectCurrency(currency.normalized) ?? currency.normalized.toUpperCase();
      currency = { ...currency, normalized: code };
    } else if (parsedCurrent.currency.status === 'available') {
      currency = parsedCurrent.currency;
    } else if (parsedOriginal.currency.status === 'available') {
      currency = parsedOriginal.currency;
    }

    const discountPercent = parseDiscountField(
      mapped.discountPercent,
      parsedCurrent.amount,
      parsedOriginal.amount
    );

    const reportedQueryCount = parseIntegerField(mapped.reportedQueryCount);
    const parsedTags = parseTokenList(mapped.tags);
    const parsedQueries = parseTokenList(mapped.queries);

    // Si el encabezado declaró más etiquetas o consultas que las extraídas, marcar como incompleto/truncado
    const declaredTagCount =
      typeof declaredTagCountRaw === 'number' && Number.isFinite(declaredTagCountRaw)
        ? declaredTagCountRaw
        : null;
    const tagsTruncated =
      parsedTags.isTruncated || (declaredTagCount !== null && parsedTags.items.length < declaredTagCount);
    const queriesTruncated =
      parsedQueries.isTruncated ||
      (reportedQueryCount.status === 'available' &&
        reportedQueryCount.normalized !== null &&
        parsedQueries.items.length < reportedQueryCount.normalized);

    // Si la fila está totalmente vacía, omitir con advertencia
    const hasAnyCoreData =
      title.status !== 'missing' ||
      url.status !== 'missing' ||
      parsedTags.items.length > 0 ||
      parsedQueries.items.length > 0 ||
      parsedCurrent.amount.status !== 'missing';

    if (!hasAnyCoreData) {
      warnings.push(`Fila #${index + 1} ignorada: no contiene datos reconocibles de producto.`);
      return;
    }

    const productId = createId('prd');
    const rowWarnings: string[] = [];

    if (title.status === 'missing') {
      rowWarnings.push('Título ausente');
    } else if (title.status === 'incomplete') {
      rowWarnings.push('Título con indicador de truncamiento');
    }

    if (parsedCurrent.amount.status === 'missing') {
      rowWarnings.push('Precio actual ausente');
    } else if (parsedCurrent.amount.status === 'unrecognized') {
      rowWarnings.push('Precio actual con formato no reconocido');
    } else if (parsedCurrent.amount.status === 'invalid') {
      rowWarnings.push('Precio actual inválido (negativo o imposible)');
    }

    // Coherencia entre precio original, precio actual y descuento declarado
    if (
      parsedCurrent.amount.status === 'available' &&
      parsedOriginal.amount.status === 'available' &&
      parsedCurrent.amount.normalized !== null &&
      parsedOriginal.amount.normalized !== null
    ) {
      if (parsedOriginal.amount.normalized < parsedCurrent.amount.normalized) {
        rowWarnings.push('Precio original inferior al precio actual');
      } else if (
        discountPercent.status === 'available' &&
        discountPercent.normalized !== null &&
        parsedOriginal.amount.normalized > 0
      ) {
        const expected =
          ((parsedOriginal.amount.normalized - parsedCurrent.amount.normalized) /
            parsedOriginal.amount.normalized) *
          100;
        if (Math.abs(expected - discountPercent.normalized) > 2.5) {
          rowWarnings.push(
            `Descuento declarado (${discountPercent.normalized}%) difiere del calculado (${Math.round(expected)}%)`
          );
        }
      }
    }

    if (tagsTruncated) {
      rowWarnings.push(
        declaredTagCount !== null && parsedTags.items.length < declaredTagCount
          ? `Lista de etiquetas parcial (${parsedTags.items.length} de ${declaredTagCount} declaradas)`
          : 'Lista de etiquetas incompleta/truncada'
      );
    }

    // Detectar listas cortas de etiquetas de taxonomía/categoría (ej. 4 etiquetas tipo Ropa > Camisetas)
    const CATEGORY_BREADCRUMB_HINTS = new Set([
      'ropa', 'camisetas', 'tops y camisetas', 'ropa de genero neutro para adultos',
      'clothing', 'apparel', 't-shirts', 'tops & tees',
    ]);
    const categoryHintMatches = parsedTags.items.filter((t) =>
      CATEGORY_BREADCRUMB_HINTS.has(normalizeTextKey(t.normalized))
    ).length;
    const hasCategoryLikeTags =
      parsedTags.items.length > 0 &&
      parsedTags.items.length <= 5 &&
      categoryHintMatches >= 2;
    if (hasCategoryLikeTags) {
      rowWarnings.push(
        `Lista corta (${parsedTags.items.length} etiquetas) con etiquetas genéricas de categoría/taxonomía`
      );
    }

    if (queriesTruncated) {
      rowWarnings.push(
        reportedQueryCount.normalized !== null && parsedQueries.items.length < reportedQueryCount.normalized
          ? `Lista de consultas parcial (${parsedQueries.items.length} extraídas frente a ${reportedQueryCount.normalized} en el metadato original)`
          : 'Lista de consultas incompleta/truncada'
      );
    }
    if (url.status === 'unrecognized' || url.status === 'invalid') {
      rowWarnings.push('URL con formato no reconocido o inválido');
    }

    // Detección de duplicados (por URL o por título normalizado)
    let isDuplicate = false;
    let duplicateOfProductId: string | undefined;

    if (url.normalized) {
      const existingId = seenUrls.get(url.normalized.toLowerCase());
      if (existingId) {
        isDuplicate = true;
        duplicateOfProductId = existingId;
        rowWarnings.push('Posible duplicado por URL');
      } else {
        seenUrls.set(url.normalized.toLowerCase(), productId);
      }
    }

    if (!isDuplicate && title.normalized) {
      const sig = normalizeTextKey(title.normalized);
      const existingId = seenTitles.get(sig);
      if (existingId) {
        isDuplicate = true;
        duplicateOfProductId = existingId;
        rowWarnings.push('Posible duplicado por título');
      } else {
        seenTitles.set(sig, productId);
      }
    }

    const hasUnrecognizedFields =
      url.status === 'unrecognized' ||
      parsedCurrent.amount.status === 'unrecognized' ||
      parsedOriginal.amount.status === 'unrecognized' ||
      discountPercent.status === 'unrecognized' ||
      reportedQueryCount.status === 'unrecognized';

    const hasInvalidFields =
      url.status === 'invalid' ||
      parsedCurrent.amount.status === 'invalid' ||
      parsedOriginal.amount.status === 'invalid' ||
      discountPercent.status === 'invalid' ||
      reportedQueryCount.status === 'invalid';

    const isIncomplete =
      title.status !== 'available' ||
      parsedCurrent.amount.status !== 'available' ||
      tagsTruncated ||
      queriesTruncated ||
      parsedTags.status === 'missing';

    const product: Product = {
      id: productId,
      projectId: input.projectId,
      reportId,
      importId,
      schemaVersion: SCHEMA_VERSION,
      sourceLabel: input.sourceLabel,
      capturedAt: input.capturedAt,
      importedAt,
      title,
      url,
      category,
      currentPrice: parsedCurrent.amount,
      originalPrice: parsedOriginal.amount,
      discountPercent,
      currency,
      reportedQueryCount,
      tagsMeta: {
        status: tagsTruncated ? 'incomplete' : parsedTags.status,
        isTruncated: tagsTruncated,
        originalRaw: parsedTags.originalRaw,
        declaredCount: declaredTagCount ?? (tagsTruncated ? null : parsedTags.items.length),
        emptyCount: parsedTags.emptyCount,
        malformedCount: parsedTags.malformedCount,
      },
      queriesMeta: {
        status: queriesTruncated ? 'incomplete' : parsedQueries.status,
        isTruncated: queriesTruncated,
        originalRaw: parsedQueries.originalRaw,
        emptyCount: parsedQueries.emptyCount,
        malformedCount: parsedQueries.malformedCount,
        truncatedFragmentCount: parsedQueries.truncatedFragmentCount,
      },
      extraFields,
      quality: {
        isIncomplete,
        hasTruncatedTags: tagsTruncated,
        hasTruncatedQueries: queriesTruncated,
        hasMissingPrice: parsedCurrent.amount.status === 'missing',
        hasUnrecognizedFields,
        hasInvalidFields,
        hasCategoryLikeTags,
        isDuplicate,
        duplicateOfProductId,
        warnings: rowWarnings,
      },
    };

    products.push(product);

    for (const item of parsedTags.items) {
      tags.push({
        id: createId('tag'),
        projectId: input.projectId,
        reportId,
        productId,
        schemaVersion: SCHEMA_VERSION,
        original: item.original,
        normalized: item.normalized,
        sourceLabel: input.sourceLabel,
        capturedAt: input.capturedAt,
        importedAt,
        status: item.isTruncatedFragment || tagsTruncated ? 'incomplete' : 'available',
        isFromTruncatedList: tagsTruncated,
      });
    }

    for (const item of parsedQueries.items) {
      queries.push({
        id: createId('qry'),
        projectId: input.projectId,
        reportId,
        productId,
        schemaVersion: SCHEMA_VERSION,
        original: item.original,
        normalized: item.normalized,
        detectedLanguage: detectLanguageHeuristic(item.normalized),
        sourceLabel: input.sourceLabel,
        capturedAt: input.capturedAt,
        importedAt,
        status: item.isTruncatedFragment || queriesTruncated ? 'incomplete' : 'available',
        isFromTruncatedList: queriesTruncated,
        isTruncatedFragment: item.isTruncatedFragment,
      });
    }
  });

  if (products.length === 0 && errors.length === 0) {
    errors.push('No se detectaron productos válidos en el contenido proporcionado.');
  }

  return {
    format: input.format,
    fileName: input.fileName,
    fileSizeBytes: input.fileSizeBytes,
    sourceLabel: input.sourceLabel,
    capturedAt: input.capturedAt,
    reportName: input.reportName,
    notes: input.notes,
    detectedColumns: input.detectedColumns,
    fieldMapping: mapping,
    products,
    tags,
    queries,
    errors,
    warnings,
    stats: {
      totalDetected: input.rawRecords.length,
      validCount: products.length,
      incompleteCount: products.filter((p) => p.quality.isIncomplete).length,
      duplicateCount: products.filter((p) => p.quality.isDuplicate).length,
      totalTags: tags.length,
      totalQueries: queries.length,
    },
  };
}
