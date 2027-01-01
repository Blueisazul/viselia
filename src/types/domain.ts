/**
 * Viselia 1.1 — Modelo de Datos de Inteligencia Estadística (v2)
 *
 * Principios:
 * - Conserva siempre valores originales y almacena valores normalizados por separado.
 * - Validación explícita con estados diferenciados (nunca convierte ausentes en 0).
 * - Sin puntuaciones comerciales automáticas ni generación de productos.
 * - Trazabilidad completa hacia el informe y producto de origen.
 */

export const SCHEMA_VERSION = 2;

/**
 * Estado explícito de validación/disponibilidad de cualquier campo.
 */
export type DataStatus =
  | 'available'       // Dato válido disponible en la fuente original
  | 'missing'         // Dato ausente (nunca convertir en 0)
  | 'not_applicable'  // Campo no aplicable al registro
  | 'unrecognized'    // Dato presente con formato no reconocido
  | 'incomplete'      // Dato parcial o con indicador de truncamiento
  | 'invalid'         // Dato imposible o incoherente (ej. precio negativo)
  | 'inferred';       // Valor calculado matemáticamente a partir de campos observados

/**
 * Contenedor estándar que preserva valor original, normalizado y estado de validación.
 */
export interface TrackedField<T> {
  original: string | null;
  normalized: T | null;
  status: DataStatus;
  note?: string;
}

/**
 * Indicadores de calidad de un registro importado.
 */
export interface QualityFlags {
  isIncomplete: boolean;
  hasTruncatedTags: boolean;
  hasTruncatedQueries: boolean;
  hasMissingPrice: boolean;
  hasUnrecognizedFields: boolean;
  hasInvalidFields: boolean;
  hasCategoryLikeTags: boolean;
  isDuplicate: boolean;
  duplicateOfProductId?: string;
  warnings: string[];
}

export type ImportFormat = 'markdown-paste' | 'markdown-file' | 'json' | 'csv' | 'xlsx';

export interface Project {
  id: string;
  schemaVersion: number;
  name: string;
  description: string;
  marketScope: string;
  createdAt: string;
  updatedAt: string;
}

export interface Report {
  id: string;
  projectId: string;
  schemaVersion: number;
  name: string;
  sourceLabel: string;
  capturedAt: string;   // Fecha de captura del informe original (ISO o YYYY-MM-DD)
  importedAt: string;   // Fecha de importación local
  notes: string;
  importId: string;
  productCount: number;
  incompleteCount: number;
  duplicateCount: number;
}

export interface ImportRecord {
  id: string;
  projectId: string;
  reportId: string;
  schemaVersion: number;
  format: ImportFormat;
  fileName: string | null;
  fileSizeBytes: number;
  importedAt: string;
  totalRowsDetected: number;
  productsImported: number;
  duplicatesDetected: number;
  incompleteDetected: number;
  errors: string[];
  warnings: string[];
  fieldMapping?: Record<string, string>;
}

export interface Product {
  id: string;
  projectId: string;
  reportId: string;
  importId: string;
  schemaVersion: number;
  sourceLabel: string;
  capturedAt: string;
  importedAt: string;

  title: TrackedField<string>;
  url: TrackedField<string>;
  category: TrackedField<string>;

  currentPrice: TrackedField<number>;
  originalPrice: TrackedField<number>;
  discountPercent: TrackedField<number>;
  currency: TrackedField<string>;

  /**
   * Metadato original del número que acompaña a la sección CLICK QUERIES (N).
   * Nunca debe interpretarse como clics, volumen de búsqueda, tráfico ni ventas.
   */
  reportedQueryCount: TrackedField<number>;

  tagsMeta: {
    status: DataStatus;
    isTruncated: boolean;
    originalRaw: string | null;
    declaredCount: number | null;
    emptyCount: number;
    malformedCount: number;
  };

  queriesMeta: {
    status: DataStatus;
    isTruncated: boolean;
    originalRaw: string | null;
    emptyCount: number;
    malformedCount: number;
    truncatedFragmentCount: number;
  };

  /** Campos adicionales preservados sin descartar información (ej. Distintivo: Bestseller). */
  extraFields: Record<string, string>;
  quality: QualityFlags;
}

export interface TagRecord {
  id: string;
  projectId: string;
  reportId: string;
  productId: string;
  schemaVersion: number;
  original: string;
  normalized: string;
  sourceLabel: string;
  capturedAt: string;
  importedAt: string;
  status: DataStatus;
  isFromTruncatedList: boolean;
}

export interface QueryRecord {
  id: string;
  projectId: string;
  reportId: string;
  productId: string;
  schemaVersion: number;
  original: string;
  normalized: string;
  detectedLanguage: string | null;
  sourceLabel: string;
  capturedAt: string;
  importedAt: string;
  status: DataStatus;
  isFromTruncatedList: boolean;
  isTruncatedFragment?: boolean;
}

export interface ActivityLogEntry {
  id: string;
  projectId: string | null;
  timestamp: string;
  type: 'project_created' | 'project_updated' | 'project_deleted' | 'import_completed' | 'export_generated';
  summary: string;
}

/**
 * Mapeo de columnas para importadores tabulares, Markdown o JSON.
 */
export type TargetFieldKey =
  | 'title'
  | 'url'
  | 'category'
  | 'currentPrice'
  | 'originalPrice'
  | 'discountPercent'
  | 'currency'
  | 'tags'
  | 'queries'
  | 'reportedQueryCount'
  | 'ignore';

export interface FieldMappingConfig {
  [sourceColumn: string]: TargetFieldKey;
}

/**
 * Resultado de previsualización de una importación antes de confirmar.
 */
export interface ImportPreviewResult {
  format: ImportFormat;
  fileName: string | null;
  fileSizeBytes: number;
  sourceLabel: string;
  capturedAt: string;
  reportName: string;
  notes: string;
  detectedColumns: string[];
  fieldMapping: FieldMappingConfig;
  products: Product[];
  tags: TagRecord[];
  queries: QueryRecord[];
  errors: string[];
  warnings: string[];
  stats: {
    totalDetected: number;
    validCount: number;
    incompleteCount: number;
    duplicateCount: number;
    totalTags: number;
    totalQueries: number;
  };
}

export type AppModuleId =
  | 'dashboard'
  | 'projects'
  | 'import'
  | 'quality'
  | 'tags'
  | 'queries'
  | 'pricing'
  | 'reports';
