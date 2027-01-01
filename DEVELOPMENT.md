# Guía de Desarrollo — Viselia 1.1

## Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor local de desarrollo con Vite. |
| `npm run build` | Ejecuta verificación TypeScript (`tsc -b`) y construye el paquete estático en `dist/`. |
| `npm run preview` | Sirve localmente el contenido compilado de `dist/`. |
| `npm test` | Ejecuta la suite completa de pruebas automatizadas con Vitest. |
| `npm run typecheck` | Verifica tipos TypeScript sin emitir archivos. |

## Suite de pruebas automatizadas (`tests/`)

- `tests/normalizer.test.ts`: entidades HTML, precios/monedas, valores ausentes (nunca cero), descuentos, truncamientos e idiomas.
- `tests/importers.test.ts`: Markdown, bloques multilínea estructurados, CSV, JSON y XLSX.
- `tests/intelligence.test.ts`: casos límite de cobertura, exclusión de truncadas en Jaccard, Click Queries, separación de monedas y Data Quality (precios negativos/descuentos incoherentes).
- `tests/referenceSample17.test.ts`: verificación integral contra la muestra real de referencia de 17 productos (`tests/fixtures/referenceSample17.md`), incluyendo análisis temporal y las 3 modalidades de exportación (Markdown, JSON completo y 7 CSV).
- `tests/persistence.test.ts`: persistencia local en IndexedDB (`fake-indexeddb`), aislamiento por proyecto y borrado en cascada.
