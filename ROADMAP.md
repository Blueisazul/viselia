# Roadmap — Viselia 1.1

## Principio rector (v1.1)

Viselia es una herramienta **local-first de recopilación, validación, organización y análisis estadístico objetivo**. No realiza inferencias estratégicas, puntuaciones comerciales ni generación automática de productos; esas tareas corresponden a un análisis externo posterior (como ChatGPT) a partir de los datos exportados por Viselia.

## Bloques de Viselia 1.1

1. **Bloque 1 · Auditoría y arquitectura destino:** inspección del código real, alineación con GitHub y actualización de arquitectura/modelo.
2. **Bloque 2 · Retiro de evaluación comercial automática:** eliminación de Product Lab, Opportunity Explorer y puntuaciones/rankings comerciales.
3. **Bloque 3 · Data Quality y parser endurecido:** auditoría integral de calidad (productos, etiquetas, consultas, precios, informes), soporte de frontmatter YAML, comillas malformadas y truncamientos internos.
4. **Bloque 4 · Tag Intelligence 1.1:** frecuencia, cobertura con denominador transparente, normalización conservadora, coocurrencia (pares, tríos y cuartetos), similitud Jaccard entre productos (top 3 determinista) y distribución de cobertura sin etiquetas valorativas.
5. **Bloque 5 · Query Intelligence 1.1:** conservación fiel de Click Queries observadas, coincidencias exactas, duplicados, exclusivas, registros incompletos y exportación vinculada a producto.
6. **Bloque 6 · Estadísticas de Precios y Análisis Temporal:** módulo dedicado de precios (mín, máx, media, mediana, distribución, coherencia de descuento por moneda) y comparador temporal por porcentajes entre capturas.
7. **Bloque 7 · Reports & Export 1.1:** informe Markdown consolidado objetivo, contrato JSON reconstruible completo y exportaciones CSV independientes con trazabilidad.
8. **Bloque 8 · Suite de pruebas sobre muestra real (17 productos):** verificación exacta de conteos, entidades HTML, 4 etiquetas de categoría, truncamientos, Jaccard, coocurrencia y exportaciones.
9. **Bloque 9 · Documentación final, build y publicación:** actualización de docs, `CHANGELOG.md`, build estático y push a GitHub.
