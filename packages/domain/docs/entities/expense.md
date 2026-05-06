# Expense

## Purpose

TODO: One paragraph describing what an Expense represents in the rakoi domain (a payment one or more group members made on behalf of others, to be split). What it is NOT (e.g., not a settlement transfer between members; settlements are a separate entity).

## Field reference

TODO: Document each field of `Expense` and the related payer/split sub-records. For each: type, nullable?, mutability, where the constraint is enforced.

## Invariants

TODO: Examples to consider:

- Sum of payer amounts equals total expense amount.
- Sum of split amounts equals total expense amount.
- All payers and splits reference active members of the same group.
- Currency matches the group's currency.

For each, name the layer that enforces it.

## State transitions

TODO: Describe whether expenses are mutable. If editable, list which fields can change post-creation, and via which use cases. If soft-deletable, describe the `deletedAt` flow.

## Common queries

TODO: Examples to consider:

- All expenses in a group ordered by date.
- Expenses involving a specific member as payer or owe-r.
- Recent expenses for the activity feed.

## Examples

TODO: One example of a valid Expense payload (with payers and splits, JSON, ISO string dates) and one example of an invalid state with the rule that catches it.
