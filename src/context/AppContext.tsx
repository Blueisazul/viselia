import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  SCHEMA_VERSION,
  type AppModuleId,
  type ImportPreviewResult,
  type Project,
} from '../types/domain';
import {
  commitImportBundle,
  deleteProjectCascade,
  deleteReportCascade,
  loadGlobalSummary,
  loadProjectDataset,
  logActivity,
  saveProject,
  type GlobalSummaryData,
  type ProjectDataset,
} from '../db/database';
import { createId } from '../engine/normalizer';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  activeModule: AppModuleId;
  setActiveModule: (module: AppModuleId) => void;
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;
  globalData: GlobalSummaryData | null;
  projectData: ProjectDataset | null;
  loading: boolean;
  error: string | null;
  toast: ToastMessage | null;
  notify: (type: ToastMessage['type'], text: string) => void;
  refreshAll: () => Promise<void>;
  createProject: (input: { name: string; description: string; marketScope: string }) => Promise<Project>;
  updateProject: (project: Project) => Promise<void>;
  removeProject: (projectId: string) => Promise<void>;
  removeReport: (reportId: string) => Promise<void>;
  confirmImport: (preview: ImportPreviewResult) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [activeModule, setActiveModule] = useState<AppModuleId>('dashboard');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [globalData, setGlobalData] = useState<GlobalSummaryData | null>(null);
  const [projectData, setProjectData] = useState<ProjectDataset | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = createId('toast');
    setToast({ id, type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      const summary = await loadGlobalSummary();
      setGlobalData(summary);

      const resolvedProjectId =
        activeProjectId && summary.projects.some((p) => p.id === activeProjectId)
          ? activeProjectId
          : summary.projects[0]?.id ?? null;

      if (resolvedProjectId !== activeProjectId) {
        setActiveProjectId(resolvedProjectId);
      }

      if (resolvedProjectId) {
        const ds = await loadProjectDataset(resolvedProjectId);
        setProjectData(ds);
      } else {
        setProjectData(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar la base de datos local.');
    } finally {
      setLoading(false);
    }
  }, [activeProjectId]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!activeProjectId) {
      setProjectData(null);
      return;
    }
    let cancelled = false;
    loadProjectDataset(activeProjectId)
      .then((ds) => {
        if (!cancelled) setProjectData(ds);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error cargando proyecto');
      });
    return () => {
      cancelled = true;
    };
  }, [activeProjectId]);

  const createProject = useCallback(
    async (input: { name: string; description: string; marketScope: string }) => {
      const now = new Date().toISOString();
      const project: Project = {
        id: createId('prj'),
        schemaVersion: SCHEMA_VERSION,
        name: input.name.trim(),
        description: input.description.trim(),
        marketScope: input.marketScope.trim(),
        createdAt: now,
        updatedAt: now,
      };
      await saveProject(project);
      await logActivity({
        id: createId('act'),
        projectId: project.id,
        timestamp: now,
        type: 'project_created',
        summary: `Proyecto creado: "${project.name}"`,
      });
      setActiveProjectId(project.id);
      await refreshAll();
      notify('success', `Proyecto "${project.name}" creado correctamente.`);
      return project;
    },
    [notify, refreshAll]
  );

  const updateProject = useCallback(
    async (project: Project) => {
      const updated = { ...project, updatedAt: new Date().toISOString() };
      await saveProject(updated);
      await logActivity({
        id: createId('act'),
        projectId: updated.id,
        timestamp: updated.updatedAt,
        type: 'project_updated',
        summary: `Proyecto actualizado: "${updated.name}"`,
      });
      await refreshAll();
      notify('success', `Cambios guardados en "${updated.name}".`);
    },
    [notify, refreshAll]
  );

  const removeProject = useCallback(
    async (projectId: string) => {
      const target = globalData?.projects.find((p) => p.id === projectId);
      await deleteProjectCascade(projectId);
      await logActivity({
        id: createId('act'),
        projectId: null,
        timestamp: new Date().toISOString(),
        type: 'project_deleted',
        summary: `Proyecto eliminado: "${target?.name ?? projectId}"`,
      });
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
      }
      await refreshAll();
      notify('info', 'Proyecto y sus datos locales eliminados.');
    },
    [activeProjectId, globalData?.projects, notify, refreshAll]
  );

  const removeReport = useCallback(
    async (reportId: string) => {
      await deleteReportCascade(reportId);
      await refreshAll();
      notify('info', 'Informe y sus productos asociados eliminados.');
    },
    [notify, refreshAll]
  );

  const confirmImport = useCallback(
    async (preview: ImportPreviewResult) => {
      if (!activeProjectId) {
        throw new Error('Selecciona o crea un proyecto antes de importar.');
      }
      const reportId = preview.products[0]?.reportId ?? createId('rep');
      const importId = preview.products[0]?.importId ?? createId('imp');
      const now = new Date().toISOString();

      await commitImportBundle({
        report: {
          id: reportId,
          projectId: activeProjectId,
          schemaVersion: SCHEMA_VERSION,
          name: preview.reportName.trim() || `Informe ${preview.capturedAt}`,
          sourceLabel: preview.sourceLabel.trim() || 'Carga manual',
          capturedAt: preview.capturedAt,
          importedAt: now,
          notes: preview.notes.trim(),
          importId,
          productCount: preview.products.length,
          incompleteCount: preview.stats.incompleteCount,
          duplicateCount: preview.stats.duplicateCount,
        },
        importRecord: {
          id: importId,
          projectId: activeProjectId,
          reportId,
          schemaVersion: SCHEMA_VERSION,
          format: preview.format,
          fileName: preview.fileName,
          fileSizeBytes: preview.fileSizeBytes,
          importedAt: now,
          totalRowsDetected: preview.stats.totalDetected,
          productsImported: preview.products.length,
          duplicatesDetected: preview.stats.duplicateCount,
          incompleteDetected: preview.stats.incompleteCount,
          errors: preview.errors,
          warnings: preview.warnings,
          fieldMapping: preview.fieldMapping,
        },
        products: preview.products,
        tags: preview.tags,
        queries: preview.queries,
      });

      await logActivity({
        id: createId('act'),
        projectId: activeProjectId,
        timestamp: now,
        type: 'import_completed',
        summary: `Importación "${preview.reportName}" (${preview.products.length} productos, ${preview.tags.length} etiquetas, ${preview.queries.length} consultas)`,
      });

      await refreshAll();
      notify(
        'success',
        `Importación completada: ${preview.products.length} productos guardados localmente.`
      );
    },
    [activeProjectId, notify, refreshAll]
  );

  const value: AppContextValue = {
    activeModule,
    setActiveModule,
    activeProjectId,
    setActiveProjectId,
    globalData,
    projectData,
    loading,
    error,
    toast,
    notify,
    refreshAll,
    createProject,
    updateProject,
    removeProject,
    removeReport,
    confirmImport,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe utilizarse dentro de AppProvider');
  return ctx;
}
