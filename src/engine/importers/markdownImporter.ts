import type { RawRecord } from './fieldMapper';

export interface ParsedFrontmatter {
  title?: string;
  category?: string;
  description?: string;
  createdAt?: string;
}

export interface ParsedSourceResult {
  records: RawRecord[];
  columns: string[];
  errors: string[];
  warnings: string[];
  frontmatter?: ParsedFrontmatter;
}

/**
 * Extrae frontmatter YAML inicial (`---\nkey: value\n---`) si existe,
 * para no interpretarlo erróneamente como un producto.
 */
function stripYamlFrontmatter(content: string): { body: string; frontmatter?: ParsedFrontmatter } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return { body: content };

  const block = match[1];
  const fm: ParsedFrontmatter = {};
  let hasKnownKey = false;

  for (const line of block.split(/\r?\n/)) {
    const kv = line.match(/^\s*([a-zA-Z0-9_-]+)\s*:\s*(.*)\s*$/);
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    const val = kv[2].trim().replace(/^['"]|['"]$/g, '');
    if (key === 'title') {
      fm.title = val;
      hasKnownKey = true;
    } else if (key === 'category') {
      fm.category = val;
      hasKnownKey = true;
    } else if (key === 'description') {
      fm.description = val;
      hasKnownKey = true;
    } else if (key === 'createdat' || key === 'date') {
      fm.createdAt = val;
      hasKnownKey = true;
    }
  }

  if (!hasKnownKey) return { body: content };
  return {
    body: content.slice(match[0].length).trim(),
    frontmatter: fm,
  };
}

/**
 * Parsea contenido Markdown o texto estructurado flexible:
 * 1) Extrae frontmatter YAML opcional como metadatos de informe
 * 2) Tablas Markdown (| Col A | Col B |)
 * 3) Bloques estructurados con etiquetas multilínea (TÍTULO, URL, CLICK QUERIES (N), TAGS (N), PRECIO)
 * 4) Bloques encabezados por títulos (# / ## / ###) con propiedades `- Campo: Valor`
 */
export function parseMarkdownSource(markdown: string): ParsedSourceResult {
  const trimmed = markdown.trim();
  if (!trimmed) {
    return {
      records: [],
      columns: [],
      errors: ['El contenido está vacío.'],
      warnings: [],
    };
  }

  const { body, frontmatter } = stripYamlFrontmatter(trimmed);
  if (!body) {
    return {
      records: [],
      columns: [],
      errors: ['El archivo solo contiene frontmatter sin productos.'],
      warnings: [],
      frontmatter,
    };
  }

  // 1. Intentar detectar tablas Markdown
  const tableResult = tryParseMarkdownTables(body);
  if (tableResult.records.length > 0) {
    return { ...tableResult, frontmatter };
  }

  // 2. Intentar detectar bloques estructurados / encabezados
  const blockResult = tryParseMarkdownBlocks(body);
  if (blockResult.records.length > 0) {
    return { ...blockResult, frontmatter };
  }

  return {
    records: [],
    columns: [],
    errors: [
      'No se reconoció una estructura de productos en el texto. Usa bloques con campos (ej. TÍTULO:, URL:, CLICK QUERIES:, TAGS:, PRECIO ACTUAL:) o tablas Markdown.',
    ],
    warnings: [],
    frontmatter,
  };
}

function splitMarkdownRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return cleaned.split('|').map((cell) => cell.trim());
}

function isSeparatorRow(line: string): boolean {
  const cells = splitMarkdownRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function tryParseMarkdownTables(content: string): ParsedSourceResult {
  const lines = content.split(/\r?\n/);
  const records: RawRecord[] = [];
  const columnSet = new Set<string>();
  const warnings: string[] = [];

  let i = 0;
  while (i < lines.length - 1) {
    const line = lines[i].trim();
    const nextLine = lines[i + 1]?.trim() ?? '';

    if (line.includes('|') && isSeparatorRow(nextLine)) {
      const headers = splitMarkdownRow(line).filter(Boolean);
      headers.forEach((h) => columnSet.add(h));
      i += 2;

      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        const values = splitMarkdownRow(lines[i]);
        const row: RawRecord = {};
        headers.forEach((header, idx) => {
          row[header] = values[idx] ?? '';
        });
        records.push(row);
        i += 1;
      }
    } else {
      i += 1;
    }
  }

  return {
    records,
    columns: Array.from(columnSet),
    errors: [],
    warnings,
  };
}

function extractMarkdownLink(value: string): { text: string; url?: string } {
  const match = value.match(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/);
  if (match) {
    return { text: match[1].trim(), url: match[2].trim() };
  }
  return { text: value.trim() };
}

/**
 * Normaliza etiquetas con calificadores entre paréntesis:
 * - "TÍTULO (Bestseller)" -> baseKey: "TÍTULO", metaText: "Bestseller"
 * - "CLICK QUERIES (209)" -> baseKey: "CLICK QUERIES", declaredCount: 209
 * - "TAGS (13)" -> baseKey: "TAGS", declaredCount: 13
 */
function parseKeyLabel(rawKey: string): {
  baseKey: string;
  declaredCount: number | null;
  qualifier: string | null;
} {
  const match = rawKey.trim().match(/^([^(]+?)\s*\(([^)]+)\)\s*$/);
  if (!match) {
    return { baseKey: rawKey.trim(), declaredCount: null, qualifier: null };
  }
  const baseKey = match[1].trim();
  const inside = match[2].trim();
  if (/^\d+$/.test(inside)) {
    return { baseKey, declaredCount: Number.parseInt(inside, 10), qualifier: null };
  }
  return { baseKey, declaredCount: null, qualifier: inside };
}

const SECTION_ONLY_HEADERS = new Set(['precio', 'precios', 'price', 'pricing', 'detalles', 'details']);

function isPrimaryTitleKey(key: string): boolean {
  const lower = key.toLowerCase();
  return lower === 'título' || lower === 'titulo' || lower === 'title' || lower === 'producto';
}

function tryParseMarkdownBlocks(content: string): ParsedSourceResult {
  const lines = content.split(/\r?\n/);
  const records: RawRecord[] = [];
  const columnSet = new Set<string>();
  const warnings: string[] = [];

  let current: RawRecord | null = null;
  let activeMultilineField: string | null = null;

  const flushCurrent = () => {
    if (current && Object.keys(current).length > 0) {
      records.push(current);
    }
    current = null;
    activeMultilineField = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    // Separador horizontal inicia nuevo bloque
    if (/^-{3,}$/.test(line) || /^\*{3,}$/.test(line)) {
      flushCurrent();
      continue;
    }

    // Encabezado Markdown (## Producto 1 o ### [Título](https://...))
    const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      const headingText = headingMatch[1].trim();
      if (current && Object.keys(current).length > 1) {
        flushCurrent();
      } else if (current && Object.keys(current).length === 1 && current['Título']) {
        current = null;
      }
      const linkInfo = extractMarkdownLink(headingText);
      const cleanedTitle = linkInfo.text.replace(/^\d+[.)]\s*/, '').trim();
      current = { Título: cleanedTitle };
      columnSet.add('Título');
      if (linkInfo.url) {
        current['URL'] = linkInfo.url;
        columnSet.add('URL');
      }
      activeMultilineField = null;
      continue;
    }

    if (!line) {
      // Línea en blanco cierra campo multilínea activo solo si ya recibió contenido
      if (activeMultilineField && current && current[activeMultilineField]) {
        activeMultilineField = null;
      }
      continue;
    }

    // Detectar par clave: valor (soporta mayúsculas, tildes y paréntesis como "CLICK QUERIES (209):" o "TÍTULO (Bestseller):")
    const kvMatch = line.match(/^(?:[-*•]\s+)?(?:\*\*|__)?([A-Za-zÁÉÍÓÚÑáéíóúñ0-9\s/()_-]{2,48})(?:\*\*|__)?\s*:\s*(.*)$/);
    const isUrlLine = /^https?:\/\//i.test(line);

    if (kvMatch && !isUrlLine) {
      const rawKey = kvMatch[1].trim();
      const val = kvMatch[2].trim();
      const { baseKey, declaredCount, qualifier } = parseKeyLabel(rawKey);

      // Si es solo un encabezado de sección como "PRECIO:" sin valor, no sobrescribir ni abrir campo
      if (val === '' && SECTION_ONLY_HEADERS.has(baseKey.toLowerCase())) {
        activeMultilineField = null;
        continue;
      }

      if (!current) {
        current = {};
      } else if (
        (isPrimaryTitleKey(baseKey) && current[baseKey] !== undefined) ||
        (current[baseKey] !== undefined && Object.keys(current).length >= 2)
      ) {
        flushCurrent();
        current = {};
      }

      // Guardar conteo declarado en paréntesis (ej. CLICK QUERIES (209) o TAGS (13))
      if (declaredCount !== null) {
        const lowerBase = baseKey.toLowerCase();
        if (lowerBase.includes('quer') || lowerBase.includes('consult')) {
          current['Total consultas'] = declaredCount;
          columnSet.add('Total consultas');
        } else if (lowerBase.includes('tag') || lowerBase.includes('etiquet')) {
          current['__declaredTagCount'] = declaredCount;
        }
      }

      // Guardar calificador de título (ej. Bestseller)
      if (qualifier && isPrimaryTitleKey(baseKey)) {
        current['Distintivo'] = qualifier;
        columnSet.add('Distintivo');
      }

      if (val !== '') {
        const linkInfo = extractMarkdownLink(val);
        if (linkInfo.url && !val.startsWith('http')) {
          current[baseKey] = linkInfo.text;
          if (!current['URL']) {
            current['URL'] = linkInfo.url;
            columnSet.add('URL');
          }
        } else {
          current[baseKey] = val;
        }
        columnSet.add(baseKey);
        activeMultilineField = null;
      } else {
        // Campo multilínea: el valor viene en la(s) siguiente(s) línea(s)
        current[baseKey] = '';
        columnSet.add(baseKey);
        activeMultilineField = baseKey;
      }
      continue;
    }

    // Línea de continuación para un campo multilínea abierto (ej. debajo de TÍTULO:, URL:, CLICK QUERIES (209):, TAGS (13):)
    if (current && activeMultilineField) {
      const bulletClean = line.replace(/^[-*•]\s+/, '').trim();
      const prev = current[activeMultilineField];
      if (!prev) {
        current[activeMultilineField] = bulletClean;
      } else {
        const sep = activeMultilineField.toLowerCase().includes('quer') || activeMultilineField.toLowerCase().includes('tag') ? ', ' : ' ';
        current[activeMultilineField] = `${String(prev)}${sep}${bulletClean}`;
      }
      continue;
    }

    // URL suelta dentro de un bloque
    if (isUrlLine && current && !current['URL']) {
      current['URL'] = line;
      columnSet.add('URL');
    }
  }

  flushCurrent();

  return {
    records,
    columns: Array.from(columnSet),
    errors: [],
    warnings,
  };
}
