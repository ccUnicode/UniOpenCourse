# Frontend — UniOpenCourse

## Propósito

Explicar la arquitectura y organización del código en el frontend, basado en Next.js (App Router), el cual maneja tanto la experiencia pública de los estudiantes como el panel de administración.

**Convención:**

- El código vive en `apps/frontend/`.
- La app corre en el puerto `3000` en desarrollo (`next dev`).

---

## Stack

- Next.js (App Router)
- React 19
- Tailwind CSS v4
- `jose` (Manejo y validación de JWT)
- `lucide-react` (Íconos)

---

## Estructura de carpetas

El proyecto sigue una arquitectura modular y separada por responsabilidades:

- **`app/`**: Enrutamiento principal de la aplicación basado en el App Router de Next.js. Contiene las páginas (`page.tsx`) y layouts. Ejemplos de uso intensivo: `/cursos/[courseId]` y `/admin/cursos/[courseId]`. También aloja los route handlers bajo `app/api/` (auth, proxy al backend).
- **`components/`**: Componentes visuales genéricos, puramente presentacionales y reutilizables en toda la aplicación (botones, modales base, inputs).
- **`features/`**: Lógica de negocio agrupada por dominio. Aquí se encapsulan los componentes complejos que tienen estado o llaman a servicios. Por ejemplo, `features/courses/components/CourseSidebar.tsx`.
- **`services/`**: Centraliza las peticiones HTTP por dominio mediante `apiFetch`. Los componentes consumen estos servicios en lugar de hacer peticiones directas.
- **`interfaces/`**: Definiciones de contratos de TypeScript (`course.interface.ts`, `class.interface.ts`) para tipado estricto.
- **`lib/`**: Incluye `api-client.ts` (transporte HTTP), `auth-cookie.ts` (opciones de la cookie HttpOnly), `user-session.ts` (nombre mostrado en el navegador) y `jwt.ts` (validación de sesión).
- **`utils/`**: Funciones sin peticiones HTTP: fechas, URLs de imagen/video/descarga, transformación de materiales y agrupación de opciones. Estos archivos usan `.ts` porque no renderizan JSX.

---

## Rutas principales

### Cursos y contenido (estudiante)

| Ruta                                  | Vista                                                                                                                                             |
| :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/cursos/[courseId]`                  | Vista general de un curso. Renderiza condicionalmente una pantalla vacía o redirige dinámicamente a la primera clase disponible.                  |
| `/cursos/[courseId]/clases/[classId]` | Interfaz principal de consumo de contenido. Incluye el reproductor incrustado de YouTube, listado dinámico de Materiales y el Sidebar responsivo. |

> En el filesystem las carpetas dinámicas usan `[course_id]` y `[class_id]`; el comportamiento descrito arriba es el mismo.

### Otras rutas públicas y estudiante

| Ruta         | Vista                                               |
| :----------- | :-------------------------------------------------- |
| `/`          | Página de inicio                                    |
| `/cursos`    | Listado de cursos                                   |
| `/busqueda`  | Resultados de búsqueda global                       |
| `/dashboard` | Panel del estudiante autenticado (cursos visitados) |

### Autenticación (registro, login, verificación)

| Ruta                    | Vista                                                              |
| :---------------------- | :----------------------------------------------------------------- |
| `/login`                | Inicio de sesión de usuario (correo o username)                    |
| `/registro`             | Registro de cuenta; tras éxito muestra pantalla “Revisa tu correo” |
| `/verificar-email`      | Verificación automática al abrir el enlace del correo (`?token=`)  |
| `/auth/google`          | Inicio Google OAuth; genera `code_verifier` PKCE y va al backend   |
| `/auth/google/callback` | Callback Google OAuth; canjea `code` en servidor y setea cookie    |

### Administración

| Ruta                                        | Vista                                                                                                                                 |
| :------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------ |
| `/admin/login`                              | Inicio de sesión de administrador                                                                                                     |
| `/admin/cursos/[courseId]`                  | Panel administrativo. Formulario de edición de detalles de un curso (gestiona imagen, datos básicos y campo opcional `url_trikaweb`). |
| `/admin/cursos`                             | Listado/gestión de cursos                                                                                                             |
| `/admin/categorias`                         | Listado y administración de categorías con buscador, tabla paginada y modal de creación                                               |
| `/admin/categorias/[categoryId]`            | Detalle de categoría, edición de ficha y gestión de cursos asignados / disponibles                                                    |
| `/admin/cursos/[courseId]/clases/[classId]` | Edición de clase                                                                                                                      |
| `/admin/clases`                             | Gestión de clases                                                                                                                     |
| `/admin/materiales`                         | Gestión de materiales                                                                                                                 |

El acceso a `/admin/*` (excepto `/admin/login`) está protegido por `middleware.ts`.

### Administración de usuarios (UOC-5)

- `/admin/usuarios` muestra el listado de usuarios registrados y aparece debajo
  de Materiales en `AdminSidebar`. La sección activa se identifica visualmente y
  mediante `aria-current`.
- `services/users.service.ts` consume `GET /admin/users` mediante `apiFetch` y el
  proxy autenticado. Los tipos del contrato están en `interfaces/user.interface.ts`.
- La tarjeta superior cuenta todos los usuarios mediante una consulta sin filtro,
  independiente de la búsqueda. El listado muestra username, correo, nombre completo,
  rol, verificación y fecha de registro.
- La búsqueda espera 300 ms antes de consultar; cambiar búsqueda o tamaño de página
  vuelve a la página 1. El selector permite 10 o 15 registros y la navegación numérica
  muestra un conjunto acotado de páginas para evitar desbordamientos.
- Al cambiar de consulta se cancelan peticiones anteriores y se ignoran respuestas
  obsoletas. Carga, lista vacía y error son estados separados, con opción de reintento.
- Las cadenas largas se ajustan dentro de las celdas. En móvil, solo la tabla conserva
  desplazamiento horizontal; los controles se distribuyen en varias líneas.
- Cada botón Gestionar enlaza a `/admin/usuarios/[userId]`; la pantalla individual
  se implementa por separado en UOC-6.

Comprobación manual: abrir con sesión de administrador, buscar por nombre, usuario
o correo; navegar entre páginas; alternar 10/15 registros y comprobar que vuelve
a la primera página. Revisar el total global mientras se filtra, resultados vacíos,
fallos de sesión y reintento. Probar cadenas largas y la navegación móvil.

Pruebas del contrato HTTP en `tests/users.test.mjs`: proxy autenticado, búsqueda
codificada, paginación, total independiente, resultados vacíos y errores.

### Detalle de usuario (UOC-6)

- `/admin/usuarios/[userId]` presenta una ficha de consulta a pantalla completa,
  dentro del panel administrativo, con botón superior para volver al listado.
- Muestra nombre y apellido, username, correo, rol, verificación y fecha de registro.
  Los campos se renderizan explícitamente: no muestra contraseñas ni tokens.
- Consume `GET /admin/users/:id` de UOC-4 mediante `getAdminUser` en
  `services/users.service.ts`. El contrato está en `AdminUserDetail`.
- La tabla de cursos visitados mantiene el orden de última visita recibido del
  backend y muestra curso, código, docente, primera y última visita, con enlace
  para consultar el curso. Sin visitas muestra un estado vacío.
- Distingue carga, perfil inexistente (404 o ID inválido), permisos/sesión y otros
  errores, ofreciendo reintento en los errores de consulta. La URL solo admite IDs
  enteros positivos dentro del rango de PostgreSQL antes de hacer la petición.
- Cambiar de usuario reinicia el estado y cancela la consulta anterior; evita
  mostrar el perfil previo mientras carga la nueva ruta.
- Los textos extensos saltan de línea. En móvil el desplazamiento horizontal
  queda dentro de la tabla del historial.

Comprobación manual: entrar desde Gestionar, comprobar ficha y cursos visitados,
volver al listado; probar usuario sin visitas y verificación pendiente, ID
inexistente y no numérico, errores y reintento. Revisar a 375, 1024 y 1440 px con
nombres y correos largos. Las pruebas de `tests/users.test.mjs` cubren el contrato
del detalle, autenticación, IDs inválidos, 404 y propagación de errores.

---

## Apariencia y contenido de cursos

Las imágenes del almacenamiento local configurado en `localhost`, `127.0.0.1`
o `[::1]` se cargan directamente en el navegador, incluso al probar un build de
producción local: el optimizador de Next.js rechaza IPs privadas. La utilidad
`isLocalStorageImage()` limita este comportamiento al origen configurado en
`NEXT_PUBLIC_API_URL` y a `/storage/`. Las imágenes remotas de R2 y otros orígenes
públicos mantienen la optimización. No se habilita `dangerouslyAllowLocalIP`.

- La paleta oscura se fija en `app/globals.css`, incluyendo `color-scheme: dark`
  para controles nativos. Los colores no dependen de `prefers-color-scheme` ni
  del tema seleccionado en Windows o el navegador.
- Home y catálogo usan una cuadrícula de una, dos o tres columnas según el
  ancho disponible. Ambos reutilizan `components/courses/course-card.tsx`, al
  igual que el dashboard del estudiante.
- Las tarjetas ocupan el ancho de su columna hasta un máximo de 440 px. La
  imagen mantiene proporción 16:9 y el cuerpo tiene altura de 256 px. El título
  reserva dos líneas y la descripción tres; el exceso se muestra con puntos
  suspensivos. Código y docente se limitan a una línea con el mismo criterio.
- En la vista del curso, `overflow-wrap: anywhere` permite partir palabras sin
  espacios en títulos, descripciones, nombres y materiales. Los hijos flex
  pueden reducir su ancho con `min-width: 0`. El encabezado conserva una altura
  mínima de 380 px en escritorio y crece para mostrar descripciones extensas.
- Estos ajustes de presentación no sustituyen las validaciones del backend y
  no modifican los formularios del administrador.
- El carrusel del home usa `components/carousel.tsx`, separado de `CourseCard`.
  Cada diapositiva ocupa exactamente el ancho visible. Su cuerpo tiene altura
  fija por breakpoint, título y descripción se limitan a dos líneas con elipsis,
  y las palabras sin espacios se parten para evitar recortes laterales.

### Comprobación manual

1. Abrir `/`, `/cursos` y el dashboard con cursos de títulos y descripciones
   cortos y largos, incluyendo cadenas de 600 caracteres sin espacios.
2. Comprobar a 375, 768 y 1440 px que las tarjetas mantienen dimensiones
   uniformes, muestran elipsis y conservan alineado el pie.
   Revisar también todas las diapositivas del carrusel del home: los textos
   largos deben mostrar elipsis y el código del curso debe permanecer visible.
3. Abrir una clase de un curso con esos textos y comprobar que el contenido
   completo salta de línea sin tapar la imagen ni producir scroll horizontal.
4. Revisar también títulos de clases, enlaces y referencias extensos.
5. Alternar la preferencia de color del navegador entre claro y oscuro: los
   colores de página, textos y controles deben permanecer iguales. Comprobar
   también una pantalla de administración por el uso de estilos globales.

### Validación de estas correcciones

Se comprobó en Chrome con tres cursos locales de distintos tamaños: home,
catálogo y detalle sin scroll horizontal a 375, 768 y 1440 px; tarjetas con
dimensiones iguales y pies alineados; descripción de 600 caracteres sin espacios
completa dentro del encabezado. También se probó el acceso de un estudiante y su
dashboard en esos tres anchos. Los colores de home, catálogo y login del admin
permanecieron iguales al alternar la preferencia clara y oscura.

TypeScript y ESLint del frontend pasaron sin errores (cuatro advertencias
preexistentes en admin y login). El build de producción pasó con Webpack;
Turbopack falló al iniciar un proceso de PostCSS en el entorno local. Para usar
Webpack desde `apps/frontend`:

```powershell
node ../../node_modules/next/dist/bin/next dev --webpack
```

Para compilar, sustituir `dev --webpack` por `build --webpack`.

## Estado global

- **Estado Local (`useState`/`useEffect`)**: Se usa para lógica puramente de interfaz visual (UI). Por ejemplo, en el `CourseSidebar`, el Drawer móvil, el esqueleto de carga de Evaluaciones y los mensajes de error se manejan con estado local, ya que son estados efímeros que no necesitan ser compartidos globalmente.

**Implementación de Auth y Sesión**:
El proyecto no utiliza un gestor de estado global pesado (como Redux). El estado y la identidad del usuario se mantienen sincronizados mediante:

- Cookie HttpOnly `access_token` — JWT que maneja la sesión real con el backend; no accesible desde JavaScript por seguridad.
- `localStorage.user_name` — Nombre para el saludo del dashboard, compartido entre pestañas. `lib/user-session.ts` lo guarda y lo borra; no contiene el JWT ni controla la sesión real.
- **Header (Server Component)** — Lee la cookie directamente en el servidor para mostrar condicionalmente los menús de 'Login' o el 'LogoutButton'.

---

## Consumo de API

La arquitectura exige una separación estricta entre la UI y la obtención de datos. **Los componentes de React tienen estrictamente prohibido hacer llamadas a la API de forma directa (usando `fetch` o `axios` crudo en sus `useEffect`).**

Todas las llamadas hacia el backend deben abstraerse en funciones dentro de la carpeta `services/` (por ejemplo, `services/courses.service.ts`). Los componentes en `features/` simplemente importan estas funciones y gestionan sus Promesas.

### Servicios y responsabilidades

- `auth.service.ts`: sesión, login de usuario/admin, registro, verificación,
  reenvío y logout. Devuelve `Response` para que las páginas conserven sus mensajes
  y estados HTTP, incluyendo `EMAIL_NOT_VERIFIED` y el cooldown de reenvío.
- `courses.service.ts`: cursos públicos, carrusel, evaluaciones, visitas,
  dashboard y operaciones de administración de cursos.
- `classes.service.ts`: consultas de clases, listado por curso y operaciones
  administrativas de clases. La conversión de enlaces de YouTube está en
  `utils/video-url.ts`.
- `materials.service.ts`: materiales de una clase y operaciones administrativas
  para archivos, enlaces y referencias. Estas consultas ya no están en el
  servicio de clases ni dentro de las páginas.
- `search.service.ts`: búsqueda global. Sus etiquetas de presentación están en
  `utils/search-format.ts`.
- `general.service.ts`: paginación HTTP compartida de los selectores del admin.
  El antiguo formateador de fechas se movió a `utils/admin-date.ts`.
- `backend.service.ts`: reenvío de los handlers de Next.js a NestJS, a través de
  `apiFetch`, sin volver a entrar al proxy.

### Transporte común con `apiFetch`

El único `fetch` nativo del código frontend está en `lib/api-client.ts`. Las
páginas, componentes y handlers delegan las peticiones a `services/`. La opción
`target` define el destino sin cambiar los endpoints ni la protección del proxy:

- Sin opción, o `target: 'authenticated'`: `/api/proxy/...`, con
  `credentials: 'include'`. El proxy exige cookie y agrega el Bearer token.
- `target: 'auth'`: `/api/auth/...`, también con credenciales del mismo origen.
  Permite login, registro y verificación sin una sesión previa.
- `target: 'public'`: URL absoluta del backend público; funciona tanto en el
  navegador como en Server Components sin exigir cookie. En servidor usa
  `API_URL` si existe, y en navegador `NEXT_PUBLIC_API_URL`.
- `target: 'backend'`: reenvío directo a NestJS desde un handler del servidor.
  Está bloqueado en el navegador y conserva los headers que envía el proxy.

`apiFetch` devuelve la respuesta original, conserva señales de cancelación y
copia los headers para no modificar los del llamador. Agrega JSON para cuerpos
sin tipo explícito y deja `FormData` sin `Content-Type` para que el navegador
genere su boundary multipart. El proxy conserva ese boundary al reenviar el
archivo como bytes al backend.

Ejemplos dentro de servicios:

```typescript
apiFetch('courses/dashboard');
apiFetch('courses/3', { target: 'public' });
apiFetch('login', { target: 'auth', method: 'POST', body: JSON.stringify(credentials) });
```

El proxy `/api/proxy/[...path]` lee la cookie y reenvía `Authorization: Bearer` al NestJS backend.

---

## Autenticación

### Enfoque general

1. Las páginas llaman a `auth.service.ts`, que usa `apiFetch` para enviar credenciales a **route handlers** en `app/api/auth/*`.
2. El handler usa `backend.service.ts` para llamar a NestJS y, en login exitoso, guarda el JWT en una cookie **HttpOnly** `access_token`.
3. El cliente consulta sesión con `GET /api/auth/session` (decodifica el JWT con `JWT_SECRET`).
4. Las peticiones autenticadas al backend pasan por **`/api/proxy/[...path]`**.

Detalle del backend: [`backend.md`](./backend.md) (módulos Auth y Mail). Contratos HTTP: [`endpoints.md`](./endpoints.md).

### Archivos clave

| Archivo                                     | Rol                                                    |
| ------------------------------------------- | ------------------------------------------------------ |
| `app/login/page.tsx`                        | Formulario de login de usuario                         |
| `app/registro/page.tsx`                     | Formulario de registro                                 |
| `app/verificar-email/page.tsx`              | Verificación automática al abrir el enlace del correo  |
| `app/admin/login/page.tsx`                  | Login de administrador                                 |
| `app/api/auth/login/route.ts`               | Proxy a `POST /auth/login`; setea cookie               |
| `app/api/auth/admin/login/route.ts`         | Proxy a `POST /auth/admin/login`; setea cookie         |
| `app/api/auth/register/route.ts`            | Proxy a `POST /auth/register`                          |
| `app/api/auth/verify-email/route.ts`        | Proxy a `POST /auth/verify-email`                      |
| `app/api/auth/resend-verification/route.ts` | Proxy a `POST /auth/resend-verification`               |
| `app/api/auth/session/route.ts`             | Estado de sesión desde la cookie                       |
| `app/api/auth/logout/route.ts`              | Elimina la cookie `access_token`                       |
| `app/api/proxy/[...path]/route.ts`          | Proxy autenticado al backend                           |
| `lib/auth-cookie.ts`                        | Opciones de la cookie HttpOnly                         |
| `lib/user-session.ts`                       | Nombre mostrado en `localStorage`, sin peticiones HTTP |
| `services/auth.service.ts`                  | Peticiones de autenticación y logout                   |
| `lib/jwt.ts`                                | `verifyAccessToken()` con `jose`                       |
| `lib/api-client.ts`                         | Transporte común para todos los servicios              |
| `middleware.ts`                             | Protección de rutas `/admin/*`                         |
| `components/logout-button.tsx`              | Cierra sesión y redirige a `/`                         |
| `components/auth/google-sign-in-button.tsx` | Botón reutilizable de inicio de sesión con Google      |
| `app/auth/google/route.ts`                  | Inicia Google OAuth ligando el navegador con PKCE      |
| `app/auth/google/callback/route.ts`         | Canjea `code` en servidor, valida JWT y setea cookie   |

### Cookie `access_token`

Definida en `lib/auth-cookie.ts`:

- `httpOnly: true`
- `sameSite: 'lax'`
- `path: '/'`
- `maxAge`: 24 h (86400 s)
- `secure: true` solo en producción

### Variables de entorno

| Variable              | Uso                                                                   |
| --------------------- | --------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL` | URL del backend (default `http://localhost:3001`)                     |
| `API_URL`             | Alternativa server-side para route handlers                           |
| `JWT_SECRET`          | Debe coincidir con el backend; verifica token en middleware y session |
| `NEXT_PUBLIC_APP_URL` | URL pública del frontend                                              |
| `NODE_ENV`            | Afecta flag `secure` de la cookie                                     |

Ver `apps/frontend/.env.example`.

### Flujos

**Registro** — Formulario → `POST /api/auth/register` → pantalla “Revisa tu correo” (sin sesión). Opción de reenviar enlace.

**Verificación** — Usuario abre `/verificar-email?token=...` → `POST /api/auth/verify-email` → éxito redirige a `/login?verified=true`; error muestra formulario de reenvío.

**Login usuario** — Acepta correo o username. Si `403` con `EMAIL_NOT_VERIFIED`, muestra reenvío. Tanto `USER` como `ADMIN` entran a `/dashboard`, la vista inicial de cursos visitados.

**Login admin** — `/admin/login` → `/api/auth/admin/login` → `/dashboard`.
Guarda también el nombre para el saludo inicial. Este formulario conserva la
validación de credenciales administrativas, pero no abre gestión automáticamente.
El enlace al login administrativo permanece en el © del footer.

**Logout** — `LogoutButton` → `auth.service.ts` → borra cookie mediante el handler;
tras éxito limpia el nombre de `localStorage` con `user-session.ts` → `/`.

**Google OAuth (Federado)** — Botón en `/login` y `/registro` → `/auth/google` guarda `google_oauth_verifier` (cookie `HttpOnly`) y redirige a `${NEXT_PUBLIC_API_URL}/auth/google?code_challenge=...` → el backend valida `state` al volver de Google y redirige a `/auth/google/callback?code=...` → Next.js canjea el código de un solo uso servidor-a-servidor (`POST /auth/google/exchange`) enviando `code_verifier`, valida el JWT, emite la cookie `access_token` y redirige a `/dashboard` (o `/admin/cursos`). Si hay error redirige a `/login?error=google_auth_failed`.

**Middleware** — Protege `/admin/*` (JWT + rol `ADMIN`) y permite `/dashboard` a
ambos roles con JWT válido. Las cookies ausentes o vencidas requieren login.
La página `/dashboard` comprueba además sesión en cliente con `/api/auth/session`.

### Navegación

- **`components/header/header.tsx`** — Valida el JWT en servidor y comparte solo
  el estado autenticado y la condición de administrador con el menú.
- **`components/header/navigation.tsx`** — Muestra login/logout y, solo para
  `ADMIN`, “Ir al dashboard administrativo” hacia `/admin/cursos`. Dentro del
  panel ese botón cambia a “Volver a la vista inicial” hacia `/dashboard`.
  La misma navegación está disponible en el menú móvil; el menú horizontal se
  muestra desde 1280 px para que el texto del botón no desborde el encabezado.
- **`components/admin/AdminSidebar.tsx`** — Incluye también un acceso de regreso
  a `/dashboard`, sin cerrar sesión ni modificar el rol.
- **`app/dashboard/page.tsx`** — Admite `USER` y `ADMIN`; consulta `getSession()`
  y carga los cursos visitados de la misma cuenta con `getStudentDashboard()`.
- **`app/page.tsx`, `/login`, `/registro` y `/admin/login`** — Las sesiones de
  administrador siguen el mismo destino inicial `/dashboard`. El acceso a la
  gestión es una navegación explícita, sin cambiar permisos ni emitir otro JWT.

### Comprobación de la vista inicial del administrador

1. Iniciar sesión con `ADMIN` en `/login` y en `/admin/login`: ambos deben abrir
   `/dashboard`, mostrar el saludo y permitir acceder al catálogo y a clases.
2. Pulsar “Ir al dashboard administrativo”, abrir una sección de gestión y
   regresar con “Volver a la vista inicial”. La cuenta debe seguir autenticada
   como `ADMIN` y conservar el acceso a gestión.
3. Repetir el recorrido desde el menú móvil y comprobar que no haya desbordamiento
   en el navbar ni redirecciones en bucle al regresar a `/dashboard` o `/`.
4. Repetir con `USER`: no debe aparecer el botón administrativo; acceder
   directamente a `/admin/cursos` debe seguir requiriendo credenciales de admin.
5. Sin sesión o con cookie vencida, `/dashboard` debe pedir login y el navbar
   no debe mostrar opciones autenticadas. Las pruebas `tests/access.test.mjs`
   cubren la protección de rutas y la entrada compartida de ambos roles.

Validación realizada: 28 pruebas del frontend, TypeScript, ESLint y build de
producción con Webpack correctos. En Chrome con backend local se comprobaron los
dos formularios de login del admin, acceso a clases e historial propio, ida y
vuelta entre vistas conservando `ADMIN`, redirecciones desde `/`, `/login`,
`/registro` y `/admin/login`, y navegación a 375, 768, 1024, 1280, 1440 y 1536 px.
También se verificó que `USER` no ve el acceso administrativo y recibe rechazo
al intentar abrir gestión, y que una cookie realmente vencida muestra navegación
de invitado y exige login.

### Validación de la separación de servicios

Desde la raíz del repositorio:

```powershell
npm run test -w frontend
npm run type-check -w frontend
npm run lint -w frontend
```

Las pruebas de contratos cubren destinos públicos, auth y proxy; respuestas
de error, login sin sesión, logout, URLs absolutas en servidor, `FormData`,
paginación y recursos no encontrados. También impiden que se vuelva a agregar
`fetch` fuera de `api-client.ts` o `apiFetch` fuera de servicios/transporte.
No hacen peticiones externas ni necesitan una base de datos.

En una instalación local con backend, revisar además: catálogo y búsqueda sin
sesión, detalle de una clase y sus materiales, login/logout de estudiante y
admin, carga de selectores y creación/edición/eliminación de cursos, clases y
materiales. El registro y el reenvío reales necesitan Brevo configurado; las
pruebas de contratos conservan las rutas, cuerpos y errores de esos flujos.

Validación realizada para esta refactorización: 12 pruebas de contratos, tipado,
lint y build de producción con Webpack correctos. En Chrome contra el backend
local se probaron catálogo, búsqueda y detalle públicos; login/logout de
estudiante y admin; dashboard, listas y detalles administrativos; creación,
edición y eliminación de cursos/clases; y creación/eliminación de materiales
de archivo, enlace y referencia, incluyendo descarga y errores de validación.
Los registros temporales se retiraron al finalizar. Las pantallas de registro,
reenvío y verificación se probaron con respuestas de correo simuladas; no se
validó entrega real mediante Brevo.

---

## Enlaces relacionados

- Backend Auth y Mail: [`backend.md`](./backend.md)
- Contratos REST: [`endpoints.md`](./endpoints.md)
- Tutorial Google OAuth (GCP): [`GOOGLE-OAUTH-TUTORIAL.md`](./GOOGLE-OAUTH-TUTORIAL.md)
- ADR Autenticación con Google: [`ADR-010-autenticacion-federada-google-oauth.md`](./adr/ADR-010-autenticacion-federada-google-oauth.md)
- Configuración Brevo (paso a paso): [`BREVO-TUTORIAL.md`](./BREVO-TUTORIAL.md)
- Qué es Brevo en el proyecto: [`brevo.md`](./brevo.md)
