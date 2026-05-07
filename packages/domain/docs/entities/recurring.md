# RecurringConfig and BillingPeriod

## Purpose

TODO: One paragraph describing what a `RecurringConfig` represents (the schedule and split rule for an expense that repeats), and what a `BillingPeriod` represents (one materialized cycle of that schedule, eventually linked to a generated Expense). Explain why they are documented together.

## Field reference

TODO: Two tables, one for each entity. Document each field with type, nullable?, mutability, and the layer that enforces its constraint. Note that `customSplits` and `memberIds` are serialized JSON strings.

## Invariants

TODO: Examples to consider:

- `RecurringConfig.payerId` is an active member of the group at config creation.
- `billingDay` is a valid day for the chosen `frequency`.
- A `BillingPeriod` has `periodEnd` strictly after `periodStart`.
- A `BillingPeriod.expenseId` is null until the period is finalized.
- Two BillingPeriods for the same RecurringConfig do not overlap.

For each, name the layer that enforces it.

## State transitions

TODO: Describe the RecurringConfig active or inactive transitions, and the BillingPeriod status lifecycle (`pending -> generated -> closed`). Name the use cases.

## Common queries

TODO: Examples to consider:

- Active RecurringConfigs for a group.
- BillingPeriods due for materialization (cron job perspective).
- BillingPeriods linked to Expenses for the activity feed.

## Examples

TODO: One example each for a valid RecurringConfig and a valid BillingPeriod (JSON, ISO string dates), and one example of an invalid state with the rule that catches it.
