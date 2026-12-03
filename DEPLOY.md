# Despliegue

Esta guía despliega el frontend Vite en Vercel y la API FastAPI en Railway con SQLite persistente, o en Render Free con Neon PostgreSQL. La aplicación maneja información emocional y contactos personales: usa HTTPS, conserva las claves de cifrado y no habilites el acceso público para datos reales hasta revisar las obligaciones de privacidad y protección de datos aplicables.

## Antes de publicar

1. Sube el repositorio a GitHub sin incluir `backend/.env`, bases de datos, tokens ni claves. Revisa que los secretos estén excluidos por `.gitignore`.
2. Usa dominios HTTPS. Mientras uses los dominios gratuitos separados `*.vercel.app` y `*.onrender.com`, desactiva el modo cookie y usa Bearer según la sección Render + Vercel. Para volver a cookies HttpOnly más adelante, configura dominios bajo el mismo dominio registrable, por ejemplo `app.example.com` y `api.example.com`.
3. Genera secretos nuevos para producción desde un entorno seguro:

   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```

   Guarda el primer valor como `SECRET_KEY` y el segundo como `CONTACTS_ENCRYPTION_KEY` en el gestor de variables del hosting. No los reutilices desde el entorno local ni los guardes en el repositorio. Respalda la clave Fernet de forma segura: perderla impide descifrar los contactos existentes.
4. Prepara una cuenta inicial con acceso al servidor y promuévela después del despliegue usando el comando de administración descrito en [README.md](./README.md). No conviertas el registro público en un mecanismo para crear administradores.

## Opción A: Railway para la API con SQLite persistente

Railway incluye una cuota gratuita limitada y cobra por uso al superar lo incluido; verifica el [plan y los precios vigentes](https://docs.railway.com/pricing/plans). Los volúmenes del plan gratuito son limitados. SQLite requiere una sola réplica del backend.

### 1. Crear el servicio de API

1. En Railway crea un proyecto desde el repositorio de GitHub.
2. Configura el directorio raíz del servicio como la raíz del repositorio.
3. Configura:
   - **Build command:** `pip install -r requirements.txt`
   - **Start command:** `uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT`
   - **Health check path:** `/health`
4. Agrega un volumen al servicio, montado en `/data`.
5. Configura estas variables en el servicio:

   | Variable | Valor |
   | --- | --- |
   | `APP_ENV` | `production` |
   | `DATABASE_URL` | `sqlite:////data/anxiety.db` |
   | `SECRET_KEY` | Secreto generado para producción |
   | `CONTACTS_ENCRYPTION_KEY` | Clave Fernet generada para producción |
   | `ALLOWED_ORIGINS` | `https://app.example.com` (origen exacto del frontend) |
   | `AUTH_COOKIE_ENABLED` | `true` |
   | `AUTH_COOKIE_SECURE` | `true` |
   | `AUTH_COOKIE_SAMESITE` | `lax` |
   | `AUTH_COOKIE_NAME` | `anxiety_session` |

   No configures `AUTH_COOKIE_DOMAIN` salvo que necesites compartir cookies entre subdominios y hayas verificado ese diseño. La cookie es HttpOnly y se limita a `/api`.
6. Genera un dominio HTTPS para la API y prueba `https://<dominio-api>/health`. Actualiza `ALLOWED_ORIGINS` con el dominio definitivo del frontend cuando esté listo.

### 2. Publicar el frontend en Vercel

1. Importa el mismo repositorio en Vercel y configura **Root Directory** como `web-app-vite`.
2. Selecciona Vite o define:
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
   - **Install command:** `npm ci`
3. Define las variables de compilación:
   - `VITE_API_BASE_URL=https://<dominio-api>`
   - `VITE_AUTH_COOKIE_MODE=true`
4. Asigna el dominio HTTPS del frontend, por ejemplo `app.example.com`.
5. Añade el origen exacto del frontend a `ALLOWED_ORIGINS` en Railway y redepliega la API.

Los dominios predeterminados `vercel.app` y `railway.app` son sitios distintos. Para usar cookies, prefiere subdominios propios del mismo dominio registrable. Si no puedes hacerlo, configurar `SameSite=None` exige HTTPS y puede seguir fallando en navegadores que bloquean cookies de terceros; prueba el inicio y cierre de sesión en los navegadores objetivo antes de publicar.

### 3. Verificar

- Abre el frontend y registra/inicia sesión. En las herramientas del navegador comprueba que la respuesta de login establece una cookie `HttpOnly`, `Secure` y `SameSite=Lax`, sin devolver el JWT al JavaScript.
- Confirma que `/api/auth/me` funciona tras recargar, y que cerrar sesión elimina la cookie.
- Prueba desde el dominio autorizado y confirma que un origen no autorizado no puede hacer solicitudes con la cookie.
- Verifica que el manifest y los iconos cargan y que la aplicación puede instalarse. En iOS, abre el sitio en Safari y usa **Compartir → Añadir a pantalla de inicio**.
- Confirma que no se guardan respuestas de API ni datos personales en la caché del service worker.
- Configura y prueba respaldos del volumen junto con una copia protegida de `CONTACTS_ENCRYPTION_KEY`. No escales SQLite a varias réplicas.

## Opción B: Render Free + Vercel + Neon PostgreSQL

Render Free usa almacenamiento efímero para los archivos del servicio y puede suspenderse; Neon mantiene la base por separado, así que **no uses SQLite en esta opción**. Render puede tardar en responder al despertar. Neon Free tiene límites y una ventana de restauración PITR corta (documentada actualmente como hasta 6 horas); no equivale a una garantía de que nunca se perderán datos. Revisa los [límites de Render Free](https://render.com/docs/free), los [límites de Neon Free](https://neon.com/docs/introduction/plans) y configura respaldos periódicos fuera del repositorio y de la instancia Render.

### 1. Crear la base en Neon

1. Crea un proyecto PostgreSQL en [Neon](https://console.neon.tech/), idealmente en la misma región que el servicio de Render.
2. Copia la cadena de conexión PostgreSQL (incluyendo `sslmode=require`) desde el panel de Neon. Guárdala como secreto en Render; no la pongas en Vercel, el código, ni en un archivo `.env` versionado.

### 2. API en Render

1. Crea un **Web Service** desde el repositorio.
2. Usa la raíz del repositorio como **Root Directory** y configura:
   - **Runtime:** Python
   - **Build command:** `pip install -r requirements.txt`
   - **Start command:** `uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT`
   - **Health check path:** `/health`
3. Configura estas variables en Render:

   | Variable | Valor |
   | --- | --- |
   | `APP_ENV` | `production` |
   | `DATABASE_URL` | Cadena de Neon `postgresql://...` o `postgres://...`, con `sslmode=require` |
   | `SECRET_KEY` | Secreto aleatorio de producción |
   | `CONTACTS_ENCRYPTION_KEY` | Clave Fernet de producción, respaldada fuera del repositorio |
   | `ALLOWED_ORIGINS` | `https://<tu-proyecto>.vercel.app` (origen exacto de Vercel) |
   | `AUTH_COOKIE_ENABLED` | `false` |
   | `AUTH_COOKIE_SECURE` | `true` |

   Con `APP_ENV=production`, el backend falla al iniciar si falta `DATABASE_URL`; no caerá silenciosamente a una base SQLite efímera. Las migraciones aditivas y las tablas se crean al iniciar la API; el catálogo de apoyo se siembra mediante SQLAlchemy, sin comandos exclusivos de SQLite.
4. Genera el dominio HTTPS del servicio y comprueba `/health`.

### 3. Frontend en Vercel

Importa el repositorio con **Root Directory** `web-app-vite`, build `npm run build`, salida `dist` e instalación `npm ci`. Configura:

| Variable | Valor |
| --- | --- |
| `VITE_API_BASE_URL` | `https://<dominio-api-render>` |
| `VITE_AUTH_COOKIE_MODE` | `false` |

**Importante para `*.vercel.app` + `*.onrender.com`: deja `AUTH_COOKIE_ENABLED=false` en Render y `VITE_AUTH_COOKIE_MODE=false` en Vercel.** Deben coincidir: el frontend conserva el JWT como Bearer y lo envía en el encabezado `Authorization`, evitando depender de cookies cross-site que algunos navegadores bloquean. Añade el dominio exacto de Vercel a `ALLOWED_ORIGINS` en Render.

Este modo usa `localStorage`, por lo que un XSS podría leer el token. Trátalo como una concesión temporal para los dominios gratuitos: mantén dependencias actualizadas, no insertes scripts de terceros sin revisión y migra a cookies HttpOnly cuando tengas dominios same-site y hayas probado CORS/CSRF.

### 4. Persistencia y respaldos

- Confirma en Render que `DATABASE_URL` apunta a Neon y no a `sqlite:///...`.
- Haz una prueba de registro y reinicio/redeploy de Render; la cuenta debe seguir en Neon.
- Configura exportaciones periódicas de PostgreSQL a almacenamiento privado independiente (por ejemplo, con `pg_dump`) y prueba la restauración. Mantén fuera del repositorio tanto esos respaldos como `SECRET_KEY` y `CONTACTS_ENCRYPTION_KEY`.
- El JWT signing key puede rotarse para revocar sesiones; **no** cambies la clave Fernet sin migrar/re-cifrar los contactos existentes.

## Instalación como PWA

La aplicación debe servirse por HTTPS (excepto `localhost`). En Android, abre el sitio en un navegador compatible y selecciona **Instalar aplicación** o **Añadir a pantalla de inicio**. En iOS, usa Safari y selecciona **Compartir → Añadir a pantalla de inicio**. La PWA almacena sus recursos estáticos para la interfaz; no está diseñada para funcionar sin conexión ni guarda datos de la API en caché.

## Variables de entorno

| Variable | Obligatoria | Propósito |
| --- | --- | --- |
| `DATABASE_URL` | Sí en producción | URL SQLAlchemy. Railway usa la ruta absoluta del volumen SQLite; Render + Neon usa la URL PostgreSQL de Neon con SSL. |
| `APP_ENV` | Sí en producción | Usa `production`; así la API exige `DATABASE_URL` y no cae a SQLite local. |
| `SECRET_KEY` | Sí | Firma de tokens de sesión; usa un secreto aleatorio y privado. |
| `CONTACTS_ENCRYPTION_KEY` | Sí | Clave Fernet para cifrar contactos de confianza. Consérvala y respáldala de forma independiente. |
| `ALLOWED_ORIGINS` | En producción | Orígenes web explícitos separados por comas, sin `*`. |
| `AUTH_COOKIE_ENABLED` | Sí | `true` para cookie HttpOnly en dominios same-site; `false` para Bearer temporal en dominios gratuitos cross-site. |
| `AUTH_COOKIE_SECURE` | Sí en producción | `true` para restringir la cookie a HTTPS. |
| `AUTH_COOKIE_SAMESITE` | Sí en producción | `lax` para subdominios same-site; `none` solo para cross-site HTTPS, teniendo en cuenta el bloqueo de cookies de terceros. |
| `AUTH_COOKIE_DOMAIN` | No | Opcional. Déjala sin definir para usar una cookie host-only. |
| `VITE_API_BASE_URL` | Sí en hosting separado | URL HTTPS de la API; es configuración pública, no un secreto. |
| `VITE_AUTH_COOKIE_MODE` | Sí | Debe coincidir con `AUTH_COOKIE_ENABLED`; usa `false` en `*.vercel.app` + `*.onrender.com`. |

El endpoint `/health` es una comprobación básica de disponibilidad, no una evaluación completa de la base de datos. Protege también los paneles de hosting y limita el acceso a los secretos y respaldos.
