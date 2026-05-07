# Settlement

## Purpose

TODO: One paragraph describing what a Settlement represents in the rakoi domain (a debt one member owes another, tracked over time and reduced by Payments). What it is NOT (e.g., not the actual money transfer — that is a Payment).

## Field reference

TODO: Document each field of `Settlement`. For each: type, nullable?, mutability, where the constraint is enforced.

## Invariants

TODO: Examples to consider:

- `remainingAmount` is between 0 and `originalAmount` inclusive.
- Status transitions are unidirectional (`pending -> partial -> resolved`).
- Settlements only exist between two members of the same group.
- A settlement linked to a billing period inherits its scope from that period.

For each, name the layer that enforces it.

## State transitions

TODO: Describe the settlement lifecycle and the use cases that drive each transition. Note the relationship between Settlement status and Payment confirmations.

## Common queries

TODO: Examples to consider:

- Active (non-resolved) settlements for a group.
- Settlements where current user is debtor or creditor.
- Settlement history for a billing period.

## Examples

TODO: One example of a valid Settlement payload (JSON, ISO string dates) and one example of an invalid state with the rule that catches it.
