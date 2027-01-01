import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ParsedSourceResult } from './markdownImporter';
import type { RawRecord } from './fieldMapper';

/**
 * Parsea contenido JSON flexible:
 * - Array de objetos: [ { ... }, { ... } ]
 * - Objeto contenedor: { products: [...], items: [...], data: [...] }
 * - Objeto único de producto
 */
export function parseJsonSource(jsonText: string): ParsedSourceResult {
  const trimmed = jsonText.trim();
  if (!trimmed) {
    return { records: [], columns: [], errors: ['El contenido JSON está vacío.'], warnings: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      records: [],
      columns: [],
      errors: [`JSON malformado: ${err instanceof Error ? err.message : 'error de sintaxis'}`],
      warnings: [],
    };
  }

  let rows: unknown[] = [];
  const warnings: string[] = [];

  if (Array.isArray(parsed)) {
    rows = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const arrayProp = Object.entries(obj).find(([, val]) => Array.isArray(val));
    if (arrayProp) {
      rows = arrayProp[1] as unknown[];
      warnings.push(`Se extrajo la lista de productos desde la propiedad "${arrayProp[0]}".`);
    } else {
      rows = [obj];
    }
  } else {
    return {
      records: [],
      columns: [],
      errors: ['El JSON debe contener un objeto o un arreglo de objetos de producto.'],
      warnings: [],
    };
  }

  const records: RawRecord[] = [];
  const columnSet = new Set<string>();

  rows.forEach((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      warnings.push(`Elemento #${idx + 1} ignorado por no ser un objeto.`);
      return;
    }
    const flat: RawRecord = {};
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      columnSet.add(k);
      if (Array.isArray(v)) {
        flat[k] = v;
      } else if (v && typeof v === 'object') {
        flat[k] = JSON.stringify(v);
      } else {
        flat[k] = v;
      }
    }
    records.push(flat);
  });

  return {
    records,
    columns: Array.from(columnSet),
    errors: [],
    warnings,
  };
}

/**
 * Parsea contenido CSV con Papa Parse (detección automática de delimitador y encabezados).
 */
export function parseCsvSource(csvText: string): ParsedSourceResult {
  const trimmed = csvText.trim();
  if (!trimmed) {
    return { records: [], columns: [], errors: ['El archivo CSV está vacío.'], warnings: [] };
  }

  const result = Papa.parse<RawRecord>(trimmed, {
    header: true,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
  });

  const errors: string[] = [];
  const warnings: string[] = [];

  for (const err of result.errors) {
    if (err.type === 'FieldMismatch') {
      warnings.push(`Fila ${(err.row ?? 0) + 1}: ${err.message}`);
    } else {
      errors.push(`Error CSV (fila ${(err.row ?? 0) + 1}): ${err.message}`);
    }
  }

  const columns = (result.meta.fields ?? []).filter((f) => f.trim() !== '');
  return {
    records: result.data ?? [],
    columns,
    errors,
    warnings,
  };
}

/**
 * Parsea libros XLSX localmente mediante SheetJS Community Edition.
 */
export function parseXlsxBuffer(buffer: ArrayBuffer, sheetName?: string): ParsedSourceResult & { sheetNames: string[] } {
  try {
    const workbook = XLSX.read(buffer, { type: 'array', cellFormula: false, cellHTML: false });
    const sheetNames = workbook.SheetNames ?? [];
    if (sheetNames.length === 0) {
      return {
        records: [],
        columns: [],
        sheetNames: [],
        errors: ['El archivo XLSX no contiene hojas legibles.'],
        warnings: [],
      };
    }

    const targetSheet = sheetName && sheetNames.includes(sheetName) ? sheetName : sheetNames[0];
    const worksheet = workbook.Sheets[targetSheet];
    const rows = XLSX.utils.sheet_to_json<RawRecord>(worksheet, { defval: '' });

    const columnSet = new Set<string>();
    rows.forEach((row) => Object.keys(row).forEach((k) => columnSet.add(k)));

    return {
      records: rows,
      columns: Array.from(columnSet),
      sheetNames,
      errors: [],
      warnings:
        sheetNames.length > 1
          ? [`Se procesó la hoja "${targetSheet}" (${sheetNames.length} hojas disponibles en el archivo).`]
          : [],
    };
  } catch (err) {
    return {
      records: [],
      columns: [],
      sheetNames: [],
      errors: [`No se pudo leer el archivo XLSX: ${err instanceof Error ? err.message : 'formato inválido'}`],
      warnings: [],
    };
  }
}
