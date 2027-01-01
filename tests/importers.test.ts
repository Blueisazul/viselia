import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { parseMarkdownSource } from '../src/engine/importers/markdownImporter';
import { parseCsvSource, parseJsonSource, parseXlsxBuffer } from '../src/engine/importers/tabularImporters';
import { buildImportPreview } from '../src/engine/importers/fieldMapper';
import {
  REPRESENTATIVE_CSV,
  REPRESENTATIVE_JSON,
  REPRESENTATIVE_MARKDOWN,
} from './fixtures/sampleMarketData';

describe('Data Import Pipeline — Markdown, CSV, JSON, XLSX, duplicados y calidad', () => {
  it('importa Markdown representativo con 13 etiquetas, truncamiento, valores ausentes, descuentos y duplicados', () => {
    const parsed = parseMarkdownSource(REPRESENTATIVE_MARKDOWN);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.records).toHaveLength(4);

    const preview = buildImportPreview({
      projectId: 'prj_test',
      format: 'markdown-paste',
      fileName: null,
      fileSizeBytes: REPRESENTATIVE_MARKDOWN.length,
      reportName: 'Captura Test',
      sourceLabel: 'Prueba unitaria',
      capturedAt: '2026-04-01',
      notes: '',
      rawRecords: parsed.records,
      detectedColumns: parsed.columns,
    });

    expect(preview.products).toHaveLength(4);

    // Producto 1: 13 etiquetas exactas, entidades HTML decodificadas, descuento inferido 50%
    const p1 = preview.products[0];
    expect(p1.title.original).toContain('&amp;');
    expect(p1.title.normalized).toBe('Agenda Digital 2026 & Planificador Minimalista');
    expect(p1.currentPrice.normalized).toBe(12.5);
    expect(p1.originalPrice.normalized).toBe(25);
    expect(p1.discountPercent.status).toBe('inferred');
    expect(p1.discountPercent.normalized).toBe(50);
    expect(p1.currency.normalized).toBe('EUR');
    expect(p1.tagsMeta.isTruncated).toBe(false);
    expect(preview.tags.filter((t) => t.productId === p1.id)).toHaveLength(13);

    // Producto 2: lista truncada y descuento explícito 20%
    const p2 = preview.products[1];
    expect(p2.tagsMeta.isTruncated).toBe(true);
    expect(p2.tagsMeta.status).toBe('incomplete');
    expect(p2.discountPercent.status).toBe('available');
    expect(p2.discountPercent.normalized).toBe(20);
    expect(p2.quality.isIncomplete).toBe(true);

    // Producto 3: precio ausente (nunca 0)
    const p3 = preview.products[2];
    expect(p3.currentPrice.status).toBe('missing');
    expect(p3.currentPrice.normalized).toBeNull();
    expect(p3.quality.hasMissingPrice).toBe(true);

    // Producto 4: detectado como duplicado del producto 1 por URL
    const p4 = preview.products[3];
    expect(p4.quality.isDuplicate).toBe(true);
    expect(p4.quality.duplicateOfProductId).toBe(p1.id);
    expect(preview.stats.duplicateCount).toBe(1);
  });

  it('importa CSV correctamente conservando valores ausentes', () => {
    const parsed = parseCsvSource(REPRESENTATIVE_CSV);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.records).toHaveLength(2);

    const preview = buildImportPreview({
      projectId: 'prj_test',
      format: 'csv',
      fileName: 'sample.csv',
      fileSizeBytes: REPRESENTATIVE_CSV.length,
      reportName: 'CSV Test',
      sourceLabel: 'CSV',
      capturedAt: '2026-04-02',
      notes: '',
      rawRecords: parsed.records,
      detectedColumns: parsed.columns,
    });

    expect(preview.products).toHaveLength(2);
    expect(preview.products[0].currentPrice.normalized).toBe(9.9);
    expect(preview.products[1].currentPrice.status).toBe('missing');
    expect(preview.products[1].currentPrice.normalized).toBeNull();
  });

  it('importa JSON anidado y rechaza JSON malformado con error claro', () => {
    const ok = parseJsonSource(REPRESENTATIVE_JSON);
    expect(ok.errors).toHaveLength(0);
    expect(ok.records).toHaveLength(1);

    const bad = parseJsonSource('{ invalid json');
    expect(bad.errors.length).toBeGreaterThan(0);
    expect(bad.records).toHaveLength(0);
  });

  it('importa formato multilínea con TÍTULO (Bestseller), CLICK QUERIES (N), TAGS (13) y bloque PRECIO', () => {
    const structuredBlock = `TÍTULO (Bestseller):
Happy Cat Dreamcore T-shirt, Funny Cats Shirt, Meme Tee

URL:
https://tienda-ejemplo.local/item/4340270837

CLICK QUERIES (209):
"shirts", "cat shirt funny", "raccoon tshirt,", "...rt", "f..."

TAGS (13):
"Funny Cat Meme", "Silly Cats", "Brainrot Shirt", "Unhinged Clothes", "Cute Kitten T-shirt", "Ironic Shirts", "Weird Tee", "Cat Lover Gifts", "Dreamcore Tshirt", "Gen Z Humor", "Meme Tees", "fantasycore T-shirts", "Comfort Colors"

PRECIO:
PRECIO ACTUAL: USD 14.57
PRECIO ORIGINAL: USD 32.36
DESCUENTO MOSTRADO: 55%

---

TÍTULO (Bestseller):
Funny Cowboy Cat T-shirt, Meme Shirts, Gag Gifts

URL:
https://tienda-ejemplo.local/item/4463446625

CLICK QUERIES (206):
"comfort colors cowboy cat shirt", "funny cat shirt", "meme shirt"

TAGS (13):
"Funny Cat T-shirt", "Unisex Graphic Tee", "Comfort Colors", "Ironic Tshirt", "Ironic Shirt", "Gag Gifts", "Trendy T-shirt", "Sarcastic Clothes", "Gen Z Humor", "Cowboy Cat T-shirt", "Meme Tshirts", "Western Tshirt", "Retro Tees"

PRECIO:
PRECIO ACTUAL: USD 14.57
PRECIO ORIGINAL: USD 32.36
DESCUENTO MOSTRADO: 55%`;

    const parsed = parseMarkdownSource(structuredBlock);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.records).toHaveLength(2);

    const preview = buildImportPreview({
      projectId: 'prj_test',
      format: 'markdown-paste',
      fileName: null,
      fileSizeBytes: structuredBlock.length,
      reportName: 'Bloques Estructurados',
      sourceLabel: 'Pegado manual',
      capturedAt: '2026-04-03',
      notes: '',
      rawRecords: parsed.records,
      detectedColumns: parsed.columns,
    });

    expect(preview.products).toHaveLength(2);

    const first = preview.products[0];
    expect(first.title.normalized).toBe('Happy Cat Dreamcore T-shirt, Funny Cats Shirt, Meme Tee');
    expect(first.extraFields['Distintivo']).toBe('Bestseller');
    expect(first.url.normalized).toBe('https://tienda-ejemplo.local/item/4340270837');
    expect(first.currentPrice.normalized).toBe(14.57);
    expect(first.originalPrice.normalized).toBe(32.36);
    expect(first.currency.normalized).toBe('USD');
    expect(first.discountPercent.status).toBe('available');
    expect(first.discountPercent.normalized).toBe(55);
    expect(first.reportedQueryCount.normalized).toBe(209);
    expect(first.queriesMeta.isTruncated).toBe(true);
    expect(first.tagsMeta.isTruncated).toBe(false);

    const firstTags = preview.tags.filter((t) => t.productId === first.id);
    expect(firstTags).toHaveLength(13);
    expect(firstTags[0].normalized).toBe('funny cat meme');

    const firstQueries = preview.queries.filter((q) => q.productId === first.id);
    // Conserva las 5 frases originales marcando "...rt" y "f..." como fragmentos truncados sin completarlos
    expect(firstQueries).toHaveLength(5);
    expect(firstQueries.filter((q) => !q.isTruncatedFragment).map((q) => q.normalized)).toEqual([
      'shirts',
      'cat shirt funny',
      'raccoon tshirt',
    ]);
    expect(firstQueries.filter((q) => q.isTruncatedFragment).map((q) => q.original)).toEqual([
      '...rt',
      'f...',
    ]);
  });

  it('importa archivo XLSX generado en memoria mediante SheetJS', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      {
        Título: 'Pack Plantillas Facturas',
        Competidor: 'Estudio Pro',
        'Precio actual': '19.50 EUR',
        Etiquetas: 'factura editable, plantilla negocio',
      },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Productos');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const parsed = parseXlsxBuffer(buf);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.sheetNames).toEqual(['Productos']);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0]['Título']).toBe('Pack Plantillas Facturas');
  });
});
