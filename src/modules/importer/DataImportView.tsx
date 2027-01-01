import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCode2, FileSpreadsheet, FileText, FolderPlus, Upload, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Card, EmptyState } from '../../components/ui/Primitives';
import { Badge, DataStatusBadge } from '../../components/ui/Badge';
import type { FieldMappingConfig, ImportFormat, TargetFieldKey } from '../../types/domain';
import {
  buildImportPreview,
  inferFieldMapping,
  MAX_IMPORT_FILE_BYTES,
  type RawRecord,
} from '../../engine/importers/fieldMapper';
import { parseMarkdownSource } from '../../engine/importers/markdownImporter';
import { parseCsvSource, parseJsonSource, parseXlsxBuffer } from '../../engine/importers/tabularImporters';

const TARGET_FIELD_OPTIONS: Array<{ value: TargetFieldKey; label: string }> = [
  { value: 'title', label: 'Título del producto' },
  { value: 'url', label: 'URL de referencia' },
  { value: 'category', label: 'Categoría' },
  { value: 'currentPrice', label: 'Precio actual' },
  { value: 'originalPrice', label: 'Precio original' },
  { value: 'discountPercent', label: 'Descuento (%)' },
  { value: 'currency', label: 'Moneda' },
  { value: 'tags', label: 'Etiquetas' },
  { value: 'queries', label: 'Consultas asociadas' },
  { value: 'reportedQueryCount', label: 'Contador global de consultas' },
  { value: 'ignore', label: 'Conservar como campo extra (ignorar mapeo)' },
];

const DEMO_MARKDOWN_TEMPLATE = `TÍTULO (Bestseller):
Happy Cat Dreamcore T-shirt, Funny Cats Shirt, Meme Tee, Silly Kitten Tee, Cat Lover Gifts, Weird Tees, Gen Z Humor Tshirt

URL:
https://ejemplo.local/productos/happy-cat-dreamcore-tshirt

CLICK QUERIES (18):
"cat shirt funny", "cat meme shirt", "meme shirt", "funny graphic tee", "silly cat meme shirt", "cursed cat tee", "weird cat shirts", "silly kitten meme", "...rt"

TAGS (13):
"Funny Cat Meme", "Silly Cats", "Brainrot Shirt", "Unhinged Clothes", "Cute Kitten T-shirt", "Ironic Shirts", "Weird Tee", "Cat Lover Gifts", "Dreamcore Tshirt", "Gen Z Humor", "Meme Tees", "Fantasycore T-shirts", "Comfort Colors"

PRECIO:
PRECIO ACTUAL: USD 14.57
PRECIO ORIGINAL: USD 32.36
DESCUENTO MOSTRADO: 55%

---

TÍTULO (Bestseller):
Funny Cowboy Cat T-shirt, Meme Shirts, Cats Lover Gift, Gag Gifts, Comfort Colors, Unisex Graphic Tee, Ironic Tshirts, Weird Tees

URL:
https://ejemplo.local/productos/funny-cowboy-cat-tshirt

CLICK QUERIES (12):
"comfort colors cowboy cat shirt", "funny cat shirt", "meme shirt", "cowboy graphic tee", "funny vintage style tshirt", "sarcastic animal t shirt", "f..."

TAGS (13):
"Funny Cat T-shirt", "Unisex Graphic Tee", "Comfort Colors", "Ironic Tshirt", "Ironic Shirt", "Gag Gifts", "Trendy T-shirt", "Sarcastic Clothes", "Gen Z Humor", "Cowboy Cat T-shirt", "Meme Tshirts", "Western Tshirt", "Retro Tees"

PRECIO:
PRECIO ACTUAL: USD 14.57
PRECIO ORIGINAL: USD 32.36
DESCUENTO MOSTRADO: 55%`;

interface ParsedStaging {
  format: ImportFormat;
  fileName: string | null;
  fileSizeBytes: number;
  records: RawRecord[];
  columns: string[];
  errors: string[];
  warnings: string[];
  xlsxBuffer?: ArrayBuffer;
  sheetNames?: string[];
  selectedSheet?: string;
}

export function DataImportView() {
  const { activeProjectId, projectData, setActiveModule, confirmImport, notify } = useApp();

  const [inputMode, setInputMode] = useState<'paste' | 'file'>('paste');
  const [markdownText, setMarkdownText] = useState('');
  const [reportName, setReportName] = useState(`Captura ${new Date().toISOString().slice(0, 10)}`);
  const [sourceLabel, setSourceLabel] = useState('Informe manual');
  const [capturedAt, setCapturedAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const [staging, setStaging] = useState<ParsedStaging | null>(null);
  const [mapping, setMapping] = useState<FieldMappingConfig>({});
  const [fileError, setFileError] = useState<string | null>(null);
  const [isCommitting, setIsCommitting] = useState(false);

  const preview = useMemo(() => {
    if (!staging || !activeProjectId) return null;
    return buildImportPreview({
      projectId: activeProjectId,
      format: staging.format,
      fileName: staging.fileName,
      fileSizeBytes: staging.fileSizeBytes,
      reportName,
      sourceLabel,
      capturedAt,
      notes,
      rawRecords: staging.records,
      detectedColumns: staging.columns,
      fieldMapping: mapping,
      existingProducts: projectData?.products ?? [],
      parserErrors: staging.errors,
      parserWarnings: staging.warnings,
    });
  }, [staging, activeProjectId, reportName, sourceLabel, capturedAt, notes, mapping, projectData?.products]);

  if (!activeProjectId || !projectData) {
    return (
      <EmptyState
        icon={<FolderPlus size={24} />}
        title="Necesitas un proyecto activo para importar"
        description="Crea o selecciona un proyecto primero para aislar tus informes y resultados de análisis."
        action={
          <button type="button" className="btn-primary" onClick={() => setActiveModule('projects')}>
            Ir a Gestor de Proyectos
          </button>
        }
      />
    );
  }

  const handleAnalyzePastedMarkdown = () => {
    setFileError(null);
    const bytes = new Blob([markdownText]).size;
    if (bytes > MAX_IMPORT_FILE_BYTES) {
      setFileError('El texto pegado excede el límite máximo seguro de 10 MB.');
      return;
    }
    const parsed = parseMarkdownSource(markdownText);
    if (parsed.frontmatter?.title) setReportName(parsed.frontmatter.title);
    if (parsed.frontmatter?.createdAt) setCapturedAt(parsed.frontmatter.createdAt.slice(0, 10));
    setStaging({
      format: 'markdown-paste',
      fileName: null,
      fileSizeBytes: bytes,
      ...parsed,
    });
    setMapping(inferFieldMapping(parsed.columns));
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setFileError(`El archivo supera el límite máximo permitido (10 MB). Tamaño: ${(file.size / 1024 / 1024).toFixed(2)} MB.`);
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['md', 'markdown', 'txt', 'json', 'csv', 'xlsx', 'xls'].includes(ext)) {
      setFileError('Formato no soportado. Usa archivos .md, .json, .csv o .xlsx.');
      return;
    }

    if (!reportName || reportName.startsWith('Captura ')) {
      setReportName(file.name.replace(/\.[^.]+$/, ''));
    }

    try {
      if (ext === 'xlsx' || ext === 'xls') {
        const buffer = await file.arrayBuffer();
        const parsed = parseXlsxBuffer(buffer);
        setStaging({
          format: 'xlsx',
          fileName: file.name,
          fileSizeBytes: file.size,
          records: parsed.records,
          columns: parsed.columns,
          errors: parsed.errors,
          warnings: parsed.warnings,
          xlsxBuffer: buffer,
          sheetNames: parsed.sheetNames,
          selectedSheet: parsed.sheetNames[0],
        });
        setMapping(inferFieldMapping(parsed.columns));
      } else {
        const text = await file.text();
        let format: ImportFormat = 'markdown-file';
        let parsed;
        if (ext === 'json') {
          format = 'json';
          parsed = parseJsonSource(text);
        } else if (ext === 'csv') {
          format = 'csv';
          parsed = parseCsvSource(text);
        } else {
          format = 'markdown-file';
          parsed = parseMarkdownSource(text);
        }
        setStaging({
          format,
          fileName: file.name,
          fileSizeBytes: file.size,
          ...parsed,
        });
        setMapping(inferFieldMapping(parsed.columns));
      }
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Error al leer el archivo local.');
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!staging?.xlsxBuffer) return;
    const parsed = parseXlsxBuffer(staging.xlsxBuffer, sheetName);
    setStaging({
      ...staging,
      records: parsed.records,
      columns: parsed.columns,
      errors: parsed.errors,
      warnings: parsed.warnings,
      selectedSheet: sheetName,
    });
    setMapping(inferFieldMapping(parsed.columns));
  };

  const handleConfirm = async () => {
    if (!preview || preview.products.length === 0) return;
    setIsCommitting(true);
    try {
      await confirmImport(preview);
      setStaging(null);
      setMarkdownText('');
      setActiveModule('tags');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al guardar la importación.');
    } finally {
      setIsCommitting(false);
    }
  };

  const handleCancel = () => {
    setStaging(null);
    setFileError(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700 }}>Importar Datos</h1>
        <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
          Introduce datos manualmente en <strong>{projectData.project.name}</strong> mediante Markdown, JSON, CSV o XLSX. Todo se procesa localmente sin enviar nada a servidores externos.
        </p>
      </div>

      {/* Metadatos del informe */}
      <Card>
        <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>1. Metadatos del informe</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          <div>
            <label htmlFor="imp-report-name" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
              Nombre del informe
            </label>
            <input
              id="imp-report-name"
              type="text"
              className="input-field"
              value={reportName}
              onChange={(e) => setReportName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="imp-source" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
              Fuente / Origen del archivo
            </label>
            <input
              id="imp-source"
              type="text"
              className="input-field"
              placeholder="Ej. Hoja de mercado, Notas de investigación..."
              value={sourceLabel}
              onChange={(e) => setSourceLabel(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="imp-date" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
              Fecha de captura
            </label>
            <input
              id="imp-date"
              type="date"
              className="input-field"
              value={capturedAt}
              onChange={(e) => setCapturedAt(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="imp-notes" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
              Notas (opcional)
            </label>
            <input
              id="imp-notes"
              type="text"
              className="input-field"
              placeholder="Contexto de la captura..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {/* Selector de entrada */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>2. Fuente de datos</h2>
          <div style={{ display: 'flex', gap: '6px' }} role="tablist" aria-label="Modo de importación">
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'paste'}
              className={inputMode === 'paste' ? 'btn-primary' : 'btn-secondary'}
              onClick={() => setInputMode('paste')}
            >
              <FileText size={14} />
              Pegar Markdown
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'file'}
              className={inputMode === 'file' ? 'btn-primary' : 'btn-secondary'}
              onClick={() => setInputMode('file')}
            >
              <FileSpreadsheet size={14} />
              Subir archivo (.md, .json, .csv, .xlsx)
            </button>
          </div>
        </div>

        {inputMode === 'paste' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <label htmlFor="md-paste-area" style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
              Pega tablas Markdown o bloques con encabezados y propiedades (ej. <code>- Precio actual: 19,90 €</code>, <code>- Etiquetas: ...</code>, <code>- Consultas: ...</code>).
            </label>
            <textarea
              id="md-paste-area"
              rows={10}
              className="input-field"
              style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px' }}
              placeholder="## Nombre del producto&#10;- Competidor: Tienda A&#10;- Precio actual: 19,90 €&#10;- Etiquetas: etiqueta 1, etiqueta 2&#10;- Consultas: consulta 1, consulta 2"
              value={markdownText}
              onChange={(e) => setMarkdownText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setMarkdownText(DEMO_MARKDOWN_TEMPLATE)}
              >
                <FileCode2 size={14} />
                Insertar plantilla Markdown de prueba
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!markdownText.trim()}
                onClick={handleAnalyzePastedMarkdown}
              >
                <Upload size={14} />
                Analizar y previsualizar
              </button>
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: '28px 20px',
              borderRadius: 'var(--radius-md)',
              border: '2px dashed var(--border-default)',
              backgroundColor: 'var(--bg-surface-subtle)',
              textAlign: 'center',
            }}
          >
            <Upload size={24} style={{ color: 'var(--accent-600)', marginBottom: '8px' }} />
            <div style={{ fontWeight: 600, marginBottom: '4px' }}>Selecciona un archivo local (máx. 10 MB)</div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
              Formatos admitidos: Markdown (.md), JSON (.json), CSV (.csv) y Excel (.xlsx)
            </div>
            <input
              type="file"
              aria-label="Seleccionar archivo de datos"
              accept=".md,.markdown,.txt,.json,.csv,.xlsx,.xls"
              onChange={handleFileSelected}
            />
          </div>
        )}

        {fileError && (
          <div
            role="alert"
            style={{
              marginTop: '12px',
              padding: '10px 14px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--status-danger-bg)',
              color: 'var(--status-danger-text)',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '13px',
            }}
          >
            <XCircle size={16} />
            {fileError}
          </div>
        )}
      </Card>

      {/* Mapeo y vista previa */}
      {staging && preview && (
        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>3. Mapeo de campos y vista previa</h2>
              <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                Verifica los datos detectados antes de guardarlos. Los valores ausentes nunca se convierten en cero.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Badge variant="accent">{preview.stats.validCount} productos válidos</Badge>
              <Badge variant="info">{preview.stats.totalTags} etiquetas</Badge>
              <Badge variant="info">{preview.stats.totalQueries} consultas</Badge>
              {preview.stats.incompleteCount > 0 && (
                <Badge variant="warning">{preview.stats.incompleteCount} incompletos</Badge>
              )}
              {preview.stats.duplicateCount > 0 && (
                <Badge variant="danger">{preview.stats.duplicateCount} posibles duplicados</Badge>
              )}
            </div>
          </div>

          {/* Selector de hoja XLSX */}
          {staging.sheetNames && staging.sheetNames.length > 1 && (
            <div style={{ marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <label htmlFor="xlsx-sheet-select" style={{ fontSize: '12.5px', fontWeight: 600 }}>
                Hoja de cálculo:
              </label>
              <select
                id="xlsx-sheet-select"
                className="input-field"
                style={{ width: 'auto' }}
                value={staging.selectedSheet}
                onChange={(e) => handleSheetChange(e.target.value)}
              >
                {staging.sheetNames.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Errores y advertencias */}
          {preview.errors.length > 0 && (
            <div
              role="alert"
              style={{
                marginBottom: '12px',
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--status-danger-bg)',
                color: 'var(--status-danger-text)',
                border: 'none',
                fontSize: '12.5px',
              }}
            >
              <strong>Errores detectados:</strong>
              <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                {preview.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {preview.warnings.length > 0 && (
            <div
              style={{
                marginBottom: '12px',
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--status-warning-bg)',
                color: 'var(--status-warning-text)',
                border: 'none',
                fontSize: '12.5px',
              }}
            >
              <strong style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertTriangle size={14} /> Advertencias:
              </strong>
              <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                {preview.warnings.slice(0, 6).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Mapeo interactivo de columnas */}
          {staging.columns.length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ margin: '0 0 8px', fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Mapeo de columnas detectadas ({staging.columns.length})
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                {staging.columns.map((col) => (
                  <div
                    key={col}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-subtle)',
                    }}
                  >
                    <div style={{ fontSize: '11.5px', fontWeight: 600, marginBottom: '4px', color: 'var(--text-primary)' }}>
                      {col}
                    </div>
                    <select
                      aria-label={`Mapear columna ${col}`}
                      className="input-field"
                      style={{ padding: '5px 8px', fontSize: '12px' }}
                      value={mapping[col] ?? 'ignore'}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [col]: e.target.value as TargetFieldKey,
                        }))
                      }
                    >
                      {TARGET_FIELD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tabla de vista previa */}
          {preview.products.length > 0 && (
            <div style={{ overflowX: 'auto', marginBottom: '16px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-default)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '8px' }}>Título normalizado</th>
                    <th style={{ padding: '8px' }}>Precio actual</th>
                    <th style={{ padding: '8px' }}>Precio original</th>
                    <th style={{ padding: '8px' }}>Descuento</th>
                    <th style={{ padding: '8px' }}>Etiquetas</th>
                    <th style={{ padding: '8px' }}>Consultas</th>
                    <th style={{ padding: '8px' }}>Calidad</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.products.slice(0, 25).map((p) => {
                    const pTags = preview.tags.filter((t) => t.productId === p.id);
                    const pQueries = preview.queries.filter((q) => q.productId === p.id);
                    return (
                      <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '8px', maxWidth: '280px' }}>
                          <div style={{ fontWeight: 600 }}>{p.title.normalized ?? '—'}</div>
                          {p.title.status !== 'available' && <DataStatusBadge status={p.title.status} note={p.title.note} />}
                        </td>
                        <td style={{ padding: '8px' }}>
                          {p.currentPrice.normalized !== null ? (
                            <strong>
                              {p.currentPrice.normalized} {p.currency.normalized ?? ''}
                            </strong>
                          ) : (
                            <DataStatusBadge status={p.currentPrice.status} note={p.currentPrice.note} />
                          )}
                        </td>
                        <td style={{ padding: '8px' }}>
                          {p.originalPrice.normalized !== null ? (
                            <span>
                              {p.originalPrice.normalized} {p.currency.normalized ?? ''}
                            </span>
                          ) : (
                            <DataStatusBadge status={p.originalPrice.status} note={p.originalPrice.note} />
                          )}
                        </td>
                        <td style={{ padding: '8px' }}>
                          {p.discountPercent.normalized !== null ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {p.discountPercent.normalized}%
                              {p.discountPercent.status === 'inferred' && <DataStatusBadge status="inferred" note={p.discountPercent.note} />}
                            </span>
                          ) : (
                            <DataStatusBadge status={p.discountPercent.status} />
                          )}
                        </td>
                        <td style={{ padding: '8px' }}>
                          {pTags.length}{' '}
                          {p.tagsMeta.isTruncated && <DataStatusBadge status="incomplete" note="Lista truncada o parcial" />}
                        </td>
                        <td style={{ padding: '8px' }}>
                          {pQueries.length}
                          {p.reportedQueryCount.normalized !== null ? ` / ${p.reportedQueryCount.normalized}` : ''}{' '}
                          {p.queriesMeta.isTruncated && <DataStatusBadge status="incomplete" note="Lista truncada o parcial" />}
                        </td>
                        <td style={{ padding: '8px' }}>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {p.quality.isDuplicate && <Badge variant="danger">Duplicado</Badge>}
                            {p.quality.isIncomplete ? (
                              <Badge variant="warning" title={p.quality.warnings.join('; ')}>
                                Incompleto
                              </Badge>
                            ) : (
                              <Badge variant="success">OK</Badge>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {preview.products.length > 25 && (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>
                  Mostrando los primeros 25 de {preview.products.length} productos detectados.
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn-secondary" onClick={handleCancel}>
              Cancelar importación
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={preview.products.length === 0 || isCommitting}
              onClick={handleConfirm}
            >
              <CheckCircle2 size={15} />
              {isCommitting ? 'Guardando localmente...' : `Confirmar e importar (${preview.products.length})`}
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}
