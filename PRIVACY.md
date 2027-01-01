# Privacidad y Seguridad — Viselia

## Principios garantizados

1. **Procesamiento 100% local:** todo el análisis de texto, archivos, estadísticas, oportunidades y exportaciones ocurre exclusivamente dentro del navegador del usuario.
2. **Almacenamiento local exclusivo:** los datos se guardan en IndexedDB del navegador actual. No existe base de datos remota, sincronización en la nube ni telemetría.
3. **Sin conexiones externas de datos:** la aplicación no realiza peticiones a APIs comerciales, no requiere claves API y no transmite el contenido importado a ningún servidor.
4. **Sin scraping ni automatización de terceros:** la aplicación únicamente procesa archivos o texto introducidos manualmente por el usuario.

## Medidas de seguridad aplicadas al contenido importado

- **Validación de archivos y tamaño:** límite de 10 MB por archivo o texto pegado y verificación estricta de extensiones permitidas (`.md`, `.json`, `.csv`, `.xlsx`).
- **Sin ejecución de código importado:** no se utiliza `eval`, `Function`, `dangerouslySetInnerHTML` ni evaluación de fórmulas en XLSX (`cellFormula: false`, `cellHTML: false`).
- **Decodificación segura de entidades HTML:** realizada en JavaScript puro sin manipular el DOM.
- **Validación de URLs:** solo se aceptan protocolos `http:` y `https:`; cualquier otro esquema (como `javascript:`) se marca como `unrecognized` y no se normaliza como enlace válido.
- **Confirmación antes de eliminar:** toda eliminación de proyectos, informes o propuestas requiere confirmación explícita del usuario mediante diálogo modal.
