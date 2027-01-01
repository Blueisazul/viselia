import { describe, expect, it } from 'vitest';
import {
  decodeHtmlEntities,
  detectLanguageHeuristic,
  hasTruncationIndicator,
  parseDiscountField,
  parsePriceField,
  parseTokenList,
} from '../src/engine/normalizer';

describe('Normalizer — entidades HTML, precios, descuentos, truncamiento e idiomas', () => {
  it('decodifica entidades HTML nombradas y numéricas sin DOM', () => {
    expect(decodeHtmlEntities('Agenda &amp; Notas &euro; &#39;2026&#39;')).toBe("Agenda & Notas € '2026'");
  });

  it('nunca convierte valores ausentes en cero', () => {
    const missing1 = parsePriceField('');
    const missing2 = parsePriceField('N/A');
    const missing3 = parsePriceField(null);

    expect(missing1.amount.status).toBe('missing');
    expect(missing1.amount.normalized).toBeNull();
    expect(missing2.amount.status).toBe('missing');
    expect(missing2.amount.normalized).toBeNull();
    expect(missing3.amount.status).toBe('missing');
    expect(missing3.amount.normalized).toBeNull();
  });

  it('extrae precios con coma decimal, punto decimal y detecta moneda', () => {
    const eur = parsePriceField('12,50 €');
    expect(eur.amount.status).toBe('available');
    expect(eur.amount.normalized).toBe(12.5);
    expect(eur.currency.normalized).toBe('EUR');

    const usd = parsePriceField('$24.99 USD');
    expect(usd.amount.status).toBe('available');
    expect(usd.amount.normalized).toBe(24.99);
    expect(usd.currency.normalized).toBe('USD');
  });

  it('distingue descuento explícito (available) de descuento inferido (inferred)', () => {
    const curr = parsePriceField('12,50 €').amount;
    const orig = parsePriceField('25,00 €').amount;

    const inferred = parseDiscountField(null, curr, orig);
    expect(inferred.status).toBe('inferred');
    expect(inferred.normalized).toBe(50);

    const explicit = parseDiscountField('20%', curr, orig);
    expect(explicit.status).toBe('available');
    expect(explicit.normalized).toBe(20);
  });

  it('detecta indicadores de truncamiento en listas y marca estado incomplete', () => {
    expect(hasTruncationIndicator('tag1, tag2, ...')).toBe(true);
    expect(hasTruncationIndicator('tag1, tag2…')).toBe(true);
    expect(hasTruncationIndicator('tag1, tag2 +4 más')).toBe(true);

    const parsed = parseTokenList('invitacion boda, plantilla editable, ...');
    expect(parsed.isTruncated).toBe(true);
    expect(parsed.status).toBe('incomplete');
    expect(parsed.items.length).toBe(2);
  });

  it('identifica idiomas principales en consultas cortas', () => {
    expect(detectLanguageHeuristic('regalo personalizado para boda')).toBe('es');
    expect(detectLanguageHeuristic('wedding invitation printable template')).toBe('en');
    expect(detectLanguageHeuristic('cadeau personnalisé pour mariage')).toBe('fr');
    expect(detectLanguageHeuristic('geschenk personalisiert für hochzeit')).toBe('de');
  });
});
