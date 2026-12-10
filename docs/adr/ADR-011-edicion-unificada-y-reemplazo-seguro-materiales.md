# ADR-011: Edición unificada de materiales y reemplazo seguro de archivos físicos

## Estado

Aceptado

## Contexto

Inicialmente, el módulo administrativo de materiales solo contemplaba creación (`POST /admin/materials/file`, `/link`, `/reference`) y eliminación (`DELETE /admin/materials/:id`). Para corregir un título, actualizar un enlace o subir una nueva versión de un PDF, el administrador debía eliminar el registro y volver a crearlo, perdiendo trazabilidad (`material_id` y fecha de creación).

## Decisión

Se decidió implementar la edición administrativa de materiales bajo tres lineamientos técnicos:

1. **Endpoint polimórfico único (`PATCH /admin/materials/:id`):** En lugar de exponer tres rutas de actualización separadas, un único endpoint protegido para `ADMIN` procesa tanto `application/json` (metadatos) como `multipart/form-data` (reemplazo de archivo vía `FileInterceptor`), simplificando el consumo desde el panel administrativo.
2. **Inmutabilidad de tipo y pertenencia:** El `material_type` (`file`, `link`, `reference`) y el `class_id` permanecen inmutables tras la creación. El servicio valida que los campos enviados o el archivo adjunto correspondan al tipo del registro antes de interactuar con el almacenamiento.
3. **Reemplazo atómico con limpieza diferida (`StorageCleanup`):** Al sustituir un archivo físico, primero se sube el nuevo objeto mediante `StorageService`, luego en una transacción de Prisma se actualiza `file_path` aplicando bloqueo optimista sobre el `file_path` previo y se registra el archivo antiguo en `StorageCleanup`, ejecutando `processPending()` tras el commit. Si la transacción falla o detecta una colisión concurrente (`409 Conflict`), se descarta el archivo recién subido mediante `discardUpload()`.

## Consecuencias

- **Ventajas:**
  - Los administradores pueden corregir nombres, enlaces, referencias y documentos sin recrear el material.
  - Garantiza cero pérdida del archivo original ante errores de subida o base de datos y evita archivos huérfanos en Cloudflare R2 o disco local.
  - Reutiliza `StorageService` y `StorageCleanupService` sin requerir nuevas migraciones de esquema.
- **Costos/Desventajas:**
  - Cambiar la naturaleza de un material (por ejemplo, convertir un `link` en `file`) no se admite mediante edición; en ese caso el administrador debe eliminar el recurso y crear uno nuevo del tipo deseado.
