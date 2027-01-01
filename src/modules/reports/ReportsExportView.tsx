import { useState } from 'react';
import { Download, Eye, FileCode, FileJson, FileSpreadsheet, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Card, EmptyState } from '../../components/ui/Primitives';
import {
  generateCsvExport,
  generateFullJsonExport,
  generateMarkdownReport,
  type CsvExportTable,
  type ExportOutput,
} from '../../engine/exporter';
import { logActivity } from '../../db/database';
import { createId } from '../../engine/normalizer';

const CSV_TABLES: Array<{ id: CsvExportTable; label: string; description: string }> = [
  { id: 'products', label: 'Productos', description: 'Registros normalizados y originales con metadatos de informe.' },
  { id: 'tags', label: 'Etiquetas (detalle)', description: 'Cada aparición original y normalizada vinculada a su producto.' },
  { id: 'tag_frequencies', label: 'Frecuencias y coberturas', description: 'Ranking, frecuencia total, productos únicos, cobertura y denominador.' },
  { id: 'cooccurrences', label: 'Coocurrencias', description: 'Pares, tríos y cuartetos de etiquetas con productos de origen.' },
  { id: 'comparisons', label: 'Comparaciones Jaccard', description: 'Pares de productos con etiquetas compartidas, unión y similitud Jaccard.' },
  { id: 'queries', label: 'Consultas (Click Queries)', description: 'Frases observadas con idioma, truncamiento y producto origen.' },
  { id: 'prices', label: 'Precios', description: 'Precios actuales/originales, moneda, diferencias y coherencia de descuento.' },
];

export function ReportsExportView() {
  const { projectData, setActiveModule, notify } = useApp();
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');

  if (!projectData || projectData.products.length === 0) {
    return (
      <EmptyState
        icon={<Download size={24} />}
        title="Sin datos para exportar"
        description="Importa informes en tu proyecto activo para generar el informe consolidado en Markdown, el contrato completo JSON y los CSV independientes."
        action={
          <button type="button" className="btn-primary" onClick={() => setActiveModule('import')}>
            <Upload size={15} />
            Importar informe
          </button>
        }
      />
    );
  }

  const exportCtx = {
    project: projectData.project,
    reports: projectData.reports,
    imports: projectData.imports,
    products: projectData.products,
    tags: projectData.tags,
    queries: projectData.queries,
  };

  const triggerDownload = async (output: ExportOutput) => {
    const blob = new Blob([output.content], { type: output.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = output.fileName;
    a.click();
    URL.revokeObjectURL(url);

    await logActivity({
      id: createId('act'),
      projectId: projectData.project.id,
      timestamp: new Date().toISOString(),
      type: 'export_generated',
      summary: `Exportación generada: ${output.fileName}`,
    });
    notify('success', `Archivo "${output.fileName}" descargado.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700 }}>Informes y Exportación 1.1</h1>
        <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)' }}>
          Entrega estructurada de <strong>{projectData.project.name}</strong> lista para inspección humana o análisis estratégico externo en ChatGPT.
        </p>
      </div>

      {/* A. Markdown y B. JSON completo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px' }}>
        <Card>
          <h2 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: 700 }}>A. Informe Consolidado en Markdown (.md)</h2>
          <p style={{ margin: '0 0 14px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            Resumen legible del conjunto: fecha de captura, Data Quality, frecuencias y coberturas, combinaciones coocurrentes, Top 3 Jaccard, consultas observadas, precios y limitaciones.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void triggerDownload(generateMarkdownReport(exportCtx))}
            >
              <FileCode size={14} />
              Descargar .md
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                const out = generateMarkdownReport(exportCtx);
                setPreviewTitle(out.fileName);
                setPreviewText(out.content);
              }}
            >
              <Eye size={14} />
              Vista previa
            </button>
          </div>
        </Card>

        <Card>
          <h2 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: 700 }}>B. Contrato Estructurado JSON (.json)</h2>
          <p style={{ margin: '0 0 14px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            Exportación completa con proyecto, importaciones, informes, productos, etiquetas originales/normalizadas, consultas, precios, estados de calidad, estadísticas y parámetros de cálculo.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void triggerDownload(generateFullJsonExport(exportCtx))}
            >
              <FileJson size={14} />
              Descargar .json
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                const out = generateFullJsonExport(exportCtx);
                setPreviewTitle(out.fileName);
                setPreviewText(out.content);
              }}
            >
              <Eye size={14} />
              Vista previa
            </button>
          </div>
        </Card>
      </div>

      {/* C. Exportaciones CSV independientes */}
      <Card>
        <h2 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: 700 }}>C. Exportaciones CSV independientes (7 tablas)</h2>
        <p style={{ margin: '0 0 14px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
          Cada archivo conserva los identificadores de producto e informe para rastrear cualquier cifra hasta su origen.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
          {CSV_TABLES.map((tbl) => (
            <div
              key={tbl.id}
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-surface-subtle)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: '13px' }}>{tbl.label}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{tbl.description}</div>
              </div>
              <div>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '5px 10px', fontSize: '12px' }}
                  onClick={() => void triggerDownload(generateCsvExport(exportCtx, tbl.id))}
                >
                  <FileSpreadsheet size={13} />
                  Descargar CSV
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {previewText !== null && (
        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Vista previa: {previewTitle}</h2>
            <button type="button" className="btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setPreviewText(null)}>
              Cerrar
            </button>
          </div>
          <pre
            style={{
              margin: 0,
              padding: '14px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-subtle)',
              fontFamily: 'var(--font-mono)',
              fontSize: '12px',
              maxHeight: '460px',
              overflow: 'auto',
              whiteSpace: 'pre-wrap',
            }}
          >
            {previewText}
          </pre>
        </Card>
      )}
    </div>
  );
}
