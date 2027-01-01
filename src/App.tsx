import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './modules/dashboard/DashboardView';
import { ProjectsView } from './modules/projects/ProjectsView';
import { DataImportView } from './modules/importer/DataImportView';
import { DataQualityView } from './modules/quality/DataQualityView';
import { TagIntelligenceView } from './modules/tags/TagIntelligenceView';
import { QueryIntelligenceView } from './modules/queries/QueryIntelligenceView';
import { PricingView } from './modules/pricing/PricingView';
import { ReportsExportView } from './modules/reports/ReportsExportView';

function ModuleRouter() {
  const { activeModule, error } = useApp();

  return (
    <>
      {error && (
        <div
          role="alert"
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--status-danger-bg)',
            color: 'var(--status-danger-text)',
            border: 'none',
            fontSize: '13px',
          }}
        >
          <strong>Error de almacenamiento local:</strong> {error}
        </div>
      )}
      {activeModule === 'dashboard' && <DashboardView />}
      {activeModule === 'projects' && <ProjectsView />}
      {activeModule === 'import' && <DataImportView />}
      {activeModule === 'quality' && <DataQualityView />}
      {activeModule === 'tags' && <TagIntelligenceView />}
      {activeModule === 'queries' && <QueryIntelligenceView />}
      {activeModule === 'pricing' && <PricingView />}
      {activeModule === 'reports' && <ReportsExportView />}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell>
        <ModuleRouter />
      </AppShell>
    </AppProvider>
  );
}
