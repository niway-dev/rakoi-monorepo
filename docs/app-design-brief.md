# Rakoi — Brief de diseño

> Documento de contexto para rediseñar la app. Resume qué es Rakoi, su lógica
> de negocio, los flujos principales y todas las pantallas actuales con sus
> acciones y datos. Pensado para entregarle a un diseñador (humano o IA) que
> no conoce el código.

---

## 1. La idea central

**Rakoi es una app para repartir y cobrar gastos en grupo.** Cubre el caso
clásico (viaje, departamento compartido, salida con amigos, gasto recurrente
del hogar) y el ciclo completo: registrar gastos, calcular quién le debe a
quién, simplificar las deudas y confirmar los pagos.

Comparable a Splitwise, pero con tres decisiones que la diferencian:

1. **Sirve para gente que no usa la app.** Un grupo se puede armar incluyendo
   miembros "offline" (placeholders): personas reales que el creador agrega
   solo con su nombre. Esos placeholders participan en los splits y acumulan
   deuda como cualquier otro miembro. Luego, si esa persona quiere, recibe un
   link personal y reclama el placeholder con su cuenta — toda la historia se
   fusiona en su membresía. Esto evita la fricción típica de "instalá la app
   primero" cuando alguien solo quiere saber qué debe.

2. **Está pensada para Perú / LatAm.** Moneda en soles (PEN), montos
   guardados en céntimos como enteros. Los métodos de pago listados son
   **Yape, Plin, Efectivo, Transferencia, Otro**. Las plantillas de
   recordatorio están en español y se mandan por **WhatsApp** o como
   notificación dentro de la app.

3. **Tiene una vista pública del grupo.** Cualquier grupo puede generar un
   link `/s/{slug}` que muestra un resumen de solo lectura: quién pagó cuánto,
   quién le debe a quién, lista de miembros. Se puede compartir por WhatsApp
   sin obligar a la otra persona a registrarse, y desde ahí se invita a pedir
   acceso o crear cuenta.

### Audiencia

- Grupos de amigos, parejas, departamentos compartidos.
- Adultos jóvenes peruanos / LatAm que ya usan Yape/Plin como medio de pago
  habitual.
- Casos típicos: viaje, mes en un alquiler compartido, gastos recurrentes
  (Netflix, internet), salidas regulares, organización de cumpleaños/eventos.

### Promesa

> "Que nadie se olvide quién le debe a quién, sin obligar a todo el grupo a
> instalar nada."

---

## 2. Glosario del dominio

Términos que aparecen una y otra vez. Importante mantener la consistencia
visual con estos conceptos:

| Término                            | Qué es                                                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Group**                          | Espacio compartido (viaje, casa, evento). Tiene nombre, descripción opcional, moneda, modo de privacidad, código de invitación, miembros.                                       |
| **Member (registrado)**            | Usuario con cuenta que aceptó unirse. Tiene email y nombre.                                                                                                                     |
| **Member (offline / placeholder)** | Persona real, sin cuenta. Solo nombre. Participa en gastos pero no puede ver la app. Tiene un _invite token_ personal.                                                          |
| **Admin**                          | Rol con permisos de gestión (editar grupo, agregar/expulsar miembros, hacer merges). El creador del grupo es admin por defecto.                                                 |
| **Expense**                        | Gasto registrado: descripción, monto, fecha, uno o más payers, un split entre miembros.                                                                                         |
| **Payer**                          | Quién pagó el gasto. Puede haber varios y cada uno con su monto.                                                                                                                |
| **Split**                          | Cómo se reparte el gasto entre los miembros. Tres modos: equal (a partes iguales), by amount (monto exacto por persona), shared + extras (base equitativa + extras opcionales). |
| **Settlement**                     | Deuda neta entre dos miembros, calculada al simplificar todos los splits. "Cristian le debe S/35 a Allison."                                                                    |
| **Payment**                        | Pago concreto que un deudor declara haber hecho contra un settlement (con monto, método, nota). Queda _pending_ hasta que el acreedor lo confirma.                              |
| **Confirm / Dispute**              | El acreedor confirma un payment (queda settled) o lo disputa (con razón).                                                                                                       |
| **Claim**                          | Acción de reclamar un placeholder offline para vincularlo a tu cuenta. Si ya eras miembro del grupo, hace _merge_.                                                              |
| **Merge**                          | Fusión de dos memberships del mismo grupo en una sola. Mueve splits, payers, settlements, payments y configs recurrentes; borra el "loser".                                     |
| **Recurring config**               | Plantilla que genera gastos automáticos según una frecuencia (semanal/quincenal/mensual/anual). Útil para suscripciones y servicios.                                            |
| **Billing period**                 | Una instancia generada de un recurring config (= un expense creado por la regla).                                                                                               |
| **Share link**                     | URL pública de solo lectura del grupo (`/s/{slug}`).                                                                                                                            |
| **Privacy mode**                   | `open` (todos los miembros ven todo) o `private` (cada uno solo ve sus propios datos).                                                                                          |
| **Collection**                     | Vista del lado del acreedor: dinero que te deben en cualquier grupo, agrupado para cobrar.                                                                                      |

---

## 3. Flujos principales

Narrativas, no pantallas. Cada flujo cruza varias pantallas; las pantallas
están detalladas en la sección 4.

### A. Onboarding y primer grupo

1. Usuario nuevo aterriza en `/` (landing) → click **Sign up** → `/auth/signup`.
2. Crea cuenta (email + password) → redirige a `/groups`.
3. Lista vacía con CTA grande **Create group**.
4. Click → modal pide nombre + descripción opcional → crea el grupo.
5. Aterriza en `/groups/{groupId}` con balance en cero, sin gastos, con un
   botón visible para agregar el primero.

### B. Crear grupo → invitar → unirse

1. En `/groups/{groupId}` el dueño abre el drawer de **Settings** (icono ⚙ en
   el header).
2. En el drawer ve la sección **Invite link (join with account)** con un
   código de 8 caracteres (`/join/{code}`). Lo copia o lo manda por WhatsApp.
3. Otra persona abre el link → si no tiene cuenta, se le pide crear una
   primero; si la tiene, ve `/join/{code}` con un preview del grupo.
4. Click **Join Group** → entra al grupo → redirige a `/groups/{groupId}`.
   - Si el grupo es **private**, el join entra como _join request_ y necesita
     aprobación del admin (sección "Pending Requests" en el drawer).

3a. **Vía placeholder.** El admin también puede crear miembros offline desde
el drawer (sección **Add People**, "Add by name (no account needed)"). Para
cada placeholder se genera un _invite token_ personal: se manda por
WhatsApp con el icono de link 🔗 al lado del miembro. La persona abre
`/claim/{token}` y reclama el placeholder con su cuenta.

3b. **Public share.** Alternativa al invite: el admin genera un share link
desde el drawer (sección Share) y lo manda. Quien lo abra ve `/s/{slug}`,
un resumen sin detalles. Desde ahí puede pedir join (si está logueado) o
crear cuenta.

### C. Agregar gasto → ver deuda

1. En `/groups/{groupId}` click **Add something I paid for** (o el FAB +).
2. Va a `/groups/{groupId}/expenses/new` (formulario).
3. Llena descripción, monto, selecciona quién pagó (default: solo yo) y elige
   cómo se reparte:
   - **Equal**: marca con check a quiénes incluye.
   - **By amount**: ingresa monto exacto por miembro.
   - **Shared + extras**: monto base equitativo + montos extra opcionales por
     persona (caso típico: "todos pagamos la pizza, pero yo pedí cerveza
     aparte").
4. Si necesita agregar a alguien que falta, abre el drawer de members desde
   el formulario sin perder el progreso.
5. Click **Save Expense** → mutación → vuelve al grupo. La sección **Who owes
   who?** se actualiza con los settlements ya simplificados (algoritmo
   reduce las deudas a la cantidad mínima de transferencias entre pares).

### D. Saldar una deuda

Dos perspectivas: el deudor paga, el acreedor confirma.

**Como deudor:**

1. En `/groups/{groupId}` ve un settlement card con "You need to pay Allison
   S/35" → click **Pay**.
2. Modal pide monto (puede ser parcial), método de pago (Yape/Plin/Cash/
   Transfer/Other) y nota opcional.
3. Confirma → el settlement queda en estado **Pending confirmation** y se le
   muestra al acreedor.

**Como acreedor:**

1. En `/groups/{groupId}`, sección **Pending Confirmations** arriba de
   settlements, ve la card del pago.
2. Si el pago se hizo → **Confirm** → settlement queda _settled_.
3. Si no → **Dispute** con razón opcional → vuelve a aparecer la deuda.

**Recordatorios.** Desde el settlement card o desde `/collections`, el
acreedor puede mandar **Remind** (notificación in-app) o **WhatsApp** (mensaje
prearmado).

### E. Reclamar un placeholder offline (el flujo nuevo de esta sesión)

Caso: yo me uno a un grupo como "Cristian (cuenta)" pero ya existe un
placeholder "Cristian (offline)" con S/35 de deuda acumulada.

1. Abro el drawer de Settings del grupo.
2. Al lado del miembro offline veo un botón **Claim**.
3. Click → modal con preview: "ya estás en _Gastos_ como Cristian. Confirmar
   va a fusionar 'Cristian' (offline) en tu membresía actual."
4. Resumen de qué se mueve: X expense splits, Y settlements, Z payments, W
   recurring configs, conflictos auto-resueltos, settlements self-ref que se
   borrarán.
5. Click **Claim & merge** → corre en transacción → cierra modal → el grupo
   muestra el balance consolidado y la fila offline desaparece.

Este flujo también funciona desde `/claim/{token}` (link directo) — útil si
el admin te mandó el link por WhatsApp antes de que entres al grupo.

### F. Recurring (suscripciones compartidas)

1. En `/groups/{groupId}/recurring` (link "Recurring payments" en el drawer).
2. Admin click **Add** → form: nombre, monto, frecuencia
   (Weekly/Biweekly/Monthly/Yearly), día de cobro (1-28), payer, modo de
   split (equal/custom), fecha de inicio.
3. Crea config → aparece en la lista con badge **Active**.
4. Cada periodo se genera automáticamente como un expense en el grupo. El
   admin puede:
   - Pausar/reanudar (toggle)
   - **Generate Now** (forzar uno manualmente)

### G. Cobrar (collections)

1. En `/collections`, vista global de todo lo que me deben en cualquier
   grupo, agrupado por grupo.
2. Por cada deudor: nombre, monto, badge offline si aplica.
3. Acciones:
   - **Remind**: notificación in-app (solo a registrados).
   - **WhatsApp**: abre WhatsApp con mensaje prellenado en español.
   - **Mark as paid**: dropdown con los 5 métodos de pago → registra el pago
     desde el lado acreedor (útil cuando el deudor no usa la app).

---

## 4. Catálogo de pantallas

Una entrada por ruta. Cada una con propósito, acciones principales, qué
datos muestra y a dónde navega. Componentes compartidos importantes están en
la sección 5.

### Públicas

#### `/` — Landing

- **Propósito**: marketing + redirección.
- **Si no hay sesión**: hero con CTA **Get Started** / **Sign In**, grid de
  features (Groups, Expense Tracking, Simplified Debts, Settlements,
  Multi-Currency, Invite Links), bloque sobre el origen del nombre (quechua).
- **Si hay sesión**: redirige a `/groups`.

#### `/auth/signup` y `/auth/login`

- **Propósito**: registro / inicio de sesión con email + password.
- **Acciones**: submit form, link a la otra pantalla.
- **Navegación**: → `/groups` (o `?redirect=` si viene de un link).

#### `/s/{slug}` — Resumen público de un grupo

- **Propósito**: vista de solo lectura compartible.
- **Muestra**: nombre del grupo, miembros con avatares, "Who owes who?"
  simplificado, total gastado, contador de visitas, timestamp.
- **CTAs según viewer**:
  - Anónimo: "See details requires an account" → upsell de signup.
  - Logueado pero no-miembro: **Ask to join** → manda join request.
  - Logueado con request pendiente: **Cancel request**.
  - Miembro: **View group** → `/groups/{groupId}`.

### Autenticadas (todas bajo `/_authenticated`)

#### `/groups` — Mis grupos

- **Propósito**: dashboard inicial; lista todos los grupos donde participas.
- **Header**: título + botones **Create group** y **Join group**.
- **Filtro**: chips _All / Important / Archived_ con contadores.
- **Sección Favorites**: carrusel horizontal con grupos pinneados.
- **Lista principal**: cards con
  - Emoji de categoría (travel, home, food, beach, grocery, other) + color
  - Nombre + descripción + member count
  - Avatares de miembros (stack)
  - Indicador de balance: **OWED TO YOU** (verde) / **YOU OWE** (rojo) /
    _Settled_ (neutro).
- **Estado vacío**: mensaje + CTAs de Create / Join.
- **Modales**:
  - **Create group**: nombre + descripción.
  - **Join group**: input de invite code (autoformat a uppercase).

#### `/groups/{groupId}` — Dashboard del grupo

**La pantalla más importante de la app.**

- **Header**: back arrow → `/groups`, nombre del grupo, badge de members,
  badge de privacy si es private.
- **Stat strip** (2 cards compactas): _Total spent_, _Your part_ (con color
  positivo/negativo).
- **CTA principal**: **Add something I paid for** → `/expenses/new`.
- **Botones secundarios**: **Details** (abre DetailsDrawer), **Recurring**
  (→ `/recurring`), **Settings** (abre MembersDrawer).
- **Sección Pending Confirmations** (si soy creditor de algún pago pendiente):
  cards de PendingPaymentCard con Confirm / Dispute.
- **Sección Who owes who?**: lista de SettlementCards (deudas simplificadas,
  ordenadas: las que me involucran primero, no settled antes que settled).
- **Sección Recent expenses**: rows con descripción, fecha, avatares de
  payers, monto. Click → `/expenses/{expenseId}/edit`.
- **Sección Accumulated debts**: vista alternativa de deudas históricas.
- **FAB**: "+" → `/expenses/new`.

#### `/groups/{groupId}/expenses/new` — Agregar gasto

- **Propósito**: crear un expense.
- **Componente**: `ExpenseForm` (compartido con edit).
- **Campos**:
  - Description (texto)
  - Amount (numérico, formato con comas)
  - Who paid? — checkboxes; si hay >1 payer, inputs de monto individual
  - Split mode selector: Equal / By amount / Shared + extras
  - Lista de miembros con UI por modo
  - Link **Add Member** → abre MembersDrawer sin perder progreso del form
- **Acciones**: **Save Expense** → mutación → toast → `/groups/{groupId}`.
- **Navegación**: back arrow → `/groups/{groupId}`.

#### `/groups/{groupId}/expenses/{expenseId}/edit` — Editar gasto

- **Propósito**: modificar o eliminar un expense.
- **Componente**: `ExpenseForm` (mismos campos, prepopulado).
- **Acción extra**: botón **Delete** (top-right) → modal de confirmación →
  `deleteExpense()`.
- **Acción principal**: **Update Expense**.
- **Navegación**: back arrow → `/groups/{groupId}`.

#### `/groups/{groupId}/recurring` — Recurring payments

- **Propósito**: configurar gastos automáticos del grupo.
- **Lista**: cards por config con nombre, monto, frecuencia, payer, número
  de participantes, badge de Active/Paused.
- **Acciones por config (admin)**: **Pause/Resume** (toggle), **Generate
  Now** (forzar la generación del periodo actual).
- **Form (admin, colapsable)**: nombre, monto, frecuencia, día de cobro,
  payer, split mode (equal/custom), start date.
- **Estado vacío**: mensaje contextual (admin vs no-admin).

#### `/join/{inviteCode}` — Unirse vía link

- **Propósito**: preview de un grupo y unirse.
- **Muestra**: emoji de categoría, nombre, descripción, member count.
- **Acciones**:
  - Si no soy miembro: **Join Group** → redirige al grupo.
  - Si ya soy miembro: link "You're already a member" → `/groups/{groupId}`.
  - Si código inválido/expirado: card de error con CTA a `/groups`.

#### `/claim/{token}` — Reclamar placeholder

- **Propósito**: vincular un placeholder offline a tu cuenta.
- **Dos variantes según si requiere merge**:
  1. **Sin merge** (no soy miembro del grupo): muestra "Link your account" y
     un solo CTA.
  2. **Con merge** (ya soy miembro): muestra "What will move" con counts
     (expense splits, payer records, settlements, payments, recurring
     configs, self-ref settlements a borrar) y CTA **Claim & merge**.
- **Navegación**: → `/groups/{groupId}` en éxito; **Cancel** → `/groups`.
- **Estado de error**: link inválido / ya usado.

#### `/friends` — Gestionar amistades

- **Propósito**: relaciones de amistad para auto-completar al agregar
  miembros.
- **Tres tabs**:
  - **Friends**: lista de amistades aceptadas (avatar, nombre, email).
  - **Search**: input → busca usuarios → "Add" envía request.
  - **Requests**: dos sub-secciones, recibidas (Accept/Reject) y enviadas
    (badge "Pending"); contador de no leídas en el tab.
- **Sin navegación a grupo**: feature satélite, no se entra a un grupo
  desde acá.

#### `/notifications` — Inbox

- **Propósito**: notificaciones unificadas.
- **Lista**: card por notificación con título, body opcional, time-ago, badge
  read/unread.
- **Acciones**: click marca como leída; **Mark all as read** si hay no leídas.
- **Estado vacío**: icono de campana con mensaje.

#### `/collections` — Cobranzas

- **Propósito**: dashboard del lado acreedor; todo lo que me deben en todos
  los grupos.
- **Estructura**: agrupado por grupo. Por collection: nombre del deudor,
  avatar, monto, badge **Offline** si aplica.
- **Acciones por card**:
  - **Remind**: notificación in-app (solo si es registrado).
  - **WhatsApp**: abre WhatsApp con mensaje prellenado.
  - **Mark as paid**: dropdown de método de pago (Yape/Plin/Cash/Transfer/
    Other) → registra el pago.

---

## 5. Componentes transversales

Componentes que viven en `apps/rakoi-web/src/components/` y se usan en
varias pantallas. Importantes para el rediseño porque agrupan mucha
funcionalidad.

### `MembersDrawer` — drawer derecho del grupo

Se abre con el botón **Settings** del header de `/groups/{groupId}`.
Contiene en una sola superficie:

1. **Members list** — avatar, nombre, badges (admin / offline), balance.
   - Botón **Claim** (en cada offline) → modal de claim.
   - Icono 🔗 → manda el link personal por WhatsApp.
   - Icono 🔄 → regenera el invite token.
   - Menú ⋮ (admin only) → Merge into… / Remove.
2. **Pending Join Requests** (admin only, si hay) — Approve/Reject.
3. **Add People**:
   - Add by name (offline placeholder).
   - Invite link (join with account) — código + Copy.
   - Texto guía sobre la diferencia entre invite link y claim link.
4. **Share** — link público; Copy link / WhatsApp / Update.
5. **Group Settings**:
   - **Privacy** — toggle Open/Private.
   - **Recurring payments** — link a `/recurring`.
6. **Invite settings** (admin, expandible) — max uses, expires, regenerate.

> **Punto débil identificado**: el drawer hace de Settings, gestión de
> miembros, invitación, share y configuración de recurring. Es la pantalla
> con más densidad de la app y candidata 1 a rediseño.

### `DetailsDrawer` — drawer inferior del grupo

Se abre con el botón **Details**. Muestra:

- **Expense breakdown**: lista cronológica de todos los gastos con monto,
  fecha, payer y desglose del split.
- **Member breakdown**: tabla con total pagado, total debido, balance neto
  por miembro.

### `SettlementCard`

Card que representa una deuda simplificada entre dos miembros. Es la unidad
visual más densa de la app después del drawer.

- **Mensaje en lenguaje natural**: "You need to pay Allison", "Allison owes
  you", etc. (substituye nombres por "You" cuando aplica).
- **Status badge**: Pending / Partial / Settled.
- **Monto**: remaining si no está settled, original si lo está.
- **Progress bar** para pagos parciales.
- **Acciones contextuales** (cuando soy parte y no está settled):
  - Como creditor: **Remind** + **WhatsApp**.
  - Como debtor o creditor: **Pay** / **Mark Paid** → modal con monto,
    método de pago, nota opcional.
- **Expand/collapse**: muestra historial de pagos (status, monto, método,
  fecha).

### `PendingPaymentCard`

Aparece en `/groups/{groupId}` cuando soy acreedor de un pago en estado
_pending_. Acciones: **Confirm** / **Dispute** (con razón opcional).

### `ExpenseForm`

Formulario reutilizado en `expenses/new` y `expenses/$expenseId/edit`. Lógica
de los tres modos de split. Permite abrir el MembersDrawer desde dentro para
agregar gente sin perder estado del form.

---

## 6. Convenciones del producto

Importantes para mantener el look & feel y el lenguaje:

- **Moneda**: PEN (soles), formato `S/123.45`. Internamente todo en céntimos
  (enteros).
- **Métodos de pago**: Yape, Plin, Efectivo, Transferencia, Otro. Yape y Plin
  son apps peruanas de pago instantáneo — son la opción default en la
  audiencia.
- **WhatsApp** es un canal de primera clase. Mensajes prellenados en español
  para invitar y para cobrar.
- **Soft deletes**: nada se borra "de verdad". Las salidas de miembros usan
  `left_at`, los settlements/payments tienen `deleted_at`. UI tiene que
  aceptar el concepto de "settled" e "inactive" sin esconder historia.
- **Roles**: `admin` (puede editar grupo, miembros, configs) vs `member`. El
  creador del grupo es admin por default.
- **Estados del miembro**: `registered` (con cuenta) o `offline`
  (placeholder). El offline se distingue con badge gold.
- **Estados del settlement**: pending, partial, settled, disputed.
- **Privacy mode**: `open` (todos ven todo) o `private` (cada uno solo lo
  suyo). Cambia qué muestra `/groups/{groupId}` y `/s/{slug}`.

---

## 7. Oportunidades de rediseño identificadas

Pistas para el diseñador. No son requerimientos — son cosas que en el código
y la UX actual se sienten apretadas o confusas y que valdría la pena
repensar:

1. **El drawer de Settings hace demasiado.** Son 6+ secciones distintas
   (members, requests, add people, share, privacy, recurring, invite
   settings) en una sola superficie. Un usuario que solo quiere copiar el
   invite link tiene que scrollear entre pagos recurrentes y modos de
   privacidad.

2. **El header del grupo tiene 4 acciones.** Add expense, Details, Recurring,
   Settings. Más el FAB. Confunde cuál es la acción principal. ¿Y si Details
   y Recurring vivieran dentro de Settings (o de un menú)?

3. **No hay búsqueda de gastos.** La lista de Recent expenses puede crecer
   bastante en grupos activos y no hay forma de filtrar.

4. **Las deudas se muestran en dos lugares**: "Who owes who?" (settlements
   simplificados) y "Accumulated debts" (vista histórica). Necesitan
   integrarse o explicarse mejor.

5. **El claim button funciona pero está poco descubrible.** Hoy convive con
   icono de WhatsApp y de regenerate; el rediseño podría hacer del claim un
   CTA primary cuando el viewer probablemente sea esa persona (matching por
   nombre, por ejemplo).

6. **`/collections` y `/groups/{groupId}` muestran información parcialmente
   redundante.** Las acciones de cobranza están duplicadas. Vale preguntarse
   si Collections debería ser un filtro/tab dentro del dashboard de grupos.

7. **`/friends` es satélite.** No se conecta directo con la creación de
   gastos ni con la invitación. ¿Qué rol cumple realmente?

8. **El public share (`/s/{slug}`) mezcla resumen + funnel de signup.** Es
   válido, pero puede crecer en una página de aterrizaje más fuerte para
   grupos virales (eventos, viajes con mucha gente).

9. **El expense form sirve los tres modos de split en la misma pantalla.**
   Es funcional pero denso. Vale rediseñar para que el modo elegido domine
   visualmente.

10. **Onboarding casi inexistente.** Después del signup, el usuario aterriza
    en una lista vacía. No hay tour, ni grupo demo, ni explicación de
    placeholders/claims (que es la feature diferencial).

---

## 8. Resumen para el handoff

Si el diseñador solo lee una cosa, que sea esto:

> Rakoi es un splitter de gastos en grupo orientado a Perú. Su feature
> diferencial son los **placeholders offline reclamables**: el grupo se
> arma sin requerir que todos tengan cuenta. La pantalla central es el
> dashboard del grupo (`/groups/{groupId}`); la pantalla más densa y con
> más oportunidad de rediseño es el **MembersDrawer** (Settings). El
> ciclo de cobranza pasa por **Yape/Plin/WhatsApp**, no por flujos de
> pago integrados.
