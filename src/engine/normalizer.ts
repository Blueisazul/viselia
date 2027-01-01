import type { DataStatus, TrackedField } from '../types/domain';

const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&rsquo;': '’',
  '&lsquo;': '‘',
  '&rdquo;': '”',
  '&ldquo;': '“',
  '&nbsp;': ' ',
  '&ndash;': '–',
  '&mdash;': '—',
  '&hellip;': '…',
  '&euro;': '€',
  '&pound;': '£',
  '&copy;': '©',
  '&reg;': '®',
  '&trade;': '™',
  '&aacute;': 'á',
  '&eacute;': 'é',
  '&iacute;': 'í',
  '&oacute;': 'ó',
  '&uacute;': 'ú',
  '&ntilde;': 'ñ',
  '&uuml;': 'ü',
  '&ouml;': 'ö',
  '&auml;': 'ä',
  '&ccedil;': 'ç',
  '&szlig;': 'ß',
  '&Aacute;': 'Á',
  '&Eacute;': 'É',
  '&Iacute;': 'Í',
  '&Oacute;': 'Ó',
  '&Uacute;': 'Ú',
  '&Ntilde;': 'Ñ',
  '&Uuml;': 'Ü',
  '&Ouml;': 'Ö',
  '&Auml;': 'Ä',
  '&Ccedil;': 'Ç',
};

const TRUNCATION_PATTERNS = [
  /\.{3,}/,
  /…/,
  /\(\s*truncad[oa]\s*\)/i,
  /\[\s*truncad[oa]\s*\]/i,
  /\+\s*\d+\s*(más|more|etiquetas|tags|consultas|queries)/i,
  /\by\s+más\s*$/i,
  /\band\s+more\s*$/i,
  /\betc\.?\s*$/i,
];

const MISSING_TOKENS = new Set([
  '',
  '-',
  '--',
  '—',
  'n/a',
  'na',
  'null',
  'none',
  'undefined',
  'sin datos',
  'sin dato',
  'no disponible',
  'desconocido',
  'vacío',
  'vacio',
]);

export function createId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

/**
 * Decodifica entidades HTML comunes y numéricas de forma segura (sin DOM ni innerHTML).
 */
export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  let decoded = input.replace(/&[a-zA-Z]+;/g, (match) => HTML_ENTITIES[match] ?? match);
  decoded = decoded.replace(/&#(\d+);/g, (_m, dec) => {
    const code = Number.parseInt(dec, 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
  decoded = decoded.replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
    const code = Number.parseInt(hex, 16);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
  return decoded;
}

/**
 * Limpia caracteres de control peligrosos, aplica Unicode NFC y colapsa espacios redundantes.
 */
export function sanitizeText(input: string): string {
  const decoded = decodeHtmlEntities(input).normalize('NFC');
  // eslint-disable-next-line no-control-regex
  return decoded.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Normalización conservadora para comparación exacta:
 * - Minúsculas
 * - Unicode NFC
 * - Espacios normalizados y limpieza exterior
 * - Comas o espacios finales sobrantes eliminados
 * No fusiona sinónimos ni modifica la estructura léxica de las palabras.
 */
export function normalizeConservative(input: string): string {
  return sanitizeText(input)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[,;:\s]+|[,;:\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Clave alfanumérica sin diacríticos para comparaciones auxiliares (como detección de variantes sugeridas).
 */
export function normalizeTextKey(input: string): string {
  return normalizeConservative(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDisplayText(input: string): string {
  return normalizeConservative(input);
}

export function isMissingValue(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  const s = String(raw).trim().toLowerCase();
  return MISSING_TOKENS.has(s);
}

export function hasTruncationIndicator(raw: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  return TRUNCATION_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function buildTextField(raw: unknown): TrackedField<string> {
  if (raw === null || raw === undefined) {
    return { original: null, normalized: null, status: 'missing' };
  }
  const original = String(raw);
  if (isMissingValue(original)) {
    return { original: original.trim() === '' ? null : original, normalized: null, status: 'missing' };
  }
  const truncated = hasTruncationIndicator(original);
  const cleaned = sanitizeText(original);
  return {
    original,
    normalized: cleaned,
    status: truncated ? 'incomplete' : 'available',
    note: truncated ? 'Texto con indicador de truncamiento' : undefined,
  };
}

export function buildUrlField(raw: unknown): TrackedField<string> {
  if (raw === null || raw === undefined) {
    return { original: null, normalized: null, status: 'missing' };
  }
  const original = String(raw).trim();
  if (isMissingValue(original)) {
    return { original: original === '' ? null : original, normalized: null, status: 'missing' };
  }
  const cleaned = sanitizeText(original);
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return { original, normalized: parsed.toString(), status: 'available' };
    }
    return {
      original,
      normalized: null,
      status: 'invalid',
      note: 'Protocolo de URL no permitido',
    };
  } catch {
    return {
      original,
      normalized: null,
      status: 'unrecognized',
      note: 'Formato de URL no reconocido',
    };
  }
}

export interface ParsedMoneyResult {
  amount: TrackedField<number>;
  currency: TrackedField<string>;
}

const CURRENCY_PATTERNS: Array<{ code: string; regex: RegExp }> = [
  { code: 'EUR', regex: /(€|\bEUR\b|\beuros?\b)/i },
  { code: 'USD', regex: /(US\$|\bUSD\b|\bd[oó]lares?\b)/i },
  { code: 'GBP', regex: /(£|\bGBP\b|\blibras?\b)/i },
  { code: 'MXN', regex: /(MX\$|\bMXN\b)/i },
  { code: 'CAD', regex: /(CA\$|\bCAD\b)/i },
  { code: 'AUD', regex: /(AU\$|\bAUD\b)/i },
  { code: 'ARS', regex: /(\bARS\b)/i },
  { code: 'COP', regex: /(\bCOP\b)/i },
  { code: 'CLP', regex: /(\bCLP\b)/i },
  { code: 'USD', regex: /\$/ },
];

export function detectCurrency(raw: string): string | null {
  for (const entry of CURRENCY_PATTERNS) {
    if (entry.regex.test(raw)) return entry.code;
  }
  return null;
}

/**
 * Extrae precio numérico y moneda. Nunca convierte valores ausentes en 0.
 * Los valores negativos se marcan explícitamente como `invalid`.
 */
export function parsePriceField(raw: unknown): ParsedMoneyResult {
  if (raw === null || raw === undefined) {
    return {
      amount: { original: null, normalized: null, status: 'missing' },
      currency: { original: null, normalized: null, status: 'missing' },
    };
  }
  const original = String(raw).trim();
  if (isMissingValue(original)) {
    return {
      amount: { original: original === '' ? null : original, normalized: null, status: 'missing' },
      currency: { original: null, normalized: null, status: 'missing' },
    };
  }

  const decoded = sanitizeText(original);
  const currencyCode = detectCurrency(decoded);
  const currencyField: TrackedField<string> = currencyCode
    ? { original: decoded, normalized: currencyCode, status: 'available' }
    : { original: null, normalized: null, status: 'missing' };

  const numMatch = decoded.match(/-?\d[\d.,\s]*/);
  if (!numMatch) {
    return {
      amount: {
        original,
        normalized: null,
        status: 'unrecognized',
        note: 'No se pudo extraer un valor numérico del precio',
      },
      currency: currencyField,
    };
  }

  let numStr = numMatch[0].replace(/\s+/g, '');
  const hasComma = numStr.includes(',');
  const hasDot = numStr.includes('.');

  if (hasComma && hasDot) {
    if (numStr.lastIndexOf(',') > numStr.lastIndexOf('.')) {
      numStr = numStr.replace(/\./g, '').replace(',', '.');
    } else {
      numStr = numStr.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = numStr.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      numStr = numStr.replace(',', '.');
    } else {
      numStr = numStr.replace(/,/g, '');
    }
  }

  const value = Number.parseFloat(numStr);
  if (!Number.isFinite(value)) {
    return {
      amount: {
        original,
        normalized: null,
        status: 'unrecognized',
        note: 'Valor numérico de precio no reconocido',
      },
      currency: currencyField,
    };
  }

  if (value < 0) {
    return {
      amount: {
        original,
        normalized: null,
        status: 'invalid',
        note: 'Precio negativo o imposible',
      },
      currency: currencyField,
    };
  }

  return {
    amount: {
      original,
      normalized: Math.round(value * 100) / 100,
      status: 'available',
    },
    currency: currencyField,
  };
}

export function parseDiscountField(
  rawDiscount: unknown,
  currentPrice: TrackedField<number>,
  originalPrice: TrackedField<number>
): TrackedField<number> {
  if (rawDiscount !== null && rawDiscount !== undefined && !isMissingValue(rawDiscount)) {
    const original = String(rawDiscount).trim();
    const cleaned = sanitizeText(original).replace(',', '.');
    const match = cleaned.match(/-?\d+(?:\.\d+)?/);
    if (match) {
      const val = Number.parseFloat(match[0]);
      if (!Number.isFinite(val)) {
        return { original, normalized: null, status: 'unrecognized', note: 'Descuento no numérico' };
      }
      if (val < 0 || val > 100) {
        return {
          original,
          normalized: null,
          status: 'invalid',
          note: 'Porcentaje de descuento fuera del rango 0–100%',
        };
      }
      return {
        original,
        normalized: Math.round(val * 100) / 100,
        status: 'available',
      };
    }
    return {
      original,
      normalized: null,
      status: 'unrecognized',
      note: 'Formato de descuento no reconocido',
    };
  }

  if (
    currentPrice.status === 'available' &&
    originalPrice.status === 'available' &&
    currentPrice.normalized !== null &&
    originalPrice.normalized !== null &&
    originalPrice.normalized > 0
  ) {
    if (originalPrice.normalized === currentPrice.normalized) {
      return {
        original: null,
        normalized: 0,
        status: 'not_applicable',
        note: 'Precio actual igual al precio original (sin descuento)',
      };
    }
    if (originalPrice.normalized > currentPrice.normalized) {
      const pct = ((originalPrice.normalized - currentPrice.normalized) / originalPrice.normalized) * 100;
      return {
        original: null,
        normalized: Math.round(pct * 10) / 10,
        status: 'inferred',
        note: 'Calculado matemáticamente desde precio original y actual',
      };
    }
  }

  return { original: null, normalized: null, status: 'missing' };
}

export function parseIntegerField(raw: unknown): TrackedField<number> {
  if (raw === null || raw === undefined || isMissingValue(raw)) {
    return { original: raw ? String(raw) : null, normalized: null, status: 'missing' };
  }
  const original = String(raw).trim();
  const match = sanitizeText(original).replace(/[.,\s](?=\d{3}\b)/g, '').match(/-?\d+/);
  if (!match) {
    return { original, normalized: null, status: 'unrecognized', note: 'Número entero no reconocido' };
  }
  const val = Number.parseInt(match[0], 10);
  if (!Number.isFinite(val)) {
    return { original, normalized: null, status: 'unrecognized' };
  }
  if (val < 0) {
    return { original, normalized: null, status: 'invalid', note: 'Valor entero negativo' };
  }
  return { original, normalized: val, status: 'available' };
}

export interface ParsedTokenItem {
  original: string;
  normalized: string;
  isTruncatedFragment: boolean;
  isMalformed: boolean;
}

export interface ParsedListResult {
  items: ParsedTokenItem[];
  status: DataStatus;
  isTruncated: boolean;
  originalRaw: string | null;
  emptyCount: number;
  malformedCount: number;
  truncatedFragmentCount: number;
}

/**
 * Divide listas entrecomilladas tolerando comillas desbalanceadas y fragmentos truncados reales
 * (p. ej. `"item a",...b", "item c"` o `"item a"...b", "item c"` o `"item a..., "item b"`).
 */
function splitQuotedOrDelimitedList(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // Si usa formato entrecomillado (al menos 2 comillas dobles), separar por límites de cita sin romper por comillas faltantes
  const quoteCount = (trimmed.match(/"/g) ?? []).length;
  if (quoteCount >= 2) {
    return trimmed
      .split(/(?:"\s*,\s*"|"\s*,\s*(?=\.{3}|…)|(?:\.{3}|…)\s*,\s*"|"\s*(?=\.{3}|…))/)
      .map((s) => s.trim());
  }

  return trimmed.split(/[,;\n|•]+/).map((s) => s.trim());
}

/**
 * Divide listas de etiquetas o consultas de forma conservadora:
 * - Conserva el texto original de cada frase (incluyendo fragmentos truncados, marcados explícitamente).
 * - Nunca completa frases truncadas.
 * - Contabiliza ítems vacíos, malformados y truncados para Data Quality.
 */
export function parseTokenList(raw: unknown): ParsedListResult {
  if (raw === null || raw === undefined) {
    return {
      items: [],
      status: 'missing',
      isTruncated: false,
      originalRaw: null,
      emptyCount: 0,
      malformedCount: 0,
      truncatedFragmentCount: 0,
    };
  }

  let rawStr: string;
  let rawItems: string[];

  if (Array.isArray(raw)) {
    rawItems = raw.map((item) => String(item ?? ''));
    rawStr = rawItems.join(', ');
  } else {
    rawStr = String(raw);
    if (isMissingValue(rawStr)) {
      return {
        items: [],
        status: 'missing',
        isTruncated: false,
        originalRaw: rawStr.trim() || null,
        emptyCount: 0,
        malformedCount: 0,
        truncatedFragmentCount: 0,
      };
    }
    rawItems = splitQuotedOrDelimitedList(rawStr);
  }

  let isTruncated = hasTruncationIndicator(rawStr);
  let emptyCount = 0;
  let malformedCount = 0;
  let truncatedFragmentCount = 0;
  const items: ParsedTokenItem[] = [];

  for (const part of rawItems) {
    const rawTrimmed = part.trim();
    if (!rawTrimmed) {
      emptyCount += 1;
      continue;
    }

    // Detectar comillas desbalanceadas en el fragmento
    const startsQuote = rawTrimmed.startsWith('"');
    const endsQuote = rawTrimmed.endsWith('"');
    const hasUnbalancedQuote = startsQuote !== endsQuote;

    const unwrapped = rawTrimmed
      .replace(/^["']+/, '')
      .replace(/["']+$/, '')
      .trim();

    if (!unwrapped || isMissingValue(unwrapped)) {
      emptyCount += 1;
      continue;
    }

    const tokenTruncated = hasTruncationIndicator(unwrapped);
    if (tokenTruncated) {
      isTruncated = true;
      truncatedFragmentCount += 1;
      // Si es solo "..." o "…", registrar truncamiento sin añadir un token vacío
      if (/^(\.{3,}|…)$/.test(unwrapped)) {
        continue;
      }
      const normalized = normalizeConservative(unwrapped);
      items.push({
        original: unwrapped,
        normalized,
        isTruncatedFragment: true,
        isMalformed: hasUnbalancedQuote,
      });
      if (hasUnbalancedQuote) malformedCount += 1;
      continue;
    }

    const cleaned = sanitizeText(unwrapped).replace(/^[-*]\s+/, '').trim();
    if (!cleaned) {
      emptyCount += 1;
      continue;
    }

    const isMalformed = hasUnbalancedQuote || /,{2,}|^,|,$/.test(cleaned);
    if (isMalformed) malformedCount += 1;

    items.push({
      original: unwrapped,
      normalized: normalizeConservative(cleaned),
      isTruncatedFragment: false,
      isMalformed,
    });
  }

  if (items.length === 0 && !isTruncated) {
    return {
      items: [],
      status: 'missing',
      isTruncated: false,
      originalRaw: rawStr,
      emptyCount,
      malformedCount,
      truncatedFragmentCount,
    };
  }

  return {
    items,
    status: isTruncated ? 'incomplete' : 'available',
    isTruncated,
    originalRaw: rawStr,
    emptyCount,
    malformedCount,
    truncatedFragmentCount,
  };
}

/**
 * Heurística ligera local para detectar idioma de consultas cortas (incluye ES, EN, FR, DE, TR, IT, ZH).
 */
export function detectLanguageHeuristic(text: string): string | null {
  const clean = normalizeConservative(text);
  if (!clean || clean.length < 2) return null;

  if (/[\u4e00-\u9fff]/.test(clean)) return 'zh';

  const words = new Set(clean.split(/\s+/));

  const esSignals = ['para', 'con', 'camiseta', 'camisetas', 'ropa', 'regalo', 'personalizado', 'personalizada', 'plantilla', 'imprimible', 'boda', 'adultos', 'genero'];
  const enSignals = ['for', 'with', 'gift', 'gifts', 'shirt', 'shirts', 'tshirt', 'tshirts', 'tee', 'tees', 'funny', 'cat', 'cats', 'meme', 'custom', 'personalized', 'printable', 'template', 'vintage', 'retro', 'graphic', 'women', 'men'];
  const frSignals = ['pour', 'avec', 'femme', 'cadeau', 'mariage', 'pull', 'physique', 'droles', 'personnalise'];
  const deSignals = ['für', 'mit', 'geschenk', 'hochzeit', 'witzige', 'herren', 'personalisiert'];
  const trSignals = ['tisort', 'tisört', 'tisortleri', 'isortler', 'astroloji'];
  const itSignals = ['maglietta', 'regalo', 'gatto'];

  const scores: Record<string, number> = { es: 0, en: 0, fr: 0, de: 0, tr: 0, it: 0 };

  if (/[ñ¿¡áéíóú]/i.test(clean)) scores.es += 1.5;
  if (/[çàèêëîïôùû]/i.test(clean)) scores.fr += 1.2;
  if (/[äüß]/i.test(clean)) scores.de += 2;
  if (/[öığş]/i.test(clean)) scores.tr += 1.5;

  for (const w of words) {
    if (esSignals.includes(w)) scores.es += 2;
    if (enSignals.includes(w)) scores.en += 2;
    if (frSignals.includes(w)) scores.fr += 2;
    if (deSignals.includes(w)) scores.de += 2;
    if (trSignals.includes(w)) scores.tr += 2.5;
    if (itSignals.includes(w)) scores.it += 2.5;
  }

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] >= 1.5) {
    return ranked[0][0];
  }
  return null;
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}
