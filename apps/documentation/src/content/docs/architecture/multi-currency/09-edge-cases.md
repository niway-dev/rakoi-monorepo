---
title: "Multi-moneda — 09 — Edge cases y reglas de negocio"
---

## Reglas

### R1 — Editar moneda de un gasto (D14)

- **Bloqueado** si existen settlements en esa moneda del grupo con fecha posterior al gasto (el balance ya fue "consumido" por pagos).
- Si no hay: permitido, con recálculo de splits en la moneda nueva (los montos numéricos NO se convierten — el usuario reingresa o confirma el monto, porque `1200` PEN ≠ `1200` JPY en valor).
- Error UI: _"Ya hay pagos registrados en JPY; crea un gasto nuevo o elimina primero los pagos."_ (código `CURRENCY_LOCKED_BY_SETTLEMENTS`, doc 07).

### R2 — Borrar gasto con settlements posteriores en su moneda

- **Permitido con warning** (`SETTLEMENTS_AFTER_EXPENSE`): el balance de esa moneda puede invertirse (deudor pasa a acreedor). El ledger lo absorbe de forma consistente; solo se avisa porque el resultado puede sorprender.

### R3 — Salida de miembro

- Requiere balance 0 **en todas las monedas** (doc 04). Mensaje enumera las pendientes.

### R4 — Borrar grupo

- Sin cambios (cascade actual cubre las columnas nuevas).

### R5 — Cambiar baseCurrency del grupo (D7)

- Siempre permitido. Solo afecta: default del picker + moneda del consolidado. Cero efecto en datos históricos. Copy en UI lo aclara.

### R6 — Moneda nueva en el enum

- PR con checklist (doc 02): código + exponente verificado ISO 4217 + cobertura del proveedor + tests de formatting.

### R7 — Rate inválido

- `positive()` en Zod (settlement) y al ingest del cron. Saltos >50% día a día en el fetch → descartar fila + log (protección contra respuestas corruptas).

### R8 — Montos

- Negativos prohibidos en `Expense` (reembolso = settlement o gasto invertido, como hoy). Permitidos en `LedgerEntry`.
- `Number.isSafeInteger` en parsing y bordes de API. Overflow real requeriría ~9×10^15 minor units: irreal, pero el check es gratis.

## Casos borde de comportamiento

| Caso                                                   | Comportamiento                                                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Grupo mono-moneda (todos los existentes)               | Idéntico a hoy: 1 sub-ledger, UI sin badges extra si solo hay 1 moneda activa (opcional: ocultar badge cuando `distinct(currencies) == 1`)  |
| Gasto en moneda X, luego todos los gastos X se borran  | Sub-ledger X desaparece de balances (filas 0 se omiten)                                                                                     |
| Consolidado sin rate para alguna moneda                | Esa moneda se omite del "≈" con nota; nunca falla el request                                                                                |
| Settlement cross con rate manual absurdo (typo: 100x)  | Se permite (el usuario firma), pero UI muestra el monto derivado prominente antes de confirmar — la confirmación explícita es la protección |
| Dos clientes offline crean settle sobre la misma deuda | Igual que hoy en mono-moneda: ambos entran al ledger, el balance puede quedar sobrepagado → visible como deuda invertida; sin lógica nueva  |
| Ida y vuelta de conversión (JPY→PEN→JPY)               | No es identidad por redondeo; esperado y documentado (doc 05). Cada conversión es transacción independiente firmada                         |
| Miembro offline (sin cuenta) en deuda cross            | Sin diferencia: el settlement lo registra quien administra, mismo flujo                                                                     |
| Finde/feriado sin rate del día                         | `forDate` con fallback al más reciente anterior; `rateDate` real visible (doc 06)                                                           |

## Fuera de alcance (explícito, doc 01)

- `Expense.pinnedRate` (rate congelado por gasto) — reservado, sin implementación.
- Neteo automático cross-currency — nunca.
- Rates intradía / arbitraje multi-fuente — overkill.
- Cripto — no.
- Multi-moneda dentro de un gasto — no (D2): son dos gastos.
