# ShareSummary

## Purpose

TODO: One paragraph describing what a `ShareSummary` represents in the rakoi domain (a publicly accessible, optionally expiring snapshot of a group's state, addressed by `slug`). What it is NOT (e.g., not a live view — it stores a snapshot).

## Field reference

TODO: Document each field of `ShareSummary`. For each: type, nullable?, mutability, where the constraint is enforced. Note that `snapshot` is a serialized JSON string.

## Invariants

TODO: Examples to consider:

- `slug` is unique across all active ShareSummaries.
- `expiresAt` if set is in the future at creation time.
- A `deactivatedAt` ShareSummary is not viewable regardless of `expiresAt`.
- Only group admins can create a ShareSummary (enforced in the use case).

For each, name the layer that enforces it.

## State transitions

TODO: Describe the lifecycle (`active -> deactivated`, plus expiry-driven inactivation). Name the use cases that perform each transition.

## Common queries

TODO: Examples to consider:

- Lookup by `slug` for the public share page.
- All active ShareSummaries created by a user.
- Increment `viewCount` on each public hit.

## Examples

TODO: One example of a valid ShareSummary payload (JSON, ISO string dates) and one example of an invalid state with the rule that catches it.
