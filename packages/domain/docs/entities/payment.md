# Payment

## Purpose

TODO: One paragraph describing what a Payment represents in the rakoi domain (a real-money transfer claim against a Settlement, possibly disputed). What it is NOT (e.g., not the Settlement itself; one Settlement can have multiple Payments).

## Field reference

TODO: Document each field of `Payment`. For each: type, nullable?, mutability, where the constraint is enforced.

## Invariants

TODO: Examples to consider:

- `amount` does not exceed the Settlement's `remainingAmount` at the time of submission.
- A confirmed Payment cannot be disputed (and vice versa) without an explicit transition.
- `submittedBy` is one of the two parties in the linked Settlement.

For each, name the layer that enforces it.

## State transitions

TODO: List the Payment status lifecycle (`pending -> confirmed | disputed`) and use cases for each transition. Note any reversibility rules.

## Common queries

TODO: Examples to consider:

- Pending Payments awaiting confirmation by current user.
- All Payments against a specific Settlement.
- Disputed Payments needing admin attention.

## Examples

TODO: One example of a valid Payment payload (JSON, ISO string dates) and one example of an invalid state with the rule that catches it.
