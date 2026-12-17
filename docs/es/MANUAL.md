# Manual de uso: Términos de Autorización Scanntech

Este manual explica cómo usar el sistema en el día a día. La parte técnica (instalación y seguridad) está en [ENTREGA.md](ENTREGA.md) y [SEGURIDAD.md](SEGURIDAD.md).

> El panel interno está en portugués. Los nombres de pantallas y botones aparecen **en negrita, tal como se ven en el sistema**, con su significado en español cuando hace falta.

El sistema tiene tres partes:

| Parte | Dirección | Quién la usa |
|---|---|---|
| Formulario del comercio | `/br`, `/mx`, `/co`, `/uy`, `/ar`, `/pe`, `/cl` | El comercio, sin login |
| Verificar autenticidad | `/validar` | Cualquier persona que recibió un PDF |
| Panel interno | `/admin` | Equipo Scanntech, con login SSO |

---

## Parte 1: Formulario del comercio

Cada país tiene su enlace. El país viene de la dirección y no se puede cambiar en la página. Brasil usa portugués; los demás países, español.

Envíe al comercio el enlace de su país. La lista completa está en el panel, en **Links dos formulários**.

### Paso 1: Datos

1. **Datos del comercio:** razón social, documento (CNPJ, RUT, RFC, NIT, CUIT o RUC, según el país) y ciudad. El sistema verifica el dígito verificador del documento.
2. **¿Compartir datos de inventario?** Los datos de ventas siempre se comparten; los de inventario, solo si el comercio marca "Sí".
3. **Quién puede ver los datos:** en **Distribuidor(es)** e **Industria(s)**, escriba al menos 2 letras del nombre o el documento y elija de la lista. La lista viene de Odoo. Si la empresa no aparece, use "No la encuentro en la lista: agregar manualmente". Hay que elegir al menos una industria o un distribuidor.
4. **Responsable del comercio (quien firma):** nombre completo, documento, correo, cargo y teléfono (opcional). Marque "Declaro que tengo facultades para firmar en nombre de este comercio".
5. Haga clic en **Continuar**.

### Paso 2: Revisión

1. El texto completo aparece con los datos ya completados. Es exactamente ese texto el que se firma.
2. Marque las dos confirmaciones: la aceptación del documento y la de conocimiento sobre el uso de los datos personales.
3. Opcional: permitir registrar la ubicación del dispositivo (refuerza la prueba de la firma).
4. Haga clic en **Enviar código de confirmación**.

### Paso 3: Firma

1. El responsable recibe por correo un código de 6 dígitos, válido por 10 minutos.
2. Escribe el código y hace clic en **Firmar el documento**. Se permiten hasta 5 intentos. Si el código no llega, use **Reenviar código** (el botón se habilita tras unos segundos).
3. Listo: aparece "¡Documento firmado!", con el número del documento, el código de verificación (SHA-256) y el botón **Descargar PDF firmado**.

El PDF firmado se envía por correo a quien firmó y a los correos de copia de Scanntech de ese país.

Si el documento se completa y no se firma, vence después del plazo definido en **Configurações → Geral**.

---

## Parte 2: Verificar autenticidad (`/validar`)

Sirve para que cualquier persona confirme que un PDF es auténtico y no fue modificado.

1. Abra `/validar`.
2. Suba el archivo PDF **o** escriba el código de verificación (SHA-256) impreso en el documento.
3. Haga clic en **Verificar**.

| Resultado | Significado |
|---|---|
| Documento auténtico | El PDF lo generó este sistema y está intacto. Muestra quién firmó y cuándo |
| Atención: este documento fue revocado | El PDF es auténtico, pero el documento se canceló después |
| Documento no reconocido | El archivo no salió de este sistema o fue modificado (aunque sea un solo carácter) |

---

## Parte 3: Panel interno (`/admin`)

### Entrar

Abra `/admin` y entre con la cuenta Scanntech (SSO). Solo entra quien fue registrado en **Usuários** o está en la lista de administradores del servidor. Quien no tiene acceso ve "Acesso negado" (acceso denegado). La sesión dura 8 horas.

Hay dos perfiles:

| Perfil | Puede |
|---|---|
| **Leitor** (Lector) | Consultar documentos, descargar PDF, exportar CSV, reenviar el PDF, ver el log y la lista de empresas |
| **Administrador** | Todo lo del Lector, más: revocar documentos, sincronizar y editar la lista de empresas, configuraciones, textos del término, usuarios, API e integraciones |

El menú lateral tiene tres grupos: **Consulta**, **Administração** (solo administradores) y **Links públicos**.

### Termos (pantalla inicial: documentos)

- Arriba: total de **Assinados** (firmados), **Assinados neste mês** (firmados este mes), **Aguardando assinatura** (esperando firma) y **Revogados** (revocados).
- **Búsqueda:** por número, comercio, documento, firmante o industria.
- **Situação** (estado): Assinado (firmado), Revogado (revocado), Aguardando código (esperando código), Preenchido, não assinado (completado, sin firmar), Expirado (vencido).
- **Filtros:** país, inventario (sí/no) y período (De/Até = desde/hasta).
- **Exportar CSV:** descarga la lista con los filtros aplicados (se abre en Excel).
- Haga clic en una fila para abrir el documento.

### Detalle del documento

Muestra:

- **Varejo** (comercio), **Quem pode receber os dados** (industrias y distribuidores) y **Signatário** (firmante).
- **Texto que foi aceito** (texto aceptado), exactamente como lo vio el comercio.
- **Assinatura** (firma): fecha, confirmación por código, IP y navegador, ubicación (si se permitió), sello digital y los códigos de verificación.
- **Linha do tempo** (línea de tiempo): cada paso, del llenado a la firma.

Acciones:

- **Baixar PDF** (descargar PDF).
- **Reenviar o PDF por e-mail:** sin completar nada, va al firmante y a las copias del país. Se puede indicar otro correo.
- **Revogar este termo** (revocar, solo Administrador): úselo cuando el comercio pida la cancelación. El motivo es obligatorio. El documento sigue en el historial, marcado como revocado, y `/validar` pasa a avisar que fue revocado.

Un documento firmado nunca puede editarse ni borrarse.

### Log de auditoria

Registra todo: llenados, códigos enviados, firmas, consultas, descargas, exportaciones, cambios de configuración y lecturas por la API, con usuario, IP y navegador.

- Filtre por usuario y por tipo de evento.
- **Verificar integridade:** comprueba si algún registro fue modificado o eliminado. El resultado esperado es "Cadeia íntegra" (cadena íntegra), con la cantidad de eventos verificados.

### Indústrias e distribuidores

Es la lista que aparece en el formulario.

- Viene de Odoo y se actualiza automáticamente una vez por día. **Sincronizar agora** (Administrador) la actualiza en el momento.
- **Adicionar empresa** (Administrador): alta manual de empresas que todavía no están en Odoo.
- **Ocultar / Mostrar** (Administrador): saca o devuelve una empresa del formulario, sin borrarla.
- Filtros por país, tipo y estado.

### Configurações (Administrador)

| Pestaña | Contenido |
|---|---|
| **Integração Odoo** | Dirección, clave de acceso y filtros. **Testar conexão** (probar conexión) y **Sincronizar agora**. Muestra la última sincronización y cuántas empresas se importaron por país |
| **E-mail** | Cuenta que envía el código y el PDF. **Enviar teste** confirma que funciona |
| **Certificado digital** | Carga del certificado (.pfx o .p12) que sella los PDF. Sin él, los PDF siguen siendo válidos y verificables en `/validar`, solo que sin sello digital |
| **Países** | Para cada país: formulario activo o desactivado, datos de Scanntech que aparecen en el documento, contacto y correos que reciben copia de cada documento firmado (separados por coma) |
| **Geral** | Plazo, en días, para concluir la firma |

Las contraseñas y claves guardadas no vuelven a mostrarse. Para cambiarlas, pegue el valor nuevo.

### Textos do termo (Administrador)

Cada país tiene su texto, con versiones.

1. Elija el país.
2. Edite el título y el texto. La guía de formato muestra los campos automáticos (se completan con los datos del formulario).
3. **Salvar como nova versão** (guardar como nueva versión). Queda como "Não publicada" (no publicada). Si marca **Publicar já** antes de guardar, entra en vigor de inmediato.
4. **Publicar:** desde ese momento, los nuevos documentos usan esa versión.

Los documentos ya firmados mantienen el texto de la versión que se aceptó. La columna **Termos assinados** muestra cuántos usan cada versión.

### Usuários (Administrador)

- **Dar acesso** (dar acceso): indique el correo Scanntech y el perfil (Leitor o Administrador).
- Para cambiar el perfil, indique el mismo correo con el perfil nuevo.
- **Remover:** quita el acceso.
- Los administradores definidos en el servidor aparecen como "Permanente" y no pueden quitarse desde el panel.

### API e integrações (Administrador)

Para que otros sistemas, como Apps Scanntech, lean los documentos.

**Chaves de acesso (claves de acceso)**

1. Complete **Nome (quem vai usar)** (quién la va a usar), la validez y, si quiere, limite a ciertos países.
2. **Criar chave** (crear clave). La clave aparece **una sola vez**: cópiela y entréguela a quien va a integrar.
3. Para cortar el acceso, revoque la clave. Deja de funcionar al instante.

**Avisos automáticos (webhooks)**

El sistema avisa a otro sistema cuando un documento se firma o se revoca.

1. Indique la dirección (https), un nombre y los eventos.
2. **Criar aviso** (crear aviso). **Testar** envía un aviso de ejemplo.

La sección **Como usar (para quem vai integrar)** trae las direcciones de la API y el formato de los datos.

### Links dos formulários

Lista el enlace de cada país, con su estado (**No ar** = activo, **Desligado** = desactivado). Para activar o desactivar un país, use **Configurações → Países**.

---

## Preguntas frecuentes

**El código no llegó.** Revise la carpeta de spam y que el correo esté bien escrito. Use "Reenviar código". Si no llega nada, un administrador revisa **Configurações → E-mail → Enviar teste**.

**La empresa no aparece en la lista.** El comercio puede usar "No la encuentro en la lista: agregar manualmente". Para que aparezca las próximas veces, regístrela en Odoo (y sincronice) o use **Adicionar empresa**.

**El comercio quiere cancelar la autorización.** Abra el documento y use **Revogar este termo**, indicando el motivo.

**Necesito un documento nuevo para el mismo comercio** (por ejemplo, para incluir una industria). El comercio completa un documento nuevo con el enlace de su país. Si el anterior ya no vale, revóquelo.

**¿Cómo pruebo que un PDF es auténtico?** Súbalo en `/validar`. El panel también muestra, en cada documento, todos los registros de la firma y el historial en el log de auditoría.
