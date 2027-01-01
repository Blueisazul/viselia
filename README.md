# Viselia 1.1 — Sistema de Inteligencia Estadística de Mercado

Aplicación web **local-first**, gratuita y de código abierto para recopilar manualmente informes de productos, validar su integridad, normalizar valores de forma conservadora, calcular estadísticas reproducibles y exportar resultados estructurados listos para análisis estratégico externo (por ejemplo, en ChatGPT).

## Separación de responsabilidades

- **Viselia:** recopila datos manuales, conserva originales, valida estructura e integridad (**Data Quality**), normaliza conservadoramente, calcula frecuencias, coberturas, coocurrencias, similitud Jaccard, estadísticas de precios y análisis temporal, y exporta en Markdown, JSON y CSV.
- **Análisis externo (ChatGPT):** interpreta patrones, evalúa relevancia SEO, analiza competencia/diferenciación, selecciona productos candidatos y desarrolla estrategias o diseños. Viselia **no** genera propuestas de productos ni puntuaciones comerciales automáticas.

## Módulos implementados (v1.1)

1. **Dashboard:** indicadores reales desde IndexedDB (proyectos, informes, productos, categorías, etiquetas, consultas y últimas actividades).
2. **Proyectos y Análisis Temporal:** aislamiento de datos por proyecto, registro de capturas y comparador temporal por porcentajes de cobertura entre fechas.
3. **Importar Datos:** soporte para texto pegado y archivos `.md`, `.json`, `.csv` y `.xlsx`, incluyendo frontmatter YAML, bloques multilínea (`TÍTULO`, `URL`, `CLICK QUERIES (N)`, `TAGS (N)`, `PRECIO`), mapeo interactivo y vista previa antes de confirmar.
4. **Data Quality:** auditoría de productos, etiquetas, consultas, precios e informes diferenciando `available`, `missing`, `not_applicable`, `unrecognized`, `incomplete`, `invalid` e `inferred`.
5. **Tag Intelligence 1.1:** ranking, frecuencia total vs productos únicos, cobertura con denominador documentado, normalización conservadora, coincidencias ortográficas sugeridas, coocurrencia (pares, tríos, cuartetos y matriz) y comparación Jaccard entre productos (Top 3 determinista).
6. **Query Intelligence 1.1:** organización objetiva de **Click Queries** registradas (frases originales, compartidas, exclusivas, duplicados, fragmentos truncados sin completar, idiomas y metadato original). Las Click Queries describen exclusivamente la muestra y **no** representan clics, tráfico, volumen de búsqueda ni demanda.
7. **Precios:** mínimo, máximo, media, mediana, distribución por bandas, descuento declarado y diferencia original−actual agrupados por moneda, con advertencia de homogeneidad de categorías.
8. **Informes y Exportación 1.1:** informe consolidado objetivo en **Markdown**, contrato completo reconstruible en **JSON** y **7 exportaciones CSV independientes** con trazabilidad completa.

## Instalación y ejecución local

```bash
npm install
npm run dev      # Servidor de desarrollo local
npm test         # Suite automatizada Vitest (22 pruebas, incluida muestra real de 17 productos)
npm run typecheck
npm run build    # Build estático en dist/
npm run preview
```

## Documentación

- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DATA_MODEL.md](./DATA_MODEL.md)
- [IMPORT_FORMATS.md](./IMPORT_FORMATS.md)
- [DEVELOPMENT.md](./DEVELOPMENT.md)
- [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md)
- [ROADMAP.md](./ROADMAP.md)
- [PRIVACY.md](./PRIVACY.md)
- [CHANGELOG.md](./CHANGELOG.md)
