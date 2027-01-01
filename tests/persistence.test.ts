import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  commitImportBundle,
  deleteProjectCascade,
  listProjects,
  loadProjectDataset,
  resetDBConnection,
  saveProject,
} from '../src/db/database';
import { SCHEMA_VERSION, type Project } from '../src/types/domain';
import { parseMarkdownSource } from '../src/engine/importers/markdownImporter';
import { buildImportPreview } from '../src/engine/importers/fieldMapper';
import { REPRESENTATIVE_MARKDOWN } from './fixtures/sampleMarketData';

describe('Persistencia local en IndexedDB', () => {
  beforeEach(() => {
    resetDBConnection();
  });

  it('guarda proyectos, importa informes aislados por proyecto y elimina en cascada', async () => {
    const now = new Date().toISOString();
    const projectA: Project = {
      id: 'prj_a',
      schemaVersion: SCHEMA_VERSION,
      name: 'Proyecto A',
      description: 'Desc A',
      marketScope: 'Digital',
      createdAt: now,
      updatedAt: now,
    };
    const projectB: Project = {
      id: 'prj_b',
      schemaVersion: SCHEMA_VERSION,
      name: 'Proyecto B',
      description: 'Desc B',
      marketScope: 'Físico',
      createdAt: now,
      updatedAt: now,
    };

    await saveProject(projectA);
    await saveProject(projectB);

    const projects = await listProjects();
    expect(projects.some((p) => p.id === 'prj_a')).toBe(true);
    expect(projects.some((p) => p.id === 'prj_b')).toBe(true);

    const parsed = parseMarkdownSource(REPRESENTATIVE_MARKDOWN);
    const preview = buildImportPreview({
      projectId: 'prj_a',
      format: 'markdown-paste',
      fileName: null,
      fileSizeBytes: REPRESENTATIVE_MARKDOWN.length,
      reportName: 'Informe A1',
      sourceLabel: 'Manual',
      capturedAt: '2026-04-01',
      notes: '',
      rawRecords: parsed.records,
      detectedColumns: parsed.columns,
    });

    await commitImportBundle({
      report: {
        id: preview.products[0].reportId,
        projectId: 'prj_a',
        schemaVersion: SCHEMA_VERSION,
        name: 'Informe A1',
        sourceLabel: 'Manual',
        capturedAt: '2026-04-01',
        importedAt: now,
        notes: '',
        importId: preview.products[0].importId,
        productCount: preview.products.length,
        incompleteCount: preview.stats.incompleteCount,
        duplicateCount: preview.stats.duplicateCount,
      },
      importRecord: {
        id: preview.products[0].importId,
        projectId: 'prj_a',
        reportId: preview.products[0].reportId,
        schemaVersion: SCHEMA_VERSION,
        format: 'markdown-paste',
        fileName: null,
        fileSizeBytes: REPRESENTATIVE_MARKDOWN.length,
        importedAt: now,
        totalRowsDetected: preview.stats.totalDetected,
        productsImported: preview.products.length,
        duplicatesDetected: preview.stats.duplicateCount,
        incompleteDetected: preview.stats.incompleteCount,
        errors: [],
        warnings: [],
      },
      products: preview.products,
      tags: preview.tags,
      queries: preview.queries,
    });

    const dsA = await loadProjectDataset('prj_a');
    const dsB = await loadProjectDataset('prj_b');

    expect(dsA?.products).toHaveLength(4);
    expect(dsB?.products).toHaveLength(0);

    // Eliminación en cascada de Proyecto A
    await deleteProjectCascade('prj_a');
    const afterDelete = await loadProjectDataset('prj_a');
    expect(afterDelete).toBeNull();
  });
});
