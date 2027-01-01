import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  ActivityLogEntry,
  ImportRecord,
  Product,
  Project,
  QueryRecord,
  Report,
  TagRecord,
} from '../types/domain';

const DB_NAME = 'viselia-market-intelligence-db';
const DB_VERSION = 1;

interface ViseliaDBSchema extends DBSchema {
  projects: {
    key: string;
    value: Project;
    indexes: { 'by-updatedAt': string };
  };
  reports: {
    key: string;
    value: Report;
    indexes: { 'by-projectId': string };
  };
  imports: {
    key: string;
    value: ImportRecord;
    indexes: { 'by-projectId': string };
  };
  products: {
    key: string;
    value: Product;
    indexes: { 'by-projectId': string; 'by-reportId': string };
  };
  tags: {
    key: string;
    value: TagRecord;
    indexes: { 'by-projectId': string; 'by-productId': string; 'by-reportId': string };
  };
  queries: {
    key: string;
    value: QueryRecord;
    indexes: { 'by-projectId': string; 'by-productId': string; 'by-reportId': string };
  };
  activities: {
    key: string;
    value: ActivityLogEntry;
    indexes: { 'by-timestamp': string };
  };
}

let dbPromise: Promise<IDBPDatabase<ViseliaDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<ViseliaDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<ViseliaDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const store = db.createObjectStore('projects', { keyPath: 'id' });
          store.createIndex('by-updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('reports')) {
          const store = db.createObjectStore('reports', { keyPath: 'id' });
          store.createIndex('by-projectId', 'projectId');
        }
        if (!db.objectStoreNames.contains('imports')) {
          const store = db.createObjectStore('imports', { keyPath: 'id' });
          store.createIndex('by-projectId', 'projectId');
        }
        if (!db.objectStoreNames.contains('products')) {
          const store = db.createObjectStore('products', { keyPath: 'id' });
          store.createIndex('by-projectId', 'projectId');
          store.createIndex('by-reportId', 'reportId');
        }
        if (!db.objectStoreNames.contains('tags')) {
          const store = db.createObjectStore('tags', { keyPath: 'id' });
          store.createIndex('by-projectId', 'projectId');
          store.createIndex('by-productId', 'productId');
          store.createIndex('by-reportId', 'reportId');
        }
        if (!db.objectStoreNames.contains('queries')) {
          const store = db.createObjectStore('queries', { keyPath: 'id' });
          store.createIndex('by-projectId', 'projectId');
          store.createIndex('by-productId', 'productId');
          store.createIndex('by-reportId', 'reportId');
        }
        if (!db.objectStoreNames.contains('activities')) {
          const store = db.createObjectStore('activities', { keyPath: 'id' });
          store.createIndex('by-timestamp', 'timestamp');
        }
      },
    });
  }
  return dbPromise;
}

export function resetDBConnection(): void {
  dbPromise = null;
}

export interface ProjectDataset {
  project: Project;
  reports: Report[];
  imports: ImportRecord[];
  products: Product[];
  tags: TagRecord[];
  queries: QueryRecord[];
}

export interface GlobalSummaryData {
  projects: Project[];
  reports: Report[];
  products: Product[];
  tags: TagRecord[];
  queries: QueryRecord[];
  activities: ActivityLogEntry[];
}

export async function listProjects(): Promise<Project[]> {
  const db = await getDB();
  const all = await db.getAll('projects');
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveProject(project: Project): Promise<void> {
  const db = await getDB();
  await db.put('projects', project);
}

export async function deleteProjectCascade(projectId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['projects', 'reports', 'imports', 'products', 'tags', 'queries'],
    'readwrite'
  );

  await tx.objectStore('projects').delete(projectId);

  const deleteByProject = async (
    storeName: 'reports' | 'imports' | 'products' | 'tags' | 'queries'
  ) => {
    const idx = tx.objectStore(storeName).index('by-projectId');
    let cursor = await idx.openCursor(projectId);
    while (cursor) {
      await cursor.delete();
      cursor = await cursor.continue();
    }
  };

  await Promise.all([
    deleteByProject('reports'),
    deleteByProject('imports'),
    deleteByProject('products'),
    deleteByProject('tags'),
    deleteByProject('queries'),
  ]);

  await tx.done;
}

export async function deleteReportCascade(reportId: string): Promise<void> {
  const db = await getDB();
  const report = await db.get('reports', reportId);
  if (!report) return;

  const tx = db.transaction(['reports', 'imports', 'products', 'tags', 'queries'], 'readwrite');
  await tx.objectStore('reports').delete(reportId);
  if (report.importId) {
    await tx.objectStore('imports').delete(report.importId);
  }

  const deleteByReport = async (storeName: 'products' | 'tags' | 'queries') => {
    const idx = tx.objectStore(storeName).index('by-reportId');
    let cursor = await idx.openCursor(reportId);
    while (cursor) {
      await cursor.delete();
      cursor = await cursor.continue();
    }
  };

  await Promise.all([
    deleteByReport('products'),
    deleteByReport('tags'),
    deleteByReport('queries'),
  ]);
  await tx.done;
}

export async function commitImportBundle(bundle: {
  report: Report;
  importRecord: ImportRecord;
  products: Product[];
  tags: TagRecord[];
  queries: QueryRecord[];
}): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['reports', 'imports', 'products', 'tags', 'queries', 'projects'], 'readwrite');

  await tx.objectStore('reports').put(bundle.report);
  await tx.objectStore('imports').put(bundle.importRecord);

  for (const p of bundle.products) {
    await tx.objectStore('products').put(p);
  }
  for (const t of bundle.tags) {
    await tx.objectStore('tags').put(t);
  }
  for (const q of bundle.queries) {
    await tx.objectStore('queries').put(q);
  }

  const project = await tx.objectStore('projects').get(bundle.report.projectId);
  if (project) {
    project.updatedAt = new Date().toISOString();
    await tx.objectStore('projects').put(project);
  }

  await tx.done;
}

export async function loadProjectDataset(projectId: string): Promise<ProjectDataset | null> {
  const db = await getDB();
  const project = await db.get('projects', projectId);
  if (!project) return null;

  const [reports, imports, products, tags, queries] = await Promise.all([
    db.getAllFromIndex('reports', 'by-projectId', projectId),
    db.getAllFromIndex('imports', 'by-projectId', projectId),
    db.getAllFromIndex('products', 'by-projectId', projectId),
    db.getAllFromIndex('tags', 'by-projectId', projectId),
    db.getAllFromIndex('queries', 'by-projectId', projectId),
  ]);

  return {
    project,
    reports: reports.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)),
    imports: imports.sort((a, b) => b.importedAt.localeCompare(a.importedAt)),
    products,
    tags,
    queries,
  };
}

export async function loadGlobalSummary(): Promise<GlobalSummaryData> {
  const db = await getDB();
  const [projects, reports, products, tags, queries, activities] = await Promise.all([
    db.getAll('projects'),
    db.getAll('reports'),
    db.getAll('products'),
    db.getAll('tags'),
    db.getAll('queries'),
    db.getAll('activities'),
  ]);

  return {
    projects: projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    reports: reports.sort((a, b) => b.importedAt.localeCompare(a.importedAt)),
    products,
    tags,
    queries,
    activities: activities.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 25),
  };
}

export async function logActivity(entry: ActivityLogEntry): Promise<void> {
  const db = await getDB();
  await db.put('activities', entry);
}
