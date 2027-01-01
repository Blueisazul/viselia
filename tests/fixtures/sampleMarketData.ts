/**
 * Datos de prueba representativos que cubren:
 * - Producto con 13 etiquetas exactas
 * - Producto con menos etiquetas
 * - Consultas en diferentes idiomas (es, en, fr, de)
 * - Entidades HTML (&amp;, &euro;, &#39;)
 * - Valores ausentes (N/A, vacío)
 * - Consultas duplicadas y errores ortográficos
 * - Texto / listas truncadas ("...", "…")
 * - Precios con descuentos explícitos e inferidos
 * - Registros incompletos y duplicados
 */

export const REPRESENTATIVE_MARKDOWN = `## Agenda Digital 2026 &amp; Planificador Minimalista
- **Competidor**: Estudio Papel Nube
- **Categoría**: Papelería Digital
- **URL**: https://tienda-ejemplo.local/agenda-2026
- **Precio actual**: 12,50 &euro;
- **Precio original**: 25,00 €
- **Etiquetas**: agenda digital, planificador 2026, plantilla pdf, goodnotes, minimalista, organizador semanal, productividad, calendario editable, imprimible, tracker habitos, agenda ipad, planificador mensual, organizador personal
- **Consultas**: agenda digital 2026, digital planner minimal, agenda digital 2026, agenda digitl 2026, planificador semanal pdf
- **Total consultas**: 142

## Kit Invitaciones Boda Bot&#39;anica
- **Competidor**: Taller Verde
- **Categoría**: Eventos
- **URL**: https://tienda-ejemplo.local/kit-boda
- **Precio actual**: $24.00 USD
- **Descuento**: 20%
- **Etiquetas**: invitacion boda, plantilla editable, boda botanica, tarjeta digital, ...
- **Consultas**: wedding invitation template, invitation mariage, hochzeit einladung, invitacion boda editable

## Cuaderno Finanzas Personales
- **Competidor**: Estudio Papel Nube
- **Categoría**: Papelería Digital
- **Precio actual**: N/A
- **Etiquetas**: presupuesto mensual, finanzas personales, plantilla pdf, sale
- **Consultas**: budget tracker printable, plantilla presupuesto mensual

## Agenda Digital 2026 &amp; Planificador Minimalista
- **Competidor**: Estudio Papel Nube
- **Categoría**: Papelería Digital
- **URL**: https://tienda-ejemplo.local/agenda-2026
- **Precio actual**: 12,50 €
- **Etiquetas**: agenda digital, plantilla pdf
- **Consultas**: agenda digital 2026`;

export const REPRESENTATIVE_CSV = `Título,Competidor,Categoría,Precio actual,Precio original,Etiquetas,Consultas
"Organizador Semanal Imprimible","Estudio Papel Nube","Papelería Digital","9.90 EUR","15.00 EUR","organizador semanal, imprimible, plantilla pdf","organizador semanal pdf, printable weekly planner"
"Etiquetas Regalo Personalizadas","Taller Verde","Eventos","","","regalo personalizado, etiqueta boda","regalo personalizado boda, personalized gift tag"`;

export const REPRESENTATIVE_JSON = JSON.stringify({
  products: [
    {
      title: 'Plantilla Presupuesto Familiar &amp; Ahorro',
      competitor: 'Finanzas Claras',
      category: 'Papelería Digital',
      current_price: '14,00 €',
      original_price: '20,00 €',
      tags: ['presupuesto mensual', 'ahorro familiar', 'plantilla pdf'],
      queries: ['plantilla presupuesto mensual', 'family budget template'],
    },
  ],
});
