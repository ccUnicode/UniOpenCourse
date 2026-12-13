# Endpoints — UniOpenCourse

Referencia de rutas, parámetros y respuestas de la API REST.

**Convención:** base `http://localhost:<PORT>` (sin prefijo global). Sustituir `<PORT>` por el valor de `PORT` en el backend.

---

## GET /admin/users

### Descripción

Lista usuarios registrados, incluyendo administradores y cuentas pendientes de
verificar. No representa sesiones activas. Implementado para UOC-1.

### Autenticación

Requiere JWT válido mediante `Authorization: Bearer <token>` o cookie
`access_token`, siguiendo la autenticación existente. El frontend puede consumirlo
mediante el proxy autenticado `/api/proxy/admin/users`.

### Roles permitidos

Solo `ADMIN`.

### Parámetros de consulta (Query)

| Parámetro | Tipo    | Requerido | Descripción                                                                                                                                                  |
| --------- | ------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| page      | integer | No        | Página desde `1`, por defecto `1`, máximo `21474836` para evitar desbordamientos del desplazamiento en Prisma.                                               |
| limit     | integer | No        | Registros por página: entre `1` y `100`, por defecto `10`.                                                                                                   |
| search    | string  | No        | Hasta 100 caracteres tras recortar espacios externos. Busca por nombre, apellido, username o correo, sin distinguir mayúsculas. Vacío equivale a no filtrar. |

Los parámetros desconocidos, repetidos como arreglos o con tipos y valores
inválidos se rechazan con `400`. `page` y `limit` deben ser enteros.

### Respuesta 200

```json
{
  "data": [
    {
      "user_id": 7,
      "name": "Gabriel",
      "last_name": "Eustaquio",
      "username": "gabriel",
      "email": "gabriel@example.com",
      "email_verified": true,
      "register_date": "2026-11-26T12:00:00.000Z",
      "role": { "role_id": 2, "role_name": "USER" }
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 10,
  "totalPages": 1
}
```

`total` cuenta los usuarios que coinciden con la búsqueda, no solo los de la
página. Orden estable por `register_date` descendente y después `user_id`
descendente. Sin coincidencias devuelve `data: []`, `total: 0` y `totalPages: 0`.
Una página fuera de rango devuelve `data: []`, manteniendo el total y la página
solicitada.

La consulta selecciona exclusivamente los campos mostrados: no lee ni devuelve
`password`, tokens de verificación ni relaciones con datos sensibles.

### Errores

| Código | Motivo                                           |
| ------ | ------------------------------------------------ |
| 400    | Parámetros de consulta inválidos o desconocidos. |
| 401    | JWT ausente, inválido o expirado.                |
| 403    | Sesión válida sin rol `ADMIN`.                   |

### Requerimientos relacionados

- UOC-1: módulo de usuarios y listado administrativo paginado.

---

## GET /admin/users/:id

### Descripción

Consulta el perfil de un usuario registrado, su rol y su historial de cursos
visitados. Implementado para UOC-4; no consulta sesiones activas ni modifica datos.

### Autenticación

Requiere JWT válido mediante `Authorization: Bearer <token>` o cookie
`access_token`. Desde el frontend se puede usar el proxy autenticado
`/api/proxy/admin/users/:id`.

### Roles permitidos

Solo `ADMIN`, incluso si quien consulta solicita su propio perfil.

### Parámetros de ruta

| Parámetro | Tipo    | Requerido | Descripción                                                                                |
| --------- | ------- | --------- | ------------------------------------------------------------------------------------------ |
| id        | integer | Sí        | Identificador `user_id`, entre `1` y `2147483647` (rango positivo de `Int` en PostgreSQL). |

### Respuesta 200

```json
{
  "user_id": 7,
  "name": "Gabriel",
  "last_name": "Eustaquio",
  "username": "gabriel",
  "email": "gabriel@example.com",
  "email_verified": true,
  "email_verified_at": "2026-11-25T12:00:00.000Z",
  "register_date": "2026-11-24T12:00:00.000Z",
  "role": { "role_id": 2, "role_name": "USER" },
  "visited_courses": [
    {
      "course_id": 3,
      "start_date": "2026-11-25T13:00:00.000Z",
      "last_visit_date": "2026-11-26T12:00:00.000Z",
      "course": {
        "course_id": 3,
        "name": "Algoritmia",
        "course_code": "ALG-001",
        "url_image": "courses/algoritmia.png",
        "description": "Curso de algoritmos",
        "teacher": { "name": "Docente", "last_name": "Prueba" }
      }
    }
  ]
}
```

El perfil incluye únicamente los campos del ejemplo. Las contraseñas, los tokens
de verificación y sus hashes quedan excluidos mediante selección explícita de
campos en Prisma, también en las relaciones anidadas.

`visited_courses` contiene los cursos visitados por el usuario solicitado y se
ordena por `last_visit_date` descendente, con `course_id` descendente como desempate.
Devuelve un arreglo vacío si no tiene visitas. `email_verified_at` puede ser `null`.
Las fechas se serializan en formato ISO 8601.

### Errores

| Código | Motivo                                                           |
| ------ | ---------------------------------------------------------------- |
| 400    | Identificador no entero, menor que 1 o fuera del rango admitido. |
| 401    | JWT ausente, inválido o expirado.                                |
| 403    | Sesión válida sin rol `ADMIN`.                                   |
| 404    | No existe un usuario con ese ID (`Usuario no encontrado`).       |

### Requerimientos relacionados

- UOC-4: consulta administrativa del detalle de un usuario por ID.

---

## GET /courses

### Descripción

Lista cursos con paginación y búsqueda opcional por nombre o código.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de consulta (Query)

| Parámetro | Tipo   | Requerido | Descripción                                                    |
| --------- | ------ | --------- | -------------------------------------------------------------- |
| page      | number | No        | Número de página (por defecto `1`, mínimo `1`).                |
| limit     | number | No        | Tamaño de página (por defecto `6`, entre `1` y `50`).          |
| q         | string | No        | Filtro por nombre o `course_code` (sin distinguir mayúsculas). |

### Respuesta 200

Objeto paginado con `data`, `total`, `page`, `limit` y `totalPages`. Orden: `course_creation_date` descendente.

### Requerimientos relacionados

- RF-03

## GET /courses/carrusel

### Descripción

Devuelve hasta 5 cursos más populares según cantidad de visitas registradas.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Respuesta 200

Arreglo de hasta 5 cursos ordenados por popularidad (más visitado primero).

### Requerimientos relacionados

- RF-02

## GET /courses/dashboard

### Descripción

Devuelve los cursos visitados por el usuario autenticado, ordenados por última visita (descendente).

### Autenticación

Requerida. Header `Authorization: Bearer <token>`.

### Roles permitidos

Usuario autenticado (`USER` o `ADMIN`).

### Parámetros de ruta

Ninguno. El `userId` se obtiene del JWT (`sub`), no de la URL.

### Respuesta 200

Objeto con `userId`, `totalCourses` y arreglo `courses` (datos del curso más `start_date` y `last_visit_date`).

### Errores

| Código | Caso                     |
| ------ | ------------------------ |
| 401    | Token ausente o inválido |

### Requerimientos relacionados

- RF-10

## GET /courses/:id

### Descripción

Obtiene el detalle de un curso.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción  |
| --------- | ------ | --------- | ------------ |
| id        | number | Sí        | ID del curso |

### Respuesta 200

Ejemplo JSON.

### Errores

| Código | Caso                |
| ------ | ------------------- |
| 404    | Curso no encontrado |

### Requerimientos relacionados

- RF-12

## GET /courses/:id/visits

### Descripción

Devuelve el historial de visitas registradas para un curso, incluyendo el usuario asociado a cada visita.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción  |
| --------- | ------ | --------- | ------------ |
| id        | number | Sí        | ID del curso |

### Respuesta 200

Objeto con `curso`, `total` y arreglo `detalle` de visitas ordenadas por `last_visit_date` descendente.

### Errores

| Código | Caso                |
| ------ | ------------------- |
| 404    | Curso no encontrado |
| 400    | ID no numérico      |

### Requerimientos relacionados

- RF-10.9

## POST /courses/:id/visit

### Descripción

Registra o actualiza la visita del usuario autenticado a un curso (upsert por `user_id` + `course_id`).

### Autenticación

Requerida. Header `Authorization: Bearer <token>`.

### Roles permitidos

Usuario autenticado (`USER` o `ADMIN`).

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción  |
| --------- | ------ | --------- | ------------ |
| id        | number | Sí        | ID del curso |

### Body

No requiere body. El `userId` se obtiene del JWT (`sub`), no del cliente.

### Respuesta 200

Registro de visita creado o actualizado (`LastCourseVisit`).

### Errores

| Código | Caso                     |
| ------ | ------------------------ |
| 401    | Token ausente o inválido |
| 404    | Curso no encontrado      |
| 400    | ID no numérico           |

### Requerimientos relacionados

- RF-10.9

## GET /courses/:id/evaluations

### Descripción

Ejecuta un web scraping a Trikaweb para obtener los enlaces de las evaluaciones asociadas a un curso. Emplea un caché en memoria de 5 minutos para deduplicar peticiones simultáneas y evitar ataques Proxy DDoS. La URL objetivo es sanitizada para evitar SSRF.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción  |
| --------- | ------ | --------- | ------------ |
| id        | number | Sí        | ID del curso |

### Respuesta 200

Arreglo de objetos con las evaluaciones extraídas o un arreglo vacío `[]` si el curso no tiene una URL de Trikaweb configurada.

Ejemplo:

```json
[
  {
    "id": "EVAL1",
    "label": "EVAL1",
    "link": "https://trikaweb.ccunicode.org/ejemplo#section-EVAL1"
  }
]
```

### Errores

| Código | Caso                                            |
| ------ | ----------------------------------------------- |
| 400    | ID no numérico                                  |
| 503    | Servicio no disponible (Trikaweb caído/timeout) |

### Requerimientos relacionados

- RF-12.8

## GET /courses/:id/classes

### Descripción

Obtiene el listado de todas las clases asociadas a un curso específico.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción   |
| --------- | ------ | --------- | ------------- |
| id        | number | Sí        | ID del curso. |

### Respuesta 200

Arreglo de objetos tipo Class.

### Errores

| Código | Caso                                   |
| ------ | -------------------------------------- |
| 400    | ID de curso no numérico (ParseIntPipe) |

### Requerimientos relacionados

- RF-12.7

## GET /classes/:id

### Descripción

Obtiene el detalle de una clase específica, incluyendo el join de sus materiales asociados.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción     |
| --------- | ------ | --------- | --------------- |
| id        | number | Sí        | ID de la clase. |

### Respuesta 200

Objeto JSON con el detalle de la clase.

### Errores

| Código | Caso                                    |
| ------ | --------------------------------------- |
| 404    | Clase no encontrada (NotFoundException) |
| 400    | ID de clase no numérico                 |

### Requerimientos relacionados

- - RF-12.10

## GET /classes/:id/materials

### Descripción

Recupera los recursos (archivos físicos, links externos, referencias de texto) vinculados a una clase.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción     |
| --------- | ------ | --------- | --------------- |
| id        | number | Sí        | ID de la clase. |

### Respuesta 200

Arreglo de materiales.

### Errores

| Código | Caso                    |
| ------ | ----------------------- |
| 400    | ID de clase no numérico |

### Requerimientos relacionados

- - RF-12.11

## POST /admin/classes

### Descripción

Crea una nueva clase en el panel administrativo y la asocia a un curso existente.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Body

| Campo       | Tipo   | Requerido | Descripción                    |
| ----------- | ------ | --------- | ------------------------------ |
| course_id   | number | Sí        | ID del curso al que pertenece. |
| title       | string | Sí        | Título de la clase.            |
| description | string | Sí        | Descripción de la clase.       |
| url_youtube | string | Sí        | URL del video de la clase.     |

### Respuesta 201

JSON de la clase creada.

### Requerimientos relacionados

- RF-18.1

## GET /admin/classes

### Descripción

Obtiene el listado paginado de todas las clases del sistema para el panel de control.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de consulta (Query)

| Parámetro | Tipo   | Requerido | Descripción                                                 |
| --------- | ------ | --------- | ----------------------------------------------------------- |
| search    | string | No        | Filtro de texto opcional.                                   |
| page      | number | No        | Número de página para la paginación (por defecto 1).        |
| limit     | number | No        | Límite de resultados por página (por defecto 12, máx 100).  |
| course_id | number | No        | Filtra las clases pertenecientes a un curso específico.     |

### Respuesta 200

Arreglo paginado de clases.

### Requerimientos relacionados

- RF-17.2

## PATCH /admin/classes/:id

### Descripción

Actualiza parcialmente los datos de una clase.

### Autenticación

Requerida.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción     |
| --------- | ------ | --------- | --------------- |
| id        | number | Sí        | ID de la clase. |

### Body

Se recibe un `UpdateClassDto` con cualquiera de las propiedades del Body de creación de forma opcional.

### Respuesta 200

Clase actualizada.

### Errores

| Código | Caso                                    |
| ------ | --------------------------------------- |
| 404    | Clase no encontrada (NotFoundException) |
| 400    | ID de clase no numérico                 |

### Requerimientos relacionados

- RF-18.1

## DELETE /admin/classes/:id

### Descripción

Elimina permanentemente una clase y todos sus materiales asociados (por borrado en cascada de la BD).

### Autenticación

Requerida.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción     |
| --------- | ------ | --------- | --------------- |
| id        | number | Sí        | ID de la clase. |

### Respuesta 200

Confirmación de eliminación.

### Errores

| Código | Caso                                    |
| ------ | --------------------------------------- |
| 404    | Clase no encontrada (NotFoundException) |
| 400    | ID de clase no numérico                 |

### Requerimientos relacionados

- RF-18.1

## POST /admin/materials/file

### Descripción

Sube un archivo físico al servidor y crea el registro de material asociado a la clase.

### Autenticación

Requerida.

### Body (multipart/form-data)

- `file`: Archivo binario (PDF, PNG, JPEG). Tamaño máximo 5MB.
- `class_id`: ID de la clase.
- `filename`: Nombre descriptivo del archivo físico a mostrar en la interfaz.

### Respuesta 201

Material creado, incluyendo el `file_path` autogenerado con seguridad.

### Errores

| Código | Caso                                                             |
| ------ | ---------------------------------------------------------------- |
| 400    | Archivo excede 5MB o formato no permitido por el FileInterceptor |

### Requerimientos relacionados

- RF-18.2

## POST /admin/materials/link

### Descripción

Crea un material lógico de tipo enlace externo.

### Autenticación

Requerida.

### Body

| Campo    | Tipo   | Requerido | Descripción                          |
| -------- | ------ | --------- | ------------------------------------ |
| class_id | number | Sí        | ID de la clase.                      |
| filename | string | Sí        | Nombre descriptivo del enlace.       |
| url_link | string | Sí        | Enlace externo hacia un recurso web. |

### Respuesta 201

Material de tipo link creado.

### Requerimientos relacionados

- RF-18.2

## POST /admin/materials/reference

### Descripción

Crea un material lógico de tipo referencia textual (libros, artículos físicos).

### Autenticación

Requerida.

### Body

| Campo             | Tipo   | Requerido | Descripción                    |
| ----------------- | ------ | --------- | ------------------------------ |
| class_id          | number | Sí        | ID de la clase.                |
| filename          | string | Sí        | Nombre de la referencia.       |
| written_reference | string | Sí        | Texto de la cita o referencia. |

### Respuesta 201

Material de tipo referencia creado.

### Requerimientos relacionados

- RF-18.2

## PATCH /admin/materials/:id

### Descripción

Actualiza parcialmente los metadatos de un material existente o reemplaza su archivo físico en el almacenamiento (Cloudflare R2 o disco local).

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción      |
| --------- | ------ | --------- | ---------------- |
| id        | number | Sí        | ID del material. |

### Body (`application/json` o `multipart/form-data`)

Debe enviarse al menos un campo o archivo compatible con el `material_type` original del registro:

| Campo             | Tipo   | Requerido | Descripción                                                              |
| ----------------- | ------ | --------- | ------------------------------------------------------------------------ |
| filename          | string | No        | Nuevo nombre descriptivo del material (máx. 150 caracteres).             |
| url_link          | string | No        | Nuevo enlace HTTPS externo (máx. 500 caracteres, solo tipo `link`).      |
| written_reference | string | No        | Nuevo texto de referencia (máx. 1000 caracteres, solo tipo `reference`). |
| file              | binary | No        | Nuevo archivo binario PDF, PNG o JPEG hasta 5MB (solo tipo `file`).      |

### Respuesta 200

Material actualizado.

### Errores

| Código | Caso                                                                                        |
| ------ | ------------------------------------------------------------------------------------------- |
| 400    | ID no numérico, body vacío, campos incompatibles con `material_type` o archivo no permitido |
| 404    | Material no encontrado (NotFoundException)                                                  |
| 409    | El material cambió o fue eliminado concurrentemente durante el reemplazo del archivo        |

### Requerimientos relacionados

- RF-18.3

## DELETE /admin/materials/:id

### Descripción

Elimina un recurso de material específico del sistema.

### Autenticación

Requerida.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción      |
| --------- | ------ | --------- | ---------------- |
| id        | number | Sí        | ID del material. |

### Respuesta 200

Material eliminado.

### Errores

| Código | Caso                                       |
| ------ | ------------------------------------------ |
| 404    | Material no encontrado (NotFoundException) |
| 400    | ID de material no numérico                 |

### Requerimientos relacionados

- RF-18.3.3

## POST /auth/register

### Descripción

Registra un nuevo usuario con rol `USER`. Normaliza `email` y `username` a minúsculas. Crea la cuenta con `email_verified = false`, genera un token de verificación y envía un correo con enlace de activación. **No devuelve JWT**; el acceso queda habilitado tras verificar el correo.

Si el correo o username pertenecen a una cuenta no verificada cuyo token ya expiró, la cuenta previa se elimina y se permite un nuevo registro.

Configuración del envío de correo: [`BREVO-TUTORIAL.md`](./BREVO-TUTORIAL.md). Qué hace Brevo en el proyecto: [`brevo.md`](./brevo.md).

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de cuerpo (Body)

| Parámetro | Tipo   | Requerido | Descripción                                             |
| --------- | ------ | --------- | ------------------------------------------------------- |
| email     | string | Sí        | Correo electrónico (único, máx. 75 caracteres).         |
| name      | string | Sí        | Nombre (máx. 50 caracteres).                            |
| last_name | string | Sí        | Apellido (máx. 50 caracteres).                          |
| username  | string | Sí        | Nombre de usuario (único, máx. 70 caracteres).          |
| password  | string | Sí        | Contraseña (máx. 255 caracteres; se almacena hasheada). |

### Respuesta 201

```json
{
  "message": "Registro exitoso. Revisa tu correo para verificar tu cuenta antes de iniciar sesión.",
  "email": "usuario@ejemplo.com"
}
```

### Errores

| Código | Caso                                                                                |
| ------ | ----------------------------------------------------------------------------------- |
| 400    | Body inválido (validación de DTO).                                                  |
| 409    | Correo o username ya registrados (cuenta verificada o pendiente con token vigente). |

### Requerimientos relacionados

- RF-07

## POST /auth/verify-email

### Descripción

Valida el token recibido en el enlace de verificación del correo. Marca al usuario como verificado (`email_verified = true`) y elimina sus tokens de verificación.

### Roles permitidos

Público.

### Parámetros de cuerpo (Body)

| Parámetro | Tipo   | Requerido | Descripción                                     |
| --------- | ------ | --------- | ----------------------------------------------- |
| token     | string | Sí        | Token enviado por correo (máx. 255 caracteres). |

### Respuesta 200

Cuenta verificada correctamente:

```json
{
  "message": "Correo verificado correctamente. Ya puedes iniciar sesión."
}
```

Si el correo ya estaba verificado:

```json
{
  "message": "Tu correo ya estaba verificado. Puedes iniciar sesión."
}
```

### Errores

| Código | Caso                                    |
| ------ | --------------------------------------- |
| 400    | Token inválido, inexistente o expirado. |

### Requerimientos relacionados

- No hay requerimiento relacionado

## POST /auth/resend-verification

### Descripción

Reenvía el correo de verificación a cuentas con `email_verified = false`. Responde siempre con un mensaje genérico, independientemente de si el correo existe o ya está verificado.

Limitaciones de uso:

- Cooldown por correo: intervalo mínimo entre envíos (variable `EMAIL_RESEND_COOLDOWN_MINUTES`, por defecto 3 minutos).
- Rate limit por IP: máximo 5 solicitudes cada 10 minutos (`ThrottlerGuard`).

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de cuerpo (Body)

| Parámetro | Tipo   | Requerido | Descripción                              |
| --------- | ------ | --------- | ---------------------------------------- |
| email     | string | Sí        | Correo electrónico (máx. 75 caracteres). |

### Respuesta 200

```json
{
  "message": "Si el correo existe y aún no está verificado, recibirás un enlace de verificación."
}
```

### Errores

| Código | Caso                                      |
| ------ | ----------------------------------------- |
| 400    | Body inválido (validación de DTO).        |
| 429    | Demasiadas solicitudes desde la misma IP. |

---

### Requerimientos relacionados

- No hay requerimiento relacionado

## POST /auth/login

### Descripción

Autentica usuarios con rol `USER`. Acepta correo o username en el campo `email` (búsqueda insensible a mayúsculas). Requiere que la cuenta tenga el correo verificado.

### Roles permitidos

Público.

### Parámetros de cuerpo (Body)

| Parámetro | Tipo   | Requerido | Descripción                                                  |
| --------- | ------ | --------- | ------------------------------------------------------------ |
| email     | string | Sí        | Correo electrónico o nombre de usuario (máx. 75 caracteres). |
| password  | string | Sí        | Contraseña.                                                  |

### Respuesta 200

```json
{
  "access_token": "...",
  "user": {
    "user_id": 1,
    "email": "usuario@ejemplo.com",
    "username": "usuario",
    "name": "Nombre",
    "last_name": "Apellido",
    "role": "USER"
  }
}
```

### Errores

| Código | Caso                                                                  |
| ------ | --------------------------------------------------------------------- |
| 401    | Credenciales inválidas.                                               |
| 403    | Correo no verificado (`code`: `EMAIL_NOT_VERIFIED`, incluye `email`). |

---

### Requerimientos relacionados

- RF-06

## POST /auth/admin/login

### Descripción

Autentica usuarios con rol `ADMIN`. Acepta correo o username en el campo `email`. **No exige** verificación de correo electrónico.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de cuerpo (Body)

| Parámetro | Tipo   | Requerido | Descripción                                                  |
| --------- | ------ | --------- | ------------------------------------------------------------ |
| email     | string | Sí        | Correo electrónico o nombre de usuario (máx. 75 caracteres). |
| password  | string | Sí        | Contraseña.                                                  |

### Respuesta 200

```json
{
  "access_token": "...",
  "user": {
    "user_id": 1,
    "email": "admin@ejemplo.com",
    "username": "admin",
    "name": "Nombre",
    "last_name": "Apellido",
    "role": "ADMIN"
  }
}
```

### Errores

| Código | Caso                                                      |
| ------ | --------------------------------------------------------- |
| 401    | Credenciales inválidas o el usuario no tiene rol `ADMIN`. |

---

### Requerimientos relacionados

- RF-06
- RF-13

## POST /auth/logout

### Descripción

Indica el cierre de sesión en backend. Con JWT stateless, la invalidación efectiva del token corresponde al cliente (eliminar cookie o almacenamiento local).

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros

No aplica.

### Respuesta 200

```json
{
  "message": "Logout exitoso"
}
```

### Errores

| Código | Caso                  |
| ------ | --------------------- |
| N/A    | Ninguno especificado. |

---

## GET /auth/google

### Descripción

Inicia el flujo de autenticación con Google OAuth 2.0 redirigiendo al usuario a la pantalla de consentimiento.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de consulta (Query)

| Parámetro      | Tipo   | Requerido | Descripción                                                              |
| -------------- | ------ | --------- | ------------------------------------------------------------------------ |
| code_challenge | string | Sí        | Desafío PKCE (`SHA-256` base64url) ligado al navegador que inicia login. |
| return_to      | string | No        | Ruta interna opcional a preservar tras completar el inicio de sesión.    |

### Respuesta 302 (Redirección)

Establece cookies `HttpOnly` temporales (`google_oauth_state`, `google_oauth_challenge`) y redirige a la URL de autorización de Google (`https://accounts.google.com/o/oauth2/v2/auth?...&state=...`).

### Errores

| Código | Caso                                                                 |
| ------ | -------------------------------------------------------------------- |
| 400    | Error si falta `code_challenge` o su formato PKCE no es válido.      |
| 500    | Error si las credenciales de Google OAuth no están configuradas en el entorno. |

---

## GET /auth/google/callback

### Descripción

Endpoint de retorno (*callback*) de Google OAuth. Valida el parámetro `state` contra la cookie `HttpOnly` emitida al inicio, autentica o registra al usuario en base de datos y redirige al frontend con un código temporal de un solo uso (sin exponer el JWT en la URL).

### Autenticación

Protegido por `GoogleAuthGuard`.

### Roles permitidos

Público.

### Parámetros de consulta (Query)

| Parámetro | Tipo   | Requerido | Descripción                                                              |
| --------- | ------ | --------- | ------------------------------------------------------------------------ |
| code      | string | No        | Código de autorización temporal emitido por Google al aprobar acceso.    |
| state     | string | No        | Estado CSRF emitido al iniciar el flujo OAuth.                           |
| error     | string | No        | Código de error OAuth devuelto por Google (p. ej. `access_denied`).      |

### Respuesta 302 (Redirección)

- **Éxito:** Limpia las cookies temporales de OAuth y redirige a `${FRONTEND_URL}/auth/google/callback?code=<CODIGO_UN_SOLO_USO>`.
- **Cancelación o fallo de autenticación/state:** Limpia las cookies temporales de OAuth y redirige a `${FRONTEND_URL}/login?error=google_auth_failed`.

---

## POST /auth/google/exchange

### Descripción

Canjea servidor-a-servidor el código temporal de un solo uso emitido tras el callback de Google, verificando que el `code_verifier` coincida con el `code_challenge` del navegador que inició el login. El código se invalida atómicamente en el primer intento.

### Autenticación

No requiere autenticación previa.

### Roles permitidos

Público (invocado servidor-a-servidor desde el Route Handler del frontend).

### Body (JSON)

| Campo         | Tipo   | Requerido | Descripción                                                      |
| ------------- | ------ | --------- | ---------------------------------------------------------------- |
| code          | string | Sí        | Código opaco de un solo uso recibido en el callback.             |
| code_verifier | string | Sí        | Secreto PKCE original almacenado en la cookie `HttpOnly` del navegador. |

### Respuesta 201

Devuelve `{ access_token, user }` con la misma estructura que `POST /auth/login`.

### Errores

| Código | Caso                                                                      |
| ------ | ------------------------------------------------------------------------- |
| 400    | Body inválido o parámetros ausentes.                                      |
| 401    | Código inexistente, expirado, ya utilizado o `code_verifier` no coincide. |

---

## Composición del token (JWT)

Tras un login exitoso (`POST /auth/login` o `POST /auth/admin/login`), la API devuelve un JWT firmado. El payload incluye:

```json
{
  "sub": 142,
  "email": "user@ejemplo.com",
  "role": "USER",
  "iat": 1712000000,
  "exp": 1712086400
}
```

| Campo   | Descripción                      |
| ------- | -------------------------------- |
| `sub`   | ID del usuario (`user_id`).      |
| `email` | Correo electrónico del usuario.  |
| `role`  | Rol asignado (`USER` o `ADMIN`). |
| `iat`   | Timestamp de emisión.            |
| `exp`   | Timestamp de expiración.         |

> **Nota:** El registro (`POST /auth/register`) no emite JWT. El token se obtiene únicamente tras verificar el correo e iniciar sesión.

## Uso del token en rutas protegidas

Para endpoints que requieren autenticación, incluir el header:

```http
Authorization: Bearer <access_token>
```

Los guards `JwtAuthGuard` y, cuando aplique, `RolesGuard` validan el token y el rol antes de ejecutar el handler.

### Requerimientos relacionados

- RF-06

---

## GET /search

### Descripción

Busca cursos y clases globalmente.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público.

### Parámetros de ruta

Ninguno.

### Query params

| Parámetro | Tipo   | Requerido | Descripción         |
| --------- | ------ | --------- | ------------------- |
| q         | string | Sí        | Término de búsqueda (mínimo 2, máximo 150 caracteres). |
| page      | number | No        | Página (default 1)  |

### Body

Ninguno.

### Respuesta 200

Resultados unificados y paginados.

### Errores posibles

Ninguno documentado.

### Requerimientos relacionados

- RF-01.7

---



## GET /admin/classes/:id

### Descripción

Obtiene el detalle administrativo de una clase.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción    |
| --------- | ------ | --------- | -------------- |
| id        | number | Sí        | ID de la clase |

### Query params

Ninguno.

### Body

Ninguno.

### Respuesta 200

Detalle de la clase y sus materiales.

### Errores posibles

| Código | Caso                |
| ------ | ------------------- |
| 404    | Clase no encontrada |

### Requerimientos relacionados

- RF-12.7

---

## POST /admin/courses

### Descripción

Crea un nuevo curso.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de ruta

Ninguno.

### Query params

Ninguno.

### Body (multipart/form-data)

| Campo             | Tipo   | Requerido | Descripción                                                |
| ----------------- | ------ | --------- | ---------------------------------------------------------- |
| name              | string | Sí        | Nombre del curso                                           |
| course_code       | string | Sí        | Código único                                               |
| description       | string | Sí        | Descripción detallada del curso                            |
| file              | file   | Sí        | Imagen del curso (PNG/JPEG, máximo 5MB)                    |
| url_trikaweb      | string | No        | URL de evaluaciones en Trikaweb                            |
| teacher_id        | number | No*       | ID del Docente (*opcional si se envía el nombre manual)    |
| teacher_name      | string | No*       | Nombre del docente (*opcional si se envía `teacher_id`)    |
| teacher_last_name | string | No*       | Apellido del docente (*opcional si se envía `teacher_id`)  |

### Respuesta 201

Curso creado.

### Errores posibles

| Código | Caso                  |
| ------ | --------------------- |
| 409    | course_code ya existe |

### Requerimientos relacionados

- RF-16.1

---

## GET /admin/courses

### Descripción

Lista cursos para administración con paginación.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de ruta

Ninguno.

### Query params

| Parámetro | Tipo   | Requerido | Descripción                    |
| --------- | ------ | --------- | ------------------------------ |
| page      | number | No        | Página (default 1)             |
| limit     | number | No        | Límite por página (default 10) |

### Body

Ninguno.

### Respuesta 200

Listado paginado de cursos.

### Errores posibles

Ninguno.

### Requerimientos relacionados

- RF-16.1

---

## GET /admin/courses/:id

### Descripción

Obtiene el detalle administrativo de un curso.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción  |
| --------- | ------ | --------- | ------------ |
| id        | number | Sí        | ID del curso |

### Query params

Ninguno.

### Body

Ninguno.

### Respuesta 200

Detalle completo del curso.

### Errores posibles

| Código | Caso                |
| ------ | ------------------- |
| 404    | Curso no encontrado |

### Requerimientos relacionados

- RF-16.1

---

## PATCH /admin/courses/:id

### Descripción

Actualiza los datos de un curso.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción  |
| --------- | ------ | --------- | ------------ |
| id        | number | Sí        | ID del curso |

### Query params

Ninguno.

### Body (multipart/form-data)

> [!WARNING]
> Debido a que el backend reutiliza el `CreateCourseDto`, este endpoint de actualización **NO** es realmente parcial. Estás obligado a enviar nuevamente todos los campos obligatorios (`name`, `course_code`, `description`) en cada actualización. Solo la imagen (`file`) es estrictamente opcional.

| Campo             | Tipo   | Requerido | Descripción                                                |
| ----------------- | ------ | --------- | ---------------------------------------------------------- |
| name              | string | Sí        | Nombre del curso                                           |
| course_code       | string | Sí        | Código único                                               |
| description       | string | Sí        | Descripción detallada del curso                            |
| file              | file   | No        | Imagen del curso (Solo si se desea reemplazar la actual)   |
| url_trikaweb      | string | No        | URL de evaluaciones en Trikaweb                            |
| teacher_id        | number | No*       | ID del Docente (*opcional si se envía el nombre manual)    |
| teacher_name      | string | No*       | Nombre del docente (*opcional si se envía `teacher_id`)    |
| teacher_last_name | string | No*       | Apellido del docente (*opcional si se envía `teacher_id`)  |

### Respuesta 200

Curso actualizado.

### Errores posibles

| Código | Caso                |
| ------ | ------------------- |
| 404    | Curso no encontrado |

### Requerimientos relacionados

- RF-16.1

---

## DELETE /admin/courses/:id

### Descripción

Elimina un curso.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción  |
| --------- | ------ | --------- | ------------ |
| id        | number | Sí        | ID del curso |

### Query params

Ninguno.

### Body

Ninguno.

### Respuesta 200

Curso eliminado exitosamente.

### Errores posibles

| Código | Caso                |
| ------ | ------------------- |
| 404    | Curso no encontrado |

### Requerimientos relacionados

- RF-16.1

---

## GET /admin/materials

### Descripción

Lista todos los materiales globalmente para el panel administrativo.

### Autenticación

Requerida.

### Roles permitidos

Administrador.

### Parámetros de ruta

Ninguno.

### Query params

| Parámetro | Tipo   | Requerido | Descripción                                                     |
| --------- | ------ | --------- | --------------------------------------------------------------- |
| search    | string | No        | Filtro de búsqueda por nombre del material o archivo.           |
| class_id  | number | No        | Filtra los materiales pertenecientes a una clase en específico. |
| page      | number | No        | Página de resultados (por defecto 1).                           |
| limit     | number | No        | Cantidad de materiales por página (por defecto 10).             |

### Body

Ninguno.

### Respuesta 200

Listado de materiales.

### Errores posibles

Ninguno.

### Requerimientos relacionados

- RF-18.3.3

---

## GET /materials/:id/download

### Descripción

Descarga o visualiza un material físico.

### Autenticación

No requerida.

### Roles permitidos

Público.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción     |
| --------- | ------ | --------- | --------------- |
| id        | number | Sí        | ID del material |

### Query params

Ninguno.

### Body

Ninguno.

### Respuesta 200

Stream del archivo binario.

### Errores posibles

| Código | Caso                                    |
| ------ | --------------------------------------- |
| 404    | Material o archivo físico no encontrado |

### Requerimientos relacionados

- RF-12.11

---

## GET /categories

### Descripción

Lista todas las categorías disponibles para el uso general de estudiantes y selectores.

### Autenticación

No requiere autenticación.

### Roles permitidos

Público / Estudiantes.

### Query params

Ninguno.

### Body

Ninguno.

### Respuesta 200

Arreglo de categorías ordenadas alfabéticamente por nombre.

```json
[
  {
    "category_id": 1,
    "name": "Ciencias de la Computación",
    "description": "Cursos relacionados con programación y algoritmos",
    "creation_date": "2026-11-24T21:00:00.000Z"
  }
]
```

### Requerimientos relacionados

- UOC-7

---

## GET /admin/categories

### Descripción

Lista paginada de categorías para administración, con búsqueda opcional por nombre y conteo de cursos asociados.

### Autenticación

Requerida. Header `Authorization: Bearer <token>` (JWT).

### Roles permitidos

`ADMIN`.

### Parámetros de consulta (Query)

| Parámetro | Tipo   | Requerido | Descripción                                                 |
| --------- | ------ | --------- | ----------------------------------------------------------- |
| page      | number | No        | Número de página (por defecto `1`, mínimo `1`).             |
| limit     | number | No        | Cantidad por página (por defecto `10`, entre `1` y `50`).   |
| q         | string | No        | Búsqueda insensible a mayúsculas por nombre de la categoría. |

### Body

Ninguno.

### Respuesta 200

Objeto paginado con `data`, `total`, `page`, `limit` y `totalPages`.

```json
{
  "data": [
    {
      "category_id": 1,
      "name": "Ciencias de la Computación",
      "description": "Cursos relacionados con programación y algoritmos",
      "creation_date": "2026-11-24T21:00:00.000Z",
      "_count": {
        "courses": 5
      }
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 10,
  "totalPages": 1
}
```

### Errores posibles

| Código | Caso                     |
| ------ | ------------------------ |
| 401    | Token ausente o inválido |
| 403    | Rol no autorizado        |

### Requerimientos relacionados

- UOC-7

---

## POST /admin/categories

### Descripción

Crea una nueva categoría.

### Autenticación

Requerida. Header `Authorization: Bearer <token>` (JWT).

### Roles permitidos

`ADMIN`.

### Body (`application/json`)

| Campo       | Tipo   | Requerido | Restricciones                             |
| ----------- | ------ | --------- | ----------------------------------------- |
| name        | string | Sí        | No vacío, máximo 100 caracteres, único    |
| description | string | Sí        | No vacío                                  |

```json
{
  "name": "Matemáticas Discretas",
  "description": "Fundamentos lógicos y matemáticos para computación"
}
```

### Respuesta 201

Objeto de la categoría creada.

```json
{
  "category_id": 2,
  "name": "Matemáticas Discretas",
  "description": "Fundamentos lógicos y matemáticos para computación",
  "creation_date": "2026-11-24T21:00:00.000Z"
}
```

### Errores posibles

| Código | Caso                                                     |
| ------ | -------------------------------------------------------- |
| 400    | Datos inválidos (campos vacíos o exceden longitud)       |
| 401    | Token ausente o inválido                                 |
| 403    | Rol no autorizado                                        |
| 409    | Ya existe una categoría con ese nombre                   |

### Requerimientos relacionados

- UOC-7

---

## DELETE /admin/categories/:id

### Descripción

Elimina una categoría sin afectar ni eliminar los cursos existentes asociados a ella.

### Autenticación

Requerida. Header `Authorization: Bearer <token>` (JWT).

### Roles permitidos

`ADMIN`.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción                     |
| --------- | ------ | --------- | ------------------------------- |
| id        | number | Sí        | Identificador de la categoría   |

### Body

Ninguno.

### Respuesta 200

Datos de la categoría eliminada.

```json
{
  "category_id": 2,
  "name": "Matemáticas Discretas",
  "description": "Fundamentos lógicos y matemáticos para computación",
  "creation_date": "2026-11-24T21:00:00.000Z"
}
```

### Errores posibles

| Código | Caso                                   |
| ------ | -------------------------------------- |
| 401    | Token ausente o inválido               |
| 403    | Rol no autorizado                      |
| 404    | La categoría especificada no existe    |

### Requerimientos relacionados

- UOC-7

---

## GET /admin/categories/:id

### Descripción

Obtiene el detalle de una categoría específica incluyendo el listado de sus cursos asociados.

### Autenticación

Requerida. Header `Authorization: Bearer <token>` (JWT).

### Roles permitidos

`ADMIN`.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción                     |
| --------- | ------ | --------- | ------------------------------- |
| id        | number | Sí        | Identificador de la categoría   |

### Query params

Ninguno.

### Body

Ninguno.

### Respuesta 200

Detalle de la categoría con sus cursos asociados ordenados por fecha de creación descendente.

```json
{
  "category_id": 1,
  "name": "Ciencias de la Computación",
  "description": "Cursos relacionados con programación y algoritmos",
  "creation_date": "2026-11-24T21:00:00.000Z",
  "courses": [
    {
      "course_id": 10,
      "name": "Estructuras de Datos",
      "course_code": "CS102",
      "url_image": "1732485600-cs102.png",
      "description": "Introducción a listas, árboles y grafos"
    }
  ]
}
```

### Errores posibles

| Código | Caso                                   |
| ------ | -------------------------------------- |
| 401    | Token ausente o inválido               |
| 403    | Rol no autorizado                      |
| 404    | La categoría especificada no existe    |

### Requerimientos relacionados

- UOC-8

---

## PATCH /admin/categories/:id

### Descripción

Actualiza el nombre, la descripción o la lista de cursos asociados de una categoría.

### Autenticación

Requerida. Header `Authorization: Bearer <token>` (JWT).

### Roles permitidos

`ADMIN`.

### Parámetros de ruta

| Parámetro | Tipo   | Requerido | Descripción                     |
| --------- | ------ | --------- | ------------------------------- |
| id        | number | Sí        | Identificador de la categoría   |

### Body (`application/json`)

Todos los campos son opcionales.

| Campo        | Tipo     | Requerido | Restricciones                             |
| ------------ | -------- | --------- | ----------------------------------------- |
| name         | string   | No        | Máximo 100 caracteres, único              |
| description  | string   | No        | Cadena de texto                           |
| course_ids   | number[] | No        | Arreglo con los IDs de los cursos a fijar |

```json
{
  "name": "Ciencias de la Computación Avanzada",
  "course_ids": [10, 15, 22]
}
```

### Respuesta 200

Categoría actualizada con el nuevo conjunto de cursos asociados.

```json
{
  "category_id": 1,
  "name": "Ciencias de la Computación Avanzada",
  "description": "Cursos relacionados con programación y algoritmos",
  "creation_date": "2026-11-24T21:00:00.000Z",
  "courses": [
    {
      "course_id": 10,
      "name": "Estructuras de Datos",
      "course_code": "CS102",
      "url_image": "1732485600-cs102.png",
      "description": "Introducción a listas, árboles y grafos"
    }
  ]
}
```

### Errores posibles

| Código | Caso                                                     |
| ------ | -------------------------------------------------------- |
| 400    | Datos inválidos (exceden longitud o tipos erróneos)      |
| 401    | Token ausente o inválido                                 |
| 403    | Rol no autorizado                                        |
| 404    | La categoría especificada no existe                      |
| 409    | Ya existe otra categoría con ese nombre                  |

### Requerimientos relacionados

- UOC-8

