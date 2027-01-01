# Formatos de Importación — Viselia

Viselia admite exclusivamente datos proporcionados manualmente por el usuario mediante texto pegado o archivos locales (límite seguro: **10 MB** por importación).

## 1. Markdown (pegado directo o archivo `.md`)

Se admiten dos estructuras flexibles:

### A. Bloques multilínea estructurados (formato recomendado)

```text
TÍTULO (Bestseller):
Happy Cat Dreamcore T-shirt, Funny Cats Shirt, Meme Tee

URL:
https://ejemplo.local/productos/happy-cat-dreamcore-tshirt

CLICK QUERIES (209):
"shirts", "cat shirt funny", "cat meme shirt", "...rt"

TAGS (13):
"Funny Cat Meme", "Silly Cats", "Brainrot Shirt", "Comfort Colors"

PRECIO:
PRECIO ACTUAL: USD 14.57
PRECIO ORIGINAL: USD 32.36
DESCUENTO MOSTRADO: 55%

---
```

### B. Bloques Markdown con encabezados y viñetas

```markdown
## Agenda Digital 2026 Minimalista
- **Categoría**: Papelería Digital
- **URL**: https://ejemplo.local/agenda-2026
- **Precio actual**: 12,50 €
- **Precio original**: 18,00 €
- **Etiquetas**: agenda digital, planificador 2026, plantilla pdf, minimalista
- **Consultas**: agenda digital 2026, digital planner minimal
```

### C. Tablas Markdown

```markdown
| Título | Competidor | Precio actual | Etiquetas | Consultas |
| --- | --- | --- | --- | --- |
| Agenda 2026 | Estudio Nube | 12,50 € | agenda digital, pdf | agenda digital 2026 |
```

## 2. JSON (`.json`)

Admite un arreglo de objetos, un objeto contenedor con propiedad arreglo (ej. `{ "products": [...] }`) o un objeto individual:

```json
{
  "products": [
    {
      "title": "Plantilla Presupuesto Familiar",
      "competitor": "Finanzas Claras",
      "current_price": "14,00 €",
      "original_price": "20,00 €",
      "tags": ["presupuesto mensual", "ahorro familiar"],
      "queries": ["plantilla presupuesto mensual", "family budget template"]
    }
  ]
}
```

## 3. CSV (`.csv`)

Analizado localmente con Papa Parse con detección automática de delimitador y encabezados:

```csv
Título,Competidor,Categoría,Precio actual,Precio original,Etiquetas,Consultas
"Organizador Semanal","Estudio Nube","Papelería","9.90 EUR","15.00 EUR","organizador semanal, pdf","organizador semanal pdf"
```

## 4. XLSX (`.xlsx`)

Analizado localmente con SheetJS Community Edition sin evaluación de fórmulas ni HTML. Si el libro contiene varias hojas, el usuario puede seleccionar la hoja activa antes de confirmar la importación.

## Reglas de integridad aplicadas en todos los formatos

- **Mapeo interactivo:** cualquier columna con nombre distinto puede reasignarse manualmente antes de confirmar.
- **Valores ausentes:** cadenas vacías, `-`, `N/A`, `null` o `sin datos` se registran como `missing` y nunca se convierten en `0`.
- **Listas truncadas:** indicadores como `...`, `…`, `+N más` o `etc.` marcan la lista como `incomplete`.
- **Entidades HTML:** se decodifican de forma segura sin `innerHTML` preservando el texto original en `original`.
- **Duplicados:** se alertan duplicados por URL o por coincidencia de título + competidor.
