# Group

## Purpose

TODO: One paragraph describing what a Group represents in the rakoi domain (a shared container for expenses among members), and what it explicitly is NOT (e.g., not a chat room, not a payment processor). Link to the relevant feature docs under `apps/documentation/src/content/docs/features/groups/`.

## Field reference

TODO: Document each field of `Group` (and the related `GroupMember`, `GroupInvite` as appropriate). For each: type, nullable?, mutability, where the constraint is enforced.

## Invariants

TODO: List the rules that must hold for any valid Group. Examples to consider:

- Every Group has at least one admin member at all times.
- Soft-deleted Groups (`deletedAt` set) cannot accept new expenses.
- Currency is fixed at creation and cannot change.

For each, name the layer that enforces it.

## State transitions

TODO: List Group lifecycle states (active / archived / soft-deleted) and transitions. Name the use cases.

## Common queries

TODO: Read patterns. Examples to consider:

- All groups a user belongs to.
- Groups pinned by the current user.
- Active membership for a (groupId, userId) pair.

## Examples

TODO: One example of a valid Group payload (JSON, dates as ISO strings) and one example of an invalid state with the rule that catches it.
