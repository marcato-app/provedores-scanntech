# Entrega para TI: Términos de Autorización (v1.0.0)

Sistema que reemplaza a Clicksign en el **Término de Autorización para Compartir Datos (Comercio minorista → Distribuidor y/o Industria)**. Este documento reúne lo necesario para implementarlo y operarlo. Los controles de seguridad y el material para la revisión de Seguridad están en [SEGURIDAD.md](SEGURIDAD.md). El manual de uso está en [MANUAL.md](MANUAL.md).

> La interfaz del panel interno está en portugués. Los nombres de pantallas y botones aparecen aquí tal como se ven en el sistema.

## 1. Visión general

```
                         ┌──────────────────────── Scanntech ─────────────────────────┐
 Comercio (navegador) ──►│ Proxy HTTPS / WAF ──► App Node.js :3000 ──► PostgreSQL     │
 Equipo (navegador) ────►│ (Apache/Nginx)         (Next.js)                           │
 Apps Scanntech ────────►│                           │                                │
                         └───────────────────────────┼────────────────────────────────┘
                                                      ├──► IdP OIDC (Keycloak/Entra): login del panel
                                                      ├──► SMTP: código de verificación y PDF firmado
                                                      ├──► Odoo REST: industrias y distribuidores (1 vez/día)
                                                      └──► Webhooks HTTPS (opcional): avisos de firma/revocación
```

| Ruta | Quién accede | Autenticación |
|---|---|---|
| `/br`, `/mx`, `/co`, `/uy`, `/ar`, `/pe`, `/cl` | Comercio | Pública (un enlace por país) |
| `/validar` | Cualquier persona | Pública (verifica la autenticidad de un PDF) |
| `/api/publico/*` | El propio formulario | Pública, con límite por IP y control de origen |
| `/admin` | Equipo Scanntech | SSO (OIDC) + perfil Administrador/Lector |
| `/api/v1/*` | Apps Scanntech y otros sistemas | Clave de API, solo lectura |
| `/api/cron/odoo-sync` | Programador de tareas del servidor | `Authorization: Bearer <CRON_SECRET>` |

Un único proceso Node.js atiende todo. No hay cola, caché externa ni almacenamiento de archivos: términos, PDF, log y configuraciones quedan en PostgreSQL.

## 2. Requisitos

| Ítem | Mínimo |
|---|---|
| Runtime | Node.js 22 LTS **o** Docker (el `Dockerfile` está listo) |
| Base de datos | PostgreSQL 14+ (probado en 16), con backup diario |
| Máquina | 1 vCPU / 1 GB RAM alcanzan para el volumen esperado |
| Red de entrada | Dominio propio con TLS 1.2+ (ej.: `termos.scanntech.com`) |
| Red de salida | IdP OIDC, SMTP, Odoo y, si se usan, los destinos de webhook |

## 3. Base de datos

Use **dos usuarios**. El dueño aplica las migraciones; la aplicación corre con un usuario que no es dueño de las tablas, para que no pueda desactivar los triggers que hacen inalterable el log. Esta configuración fue probada.

```sql
-- como superusuario
CREATE ROLE termos_owner LOGIN PASSWORD '<contraseña fuerte>';
CREATE ROLE termos_app   LOGIN PASSWORD '<contraseña fuerte>';
CREATE DATABASE termos OWNER termos_owner;
\c termos
ALTER SCHEMA public OWNER TO termos_owner;
```

Aplique las migraciones y los textos iniciales del término **como `termos_owner`**:

```bash
DATABASE_URL="postgresql://termos_owner:<contraseña>@<host>:5432/termos?sslmode=require" npx prisma migrate deploy
```

```bash
DATABASE_URL="postgresql://termos_owner:<contraseña>@<host>:5432/termos?sslmode=require" npx tsx prisma/seed.ts
```

Después dé a la aplicación solo lectura y escritura de datos:

```sql
-- como termos_owner
GRANT USAGE ON SCHEMA public TO termos_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO termos_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO termos_app;
ALTER DEFAULT PRIVILEGES FOR ROLE termos_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO termos_app;
ALTER DEFAULT PRIVILEGES FOR ROLE termos_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO termos_app;
```

Aun con `DELETE`, los triggers rechazan la modificación y el borrado del log y de los términos firmados.

## 4. Variables de entorno (producción)

| Variable | Obligatoria | Valor |
|---|---|---|
| `DATABASE_URL` | Sí | Conexión de `termos_app`, con `sslmode=require` |
| `APP_URL` | Sí | Dirección pública, ej.: `https://termos.scanntech.com` (va en los correos y en el PDF) |
| `APP_SECRET` | Sí | `openssl rand -base64 48`. Cifra los secretos guardados en la base. **No cambiarlo después** |
| `AUTH_SECRET` | Sí | `openssl rand -base64 48`. Firma la sesión del panel |
| `AUTH_OIDC_ISSUER` / `AUTH_OIDC_ID` / `AUTH_OIDC_SECRET` | Sí | Cliente OIDC (sección 6) |
| `AUTH_OIDC_NAME` | No | Texto del botón de login (por defecto "SSO Scanntech") |
| `ALLOWED_EMAIL_DOMAINS` | Sí | `scanntech.com` (separe otros dominios con coma) |
| `ADMIN_EMAILS` | Sí | Primeros administradores; los demás se registran en el panel |
| `CRON_SECRET` | Sí | Valor largo y aleatorio para la sincronización con Odoo |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | No | También pueden completarse en el panel |
| `APP_ENV` | **No definir** | `teste` habilita login sin SSO y muestra el código en pantalla. Cuando está activo, todas las páginas muestran la franja "Ambiente de teste" |
| `AUTH_DEV_LOGIN` | **No definir** | Solo para desarrollo local |

Guarde los secretos en una bóveda, no en un archivo en el servidor.

## 5. Implementación

### Opción A: Docker

```bash
docker build -t termos-autorizacao:1.0.0 .
```

```bash
docker run -d --name termos --restart unless-stopped -p 127.0.0.1:3000:3000 --env-file /ruta/segura/termos.env termos-autorizacao:1.0.0
```

La imagen corre con un usuario sin privilegios (`uid 1001`). Para las migraciones, use la etapa `build` (`docker build --target build`) con el `DATABASE_URL` de `termos_owner`.

### Opción B: Node.js directo (ej.: el mismo servidor de las landings)

```bash
npm ci
```

```bash
npm run build
```

```bash
node .next/standalone/server.js
```

Ejecútelo como servicio (systemd), con `PORT=3000`, `HOSTNAME=127.0.0.1` y las variables de la sección 4.

### Proxy HTTPS

La aplicación hace su propio login OIDC. **No** ponga `mod_auth_openidc` delante: el formulario del comercio es público.

La IP que se guarda como evidencia de la firma sale de `X-Forwarded-For`. El proxy debe **reemplazar** ese encabezado por la IP real del cliente, y el puerto 3000 no puede quedar accesible desde afuera.

Ejemplo Apache:

```apache
<VirtualHost *:443>
  ServerName termos.scanntech.com
  SSLEngine on
  # ... certificados ...
  ProxyPreserveHost On
  RequestHeader set X-Forwarded-Proto "https"
  RequestHeader set X-Forwarded-For "expr=%{REMOTE_ADDR}"
  ProxyPass        / http://127.0.0.1:3000/
  ProxyPassReverse / http://127.0.0.1:3000/
</VirtualHost>
```

Ejemplo Nginx: `proxy_set_header X-Forwarded-For $remote_addr;` y `proxy_set_header X-Forwarded-Proto https;`.

Si hay otro proxy o WAF antes de este (ej.: Cloudflare), configúrelo para informar la IP real (en Apache, `mod_remoteip`); si no, todos los accesos aparecen con la IP del WAF.

Los encabezados de seguridad (CSP con nonce, HSTS, X-Frame-Options, etc.) ya salen de la aplicación. No hace falta repetirlos en el proxy.

## 6. SSO del panel

Cree un cliente OIDC **confidencial** en el proveedor de identidad de Scanntech:

| Campo | Valor |
|---|---|
| Redirect URI | `https://<APP_URL>/api/auth/callback/sso` |
| Flujo | Authorization Code con PKCE |
| Scopes | `openid email profile` (el correo debe venir en el token) |
| Issuer (Keycloak) | `https://<keycloak>/realms/<realm>`, en un realm de **empleados** |
| Issuer (Entra ID) | `https://login.microsoftonline.com/<tenant>/v2.0` |

Quién entra al panel: los correos de `ADMIN_EMAILS` y los usuarios registrados en **Usuários** (perfiles Administrador o Leitor), siempre de los dominios de `ALLOWED_EMAIL_DOMAINS`. Los demás ven "sin acceso". La sesión vence a las 8 horas.

## 7. Después de publicar (en el panel, como administrador)

1. **Configurações → E-mail:** SMTP y remitente. Configure SPF y DKIM en el dominio remitente. Use "Enviar teste".
2. **Configurações → Integração Odoo:** dirección, clave de API y países atendidos. Haga clic en "Testar conexão" y después en "Sincronizar agora".
3. **Configurações → Certificado digital** (opcional): e-CNPJ A1 (.pfx/.p12) para el sello PAdES en los PDF.
4. **Configurações → Países:** razón social, documento y dirección de la Scanntech local, contactos y correos que reciben copia.
5. **Textos do termo:** revisión legal de los textos BR y ES antes de publicar.
6. **Usuários:** registrar al equipo.
7. **API e integrações:** crear la clave del Apps Scanntech (se muestra una sola vez).

## 8. Operación

| Tarea | Cómo |
|---|---|
| Sincronización con Odoo | Programar 1 vez/día: `curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<APP_URL>/api/cron/odoo-sync` |
| Backup | Diario, cifrado, con prueba de restauración. Contiene datos personales |
| Logs de la aplicación | Salida estándar (stdout/stderr) del proceso o contenedor |
| Log de auditoría | En la propia base. Botón "Verificar integridade" en **Log de auditoria** |
| Monitoreo | `GET /api/v1/status` con una clave de monitoreo; picos de `codigo.invalido`, `api.consulta` y `webhook.falha` en el log |
| Actualizar | Obtener la nueva versión del código → migraciones como `termos_owner` → `npm ci && npm run build` (o nueva imagen) → reiniciar |
| Volver a una versión anterior | Publicar la imagen/versión anterior. Las migraciones solo agregan estructuras; no hay migraciones destructivas en la v1.0.0 |

## 9. Checklist de puesta en producción

- [ ] Dominio y TLS activos, proxy reemplazando `X-Forwarded-For`, puerto 3000 cerrado hacia afuera
- [ ] PostgreSQL con TLS, dos usuarios (sección 3) y backup probado
- [ ] Secretos generados y guardados en la bóveda; `APP_ENV` y `AUTH_DEV_LOGIN` **ausentes**
- [ ] Cliente OIDC creado y login probado con un administrador y un lector
- [ ] SMTP con SPF/DKIM; correo de prueba recibido
- [ ] Odoo conectado y sincronizado; rutina diaria programada
- [ ] Datos de Scanntech de cada país y correos de copia completados
- [ ] Textos del término revisados por el área legal (BR y ES)
- [ ] Revisión de Seguridad / pentest concluida (alcance en SEGURIDAD.md)
- [ ] Un término completo firmado en producción, con el PDF recibido y verificado en `/validar`

## 10. Pendientes de negocio

| Ítem | Responsable |
|---|---|
| Clave de API de Odoo y fuentes de industrias/distribuidores de los 6 países además de Brasil | Odoo / Comercial |
| Cuenta de correo de envío | TI |
| Certificado e-CNPJ A1 (opcional, para el sello digital) | Legal / Finanzas |
| Revisión de los textos del término y de la política de retención (LGPD y leyes locales) | Legal |

## 11. Verificaciones realizadas en esta versión

| Verificación | Resultado |
|---|---|
| TypeScript (`npm run typecheck`) | Sin errores |
| Pruebas automatizadas (`npm test`) | 15/15 |
| `npm audit --omit=dev` | 0 vulnerabilidades |
| Análisis estático de seguridad (CodeQL) y actualizaciones automáticas de dependencias | Activos |
| De punta a punta: completar, confirmar el código, firmar, recibir el PDF, validar, exportar CSV | OK |
| Panel: reenvío, revocación, Lector bloqueado en pantallas de administrador, dominio externo rechazado | OK |
| API: clave, filtro por país, clave revocada, PDF con hash verificado, webhook firmado | OK |
| CSP: ninguna violación en las páginas | OK |
| Aplicación corriendo con `termos_app` (sin ser dueño de las tablas); intento de desactivar los triggers rechazado | OK |
