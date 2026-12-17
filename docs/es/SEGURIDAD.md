# Seguridad: Términos de Autorización Scanntech

Este documento es para el equipo de TI/Seguridad. Describe qué protege el sistema, qué ya está implementado en el código, los riesgos conocidos y lo que hay que hacer en la infraestructura antes de pasar a producción. La implementación paso a paso está en [ENTREGA.md](ENTREGA.md).

## Tecnología

| Capa | Elección | Por qué |
|---|---|---|
| Lenguaje | **TypeScript** (tipado estático) | Elimina clases enteras de errores en tiempo de compilación |
| Servidor/sitio | **Next.js 15 / React 19 / Node.js 22 LTS** | React escapa todo el texto por defecto (anti-XSS); las server actions tienen control de origen nativo |
| Base de datos | **PostgreSQL 16** vía **Prisma** | Consultas siempre parametrizadas (sin SQL injection); triggers en la base protegen el log |
| Validación | **zod** en toda entrada pública | Tamaño, formato y dígito verificador de cada campo |
| Login interno | **OpenID Connect (SSO Scanntech)** con PKCE + state | Sin contraseñas propias en el sistema |

La seguridad no viene del lenguaje en sí, sino de las prácticas descritas abajo. Este stack es maduro, muy usado y recibe correcciones rápidas.

## Qué protegemos

1. **Datos personales** (LGPD y leyes equivalentes): nombre, correo, documento y cargo de quien firma, además de los datos del comercio.
2. **Integridad de la prueba**: el término firmado, el PDF y el log no pueden modificarse sin que se detecte.
3. **Acceso al panel y a la API**: solo personas y sistemas autorizados de Scanntech.

## Controles implementados

### Prueba e integridad
- El texto aceptado se guarda exactamente como se mostró, con hash SHA-256.
- El PDF final puede sellarse con certificado ICP-Brasil (PAdES); su hash queda en el propio documento y en `/validar`.
- **Log encadenado**: cada evento guarda el hash del anterior. Cualquier modificación rompe la cadena, y el panel tiene un botón "Verificar integridade".
- **Triggers en PostgreSQL**: el log solo acepta inserciones (UPDATE/DELETE/TRUNCATE se rechazan), y un término firmado no puede modificarse ni borrarse, solo revocarse.

### Formulario público (sin login)
- Cada término tiene un token aleatorio de 256 bits; en la base solo queda su HMAC.
- La firma exige un código de 6 dígitos enviado por correo: se guarda como HMAC, vale 10 minutos y acepta como máximo 5 intentos.
- Límite de solicitudes por IP en todas las rutas públicas (tabla `LimiteRequisicao`).
- Los POST públicos solo aceptan llamadas del propio sitio (`Origin`/`Sec-Fetch-Site`, contra CSRF), con un cuerpo de hasta 64 KB (20 MB solo para subir el PDF en `/validar`).
- Toda entrada se valida con zod, incluido el dígito verificador de CPF/CNPJ/RUT/CUIT/RUC/NIT.

### Panel interno
- Login solo por SSO, restringido a los dominios de `ALLOWED_EMAIL_DOMAINS`. Los roles (Administrador/Lector) se definen en el panel.
- La sesión vence a las 8 horas. Las cookies son `HttpOnly`, `SameSite=Lax` y `Secure` en HTTPS.
- Cada consulta, exportación, descarga y cambio de configuración queda en el log con usuario, IP y navegador.
- Los secretos de configuración (clave de Odoo, contraseña SMTP, certificado) se guardan en la base cifrados con **AES-256-GCM**.

### API de lectura (`/api/v1`) y webhooks
- Claves de 256 bits. En la base solo queda el hash SHA-256, y el valor se muestra una sola vez, al crearla.
- Las claves pueden limitarse por país, tienen vencimiento y pueden revocarse al instante.
- La API es **solo lectura**: el middleware rechaza cualquier método que no sea GET.
- Límite de 120 solicitudes por minuto por clave. Tras 30 claves erróneas en 10 minutos, la IP queda bloqueada.
- Cada lectura va al log de auditoría.
- Los webhooks salen firmados con HMAC-SHA256 y marca de tiempo, solo hacia HTTPS e IP públicas (protección contra SSRF), sin seguir redirecciones.

### Navegador
- **Content-Security-Policy con nonce** en todas las páginas: solo se ejecutan scripts del propio sitio, nada de terceros.
- `frame-ancestors 'none'` y `X-Frame-Options: DENY`, contra clickjacking.
- HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` y `Cross-Origin-Resource-Policy`.
- Ningún CDN ni script externo: las fuentes y el logo los sirve el propio sitio.
- Se quitó el encabezado `X-Powered-By`, y las respuestas con datos personales llevan `Cache-Control: no-store`.

### Cadena de dependencias
- La integración continua ejecuta `npm audit` (falla con vulnerabilidad moderada o mayor), además de typecheck, pruebas y build.
- **CodeQL** (análisis estático de seguridad) corre en cada cambio y cada semana.
- Las actualizaciones de seguridad de dependencias se proponen automáticamente.
- `package-lock.json` versionado, y `npm ci` en el build.

## Datos personales tratados

| Dato | De quién | Dónde se guarda | Para qué |
|---|---|---|---|
| Nombre, documento (CPF/RUT/…), cargo, correo y teléfono | Quien firma por el comercio | Tabla `Termo` | Identificar al firmante |
| Razón social, documento, ciudad/estado | Comercio (persona jurídica) | Tabla `Termo` | Partes del término |
| IP, navegador, fecha/hora y, si la persona lo permite, ubicación | Quien firma | `Termo` y `EventoAuditoria` | Evidencia de la firma |
| PDF firmado (contiene los datos anteriores) | Quien firma | `Termo.pdfFinal` (en la base) | Comprobante |
| Correo y nombre de los usuarios internos | Equipo Scanntech | `Usuario` y log | Control de acceso |

No hay contraseñas de usuarios (el login es por SSO) ni datos de tarjetas. El código de confirmación nunca se guarda en texto: solo su HMAC. El sistema no usa cookies de terceros, analítica ni rastreo.

## Superficie de ataque

| Entrada | Protección |
|---|---|
| Formulario público `/{pais}` y `/api/publico/*` | Validación zod, límite por IP, control de origen, cuerpo ≤ 64 KB, token de 256 bits por término, código por correo (10 min, 5 intentos) |
| `/validar` | Solo confirma si un hash/código existe; no devuelve datos personales más allá de los impresos en el propio PDF |
| `/admin` y server actions | SSO OIDC (PKCE + state), dominio permitido, perfil por pantalla, control de origen nativo de Next.js |
| `/api/v1/*` | Clave de 256 bits (solo el hash en la base), alcance por país, vencimiento, solo GET, 120 sol./min por clave, bloqueo por IP tras fallos |
| `/api/cron/odoo-sync` | Secreto comparado en tiempo constante |
| Salidas: webhooks | Solo HTTPS hacia IP pública, sin redirecciones, firma HMAC |
| Salidas: Odoo y SMTP | Destinos configurados solo por un administrador; secretos cifrados en la base |

## Riesgos conocidos y recomendaciones

| Punto | Situación | Recomendación |
|---|---|---|
| La IP de evidencia sale de `X-Forwarded-For` | Correcto detrás de un proxy que reemplaza el encabezado | Configurar el proxy como en ENTREGA.md y no exponer el puerto 3000 |
| `APP_ENV=teste` en producción | Habilita login sin SSO | No definirla nunca; cuando está activa, todas las páginas muestran la franja "Ambiente de teste" |
| Biblioteca de login `next-auth` v5 | Versión beta (la v5 es la recomendada para Next.js 15) | Seguirla y actualizar a la versión estable cuando salga |
| Actualizaciones mayores pendientes (Next.js 16, Prisma 7) | Propuestas abiertas; no aplicadas porque cambian APIs | Planificar la actualización con prueba completa; las versiones actuales reciben correcciones de seguridad |
| Firma por código de correo | Prueba la posesión del correo, no la identidad civil | Para más fuerza: sello ICP-Brasil en el PDF (ya soportado) y, si el área legal lo exige, firma calificada |
| Límite de solicitudes guardado en PostgreSQL | Suficiente para un servidor; no reemplaza la protección contra DDoS | WAF/CDN delante |
| PDF guardados en la base | El backup contiene datos personales | Backup cifrado y con acceso restringido |
| Retención | No hay depuración automática | Definir el plazo con el área legal (LGPD y leyes locales) |

## Alcance sugerido para el pentest

1. Formulario público: enumeración de términos, reutilización/fuerza bruta del código, inyección en los campos (el texto va al PDF y a los correos), límite de solicitudes.
2. Control de acceso del panel: Lector intentando acciones de Administrador, acceso sin sesión a `/api/admin/*`, cambio de ID (IDOR) en términos y PDF.
3. API `/api/v1`: clave de un país leyendo otro país, clave revocada o vencida, métodos distintos de GET.
4. Webhooks: SSRF hacia direcciones internas.
5. Encabezados y CSP: XSS reflejado/almacenado en nombres de empresa, cargo y textos del término.
6. Integridad: intentar modificar el log o un término firmado con el usuario de la aplicación en la base.

## Lo que TI debe hacer (infraestructura)

- [ ] **No usar `APP_ENV=teste` en producción.** Ese modo habilita login sin SSO (cualquier correo del dominio permitido entra como admin) y muestra el código de verificación en pantalla. Sirve solo para homologación con datos ficticios; cuando está activo, las páginas muestran la franja "Ambiente de teste".
- [ ] Generar `APP_SECRET` y `AUTH_SECRET` largos y aleatorios (`openssl rand -base64 48`) y guardarlos en una bóveda de secretos. Cambiar `APP_SECRET` después obliga a volver a cargar las configuraciones secretas.
- [ ] Configurar el SSO (Entra ID/Google/Okta/Keycloak) con `AUTH_OIDC_*` y restringir `ALLOWED_EMAIL_DOMAINS`.
- [ ] HTTPS obligatorio (TLS 1.2+) con dominio propio (`APP_URL`).
- [ ] WAF / protección contra DDoS delante del sitio (Cloudflare, AWS WAF, etc.).
- [ ] PostgreSQL con TLS (`sslmode=require`), acceso solo desde la red de la aplicación, un usuario de la app **que no sea dueño de las tablas** (no debe poder quitar los triggers; ver ENTREGA.md, sección 3), backups diarios cifrados con prueba de restauración.
- [ ] Si es posible, replicar el log de auditoría a un almacenamiento inmutable (WORM) o SIEM.
- [ ] Definir `CRON_SECRET` para la sincronización con Odoo.
- [ ] Certificado ICP-Brasil (e-CNPJ A1) para el sello del PDF.
- [ ] Monitorear los eventos `codigo.invalido`, `api.consulta` fuera de lo normal y `webhook.falha`.
- [ ] Prueba de intrusión (pentest) antes de la puesta en producción, y revisión legal de los textos (BR y ES).
- [ ] Política de retención (LGPD): cuánto tiempo guardar los términos y el log.

## Cómo reportar una vulnerabilidad

No la publique. Envíela al equipo de seguridad de Scanntech con los pasos para reproducirla.
