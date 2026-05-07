# Domain Entity Documentation

This folder is the canonical home for entity-level documentation in `@rakoi/domain`. Entities are documented as markdown files here, **not** implemented as classes. Domain rules (invariants, state transitions, common queries) are documented per file; runtime enforcement happens in application use cases via Effect and `Data.TaggedError`.

For the full strategy and rationale, see [Domain Modeling Strategy](../../../../apps/documentation/src/content/docs/architecture/domain-modeling-strategy.mdx) in the documentation site.

## Why markdown, not classes

- Team-shareable: a non-technical product person can read invariants in plain text.
- AI-navigable: agents read these files and produce code that respects the rules.
- Survives refactors: a field rename in the schema does not invalidate the conceptual rules.
- No serialization friction: entities ride the wire as JSON; class instances are not JSON.

The trade-off is that entity invariants are enforced at runtime in use cases plus documented here, instead of being enforced at compile time on entity construction. Acceptable because the contract layer + value object factories already enforce most invariants at boundaries, and Effect-based use cases enforce business rules in a typed way.

## Per-entity file template

Every entity file under this folder follows the same six-section structure. Use this template for new entities:

````markdown
# {EntityName}

## Purpose

One short paragraph: what this entity represents in the domain language, what it does NOT represent. Link to the relevant feature docs.

## Field reference

| Field | Type | Nullable? | Mutability | Constraint enforced by |
| ----- | ---- | --------- | ---------- | ---------------------- |
| `id` | `{EntityName}Id` (branded UUID) | No | Immutable | Contract Zod / DB PK |
| `createdAt` | `Date` (wire: ISO string) | No | Immutable | DB default |
| ... | ... | ... | ... | ... |

For each field: type, whether it can be null, whether it can change after creation, and which layer enforces its constraint (contract validation, value object factory, application use case, or DB constraint).

## Invariants

Bulleted list of rules that must hold for any valid instance. For each invariant, state which layer enforces it and link to the use case file when relevant.

- Invariant 1 description. Enforced by: `packages/application/src/{module}/{use-case}.ts`.
- Invariant 2 description. Enforced by: contract Zod schema in `packages/api-contract/src/{module}.contract.ts`.
- ...

## State transitions

If the entity has lifecycle states, list the states and the allowed transitions. Name the use cases that perform each transition.

- `pending -> active` via `activateX` use case
- `active -> archived` via `archiveX` use case
- `pending -> cancelled` via `cancelX` use case
- ...

If the entity has no lifecycle (immutable record), state that explicitly.

## Common queries

Read patterns that recur across the application. Useful for both developers and AI agents picking up the codebase.

- "All Xs for user U, ordered by ..." — `packages/infra-db/src/repositories/{repo}.ts` `findX` method.
- "Active Xs for group G" — ...
- ...

## Examples

Minimal example payload in JSON shape (matches what consumers see at the call site, with dates as ISO strings):

```json
{
  "id": "...",
  "createdAt": "2026-05-06T00:00:00.000Z",
  ...
}
````

One or two examples of broken state and the rule that catches it:

- `{ ... }` — rejected because: ...

```

## Files in this folder

One file per entity in `@rakoi/domain/types/entities.ts`. Current set:

- `group.md` — Group aggregate
- `expense.md` — Expense
- `settlement.md` — Settlement
- `payment.md` — Payment
- `notification.md` — Notification
- `friend.md` — Friendship
- `recurring.md` — RecurringConfig + BillingPeriod
- `share.md` — ShareSummary

Add a new file when a new entity is introduced in the domain types. Update this list at the same time.
```
