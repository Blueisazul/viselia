# Modelo de Datos — Viselia 1.1

El modelo de datos está versionado (`schemaVersion: 2`) y se almacena localmente en IndexedDB (`viselia-market-intelligence-db`) conservando compatibilidad con almacenes existentes sin destruir registros previos del usuario.

## Estados de validación (`DataStatus`)

Cada campo rastreado (`TrackedField<T>`) conserva por separado `original`, `normalized`, `status` y `note`:

| Estado | Significado |
| --- | --- |
| `available` | Dato válido y presente en la fuente original. |
| `missing` | Dato ausente en la fuente original (nunca se convierte en `0`). |
| `not_applicable` | Campo no aplicable al registro (ej. descuento cuando no existe precio original distinto). |
| `unrecognized` | Dato presente con formato no reconocido. |
| `incomplete` | Dato parcial o con indicador de truncamiento (`...`, `…`, conteo declarado mayor que ítems extraídos). |
| `invalid` | Valor imposible o incoherente (ej. precio negativo, precio actual mayor que original con descuento positivo). |
| `inferred` | Valor calculado matemáticamente a partir de otros campos observados (ej. diferencia entre precio original y actual). |

## Entidades principales

- **Project**: contenedor aislado de informes y productos (`id`, `name`, `description`, `marketScope`, `createdAt`, `updatedAt`).
- **Report**: captura importada con fecha, fuente, metadatos de frontmatter si existen, conteo de productos y resumen de integridad.
- **ImportRecord**: auditoría técnica de importación (`format`, `fileName`, `fileSizeBytes`, `fieldMapping`, `errors`, `warnings`).
- **Product**: registro de producto con campos `TrackedField` (`title`, `url`, `category`, `currentPrice`, `originalPrice`, `discountPercent`, `currency`, `reportedQueryCount`), `tagsMeta`, `queriesMeta`, `extraFields` y `quality`.
- **TagRecord**: ocurrencia original y normalizada de etiqueta vinculada a `productId` y `reportId`.
- **QueryRecord**: frase observada de Click Queries vinculada a `productId` y `reportId`, conservando texto original literal sin completar truncamientos ni generar frases derivadas.
- **ActivityLogEntry**: historial de acciones locales.

## Regla sobre Click Queries

El número que acompaña a `CLICK QUERIES (N)` se almacena únicamente como metadato original (`reportedQueryCount`) y nunca se interpreta como clics, tráfico, volumen de búsqueda, ventas ni demanda.
