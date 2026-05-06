# Notification

## Purpose

TODO: One paragraph describing what a Notification represents in the rakoi domain (an in-app message to a user about a domain event). What it is NOT (e.g., not a push or email channel — those are delivery transports).

## Field reference

TODO: Document each field of `Notification`. For each: type, nullable?, mutability, where the constraint is enforced. Note that `data` is a serialized JSON string and the `type` constants drive consumer interpretation.

## Invariants

TODO: Examples to consider:

- `userId` references a real user.
- `type` is one of the values in `NOTIFICATION_TYPES`.
- Once `isRead` is true, it does not flip back to false.

For each, name the layer that enforces it.

## State transitions

TODO: Describe the unread to read transition and the use case that performs it. Note bulk mark-as-read flows.

## Common queries

TODO: Examples to consider:

- Unread notifications for current user, newest first, limit 5.
- Total unread count for the bell badge.
- All notifications of a specific type for analytics.

## Examples

TODO: One example of a valid Notification payload per major `type` (JSON, ISO string dates).
