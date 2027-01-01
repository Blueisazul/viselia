# Arquitectura Técnica — Viselia 1.1

## Separación de responsabilidades

- **Viselia (este repositorio):** ingesta manual, conservación de valores originales, validación de integridad (**Data Quality**), normalización conservadora, cálculo estadístico reproducible (frecuencias, coberturas, coocurrencias, similitud Jaccard, precios, comparación temporal) y exportación estructurada (Markdown, JSON, CSV).
- **Análisis estratégico externo (p. ej. ChatGPT):** interpretación SEO, diferenciación, oportunidades comerciales, selección de productos y diseño creativo. Viselia **no** duplica estas funciones.

## Flujo de datos 100% local

```
[Importación manual: Markdown / Texto estructurado / JSON / CSV / XLSX]
                             │
                             ▼
      [Parser + Normalización Conservadora + Validación]
                             │
                             ▼
              [Almacenamiento Local IndexedDB]
                             │
                             ▼
           [Motores Estadísticos Reproducibles]
  ┌──────────────┬──────────────┬──────────────┬──────────────┐
  │ Data Quality │ Tags 1.1     │ Queries 1.1  │ Precios &    │
  │              │ (Frec/Cooc/  │ (Observadas) │ Temporal     │
  │              │  Jaccard)    │              │              │
  └──────────────┴──────────────┴──────────────┴──────────────┘
                             │
                             ▼
          [Reports & Export 1.1: Markdown / JSON / CSV]
```

## Módulos de Viselia 1.1

1. **Dashboard** (`src/modules/dashboard/DashboardView.tsx`)
2. **Proyectos y Análisis Temporal** (`src/modules/projects/ProjectsView.tsx`)
3. **Importar Datos** (`src/modules/importer/DataImportView.tsx`)
4. **Data Quality** (`src/modules/quality/DataQualityView.tsx`)
5. **Tag Intelligence 1.1** (`src/modules/tags/TagIntelligenceView.tsx`)
6. **Query Intelligence 1.1** (`src/modules/queries/QueryIntelligenceView.tsx`)
7. **Precios** (`src/modules/pricing/PricingView.tsx`)
8. **Informes y Exportación 1.1** (`src/modules/reports/ReportsExportView.tsx`)

## Stack Open Source y gratuito

Vite 6, React 19, TypeScript 5, Tailwind CSS 4, Lucide React, `idb`, Papa Parse, SheetJS Community Edition (`xlsx`), Vitest y `fake-indexeddb`. Sin backend remoto, sin APIs comerciales y sin scraping.
