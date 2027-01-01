# Changelog — Viselia

## [1.1.0] — 2027-01-01

### Eliminado (Separación de responsabilidades)
- Retirado **Product Lab** (`productLabEngine.ts`, `ProductLabView.tsx`) y la generación automática de propuestas de productos.
- Retirado **Opportunity Explorer** (`opportunityEngine.ts`, `OpportunityExplorerView.tsx`) y toda puntuación o ranking comercial automático.
- Retirado el módulo de competidores y las consultas derivadas/inferidas artificiales de Query Intelligence.

### Añadido
- **Módulo Data Quality** (`src/engine/dataQuality.ts`, `src/modules/quality/DataQualityView.tsx`): auditoría integral de productos, etiquetas, consultas, precios e informes, diferenciando `available`, `missing`, `not_applicable`, `unrecognized`, `incomplete`, `invalid` e `inferred`.
- **Tag Intelligence 1.1**: cobertura con denominador documentado (solo listas válidas y completas), normalización conservadora sin fusión automática, coocurrencia de pares/tríos/cuartetos, matriz de coocurrencia y similitud Jaccard entre productos con Top 3 determinista.
- **Query Intelligence 1.1**: organización objetiva de Click Queries observadas, conservación de fragmentos truncados sin completarlos, tabla por producto y exportación CSV con trazabilidad.
- **Módulo de Precios** (`src/engine/pricingIntelligence.ts`, `src/modules/pricing/PricingView.tsx`): mínimo, máximo, media, mediana, distribución, descuento declarado vs calculado agrupado por moneda y advertencia de categorías mixtas.
- **Análisis Temporal** (`src/engine/temporalComparison.ts`): comparación de capturas normalizada por porcentajes de cobertura, composición de muestra, coocurrencias, consultas y precios.
- **Reports & Export 1.1**: informe consolidado objetivo en Markdown, contrato completo JSON v1.1 con parámetros de cálculo y 7 exportaciones CSV independientes.
- **Pruebas con muestra real de 17 productos** (`tests/referenceSample17.test.ts`): validación exacta de frontmatter YAML, 17 productos, 212 apariciones de etiquetas (16×13 + 1×4 de categoría), entidades HTML (`&ouml;`, `&rsquo;`), consultas multilingües y truncamientos.

### Mejorado
- Parser endurecido para frontmatter YAML, bloques multilínea (`TÍTULO (Bestseller):`, `CLICK QUERIES (N):`, `TAGS (13):`, `PRECIO:`), comillas desbalanceadas y truncamientos internos (`...`).
- Identidad visual actualizada con paleta Indigo (`#EEF2FF`–`#4338CA`), estados semánticos sin bordes y `logo.png`.

## [1.0.0] — 2026-12-31
- Versión inicial local-first con IndexedDB, importadores Markdown/JSON/CSV/XLSX y exportación básica.
