# Friendship

## Purpose

TODO: One paragraph describing what a Friendship represents in the rakoi domain (a directed-then-symmetric social link between two users used for invite suggestions and visibility). What it is NOT (e.g., not a chat permission).

## Field reference

TODO: Document each field of `Friendship`. For each: type, nullable?, mutability, where the constraint is enforced. Note that `requesterId` and `addresseeId` are directional until accepted.

## Invariants

TODO: Examples to consider:

- `requesterId` and `addresseeId` are different users.
- Only one Friendship row exists per ordered or unordered pair, depending on the chosen representation.
- `status` is one of the values in `FRIENDSHIP_STATUSES`.

For each, name the layer that enforces it.

## State transitions

TODO: List the lifecycle (`pending -> accepted | declined | blocked`) and use cases for each transition. Note any irreversibility (e.g., declined cannot be re-requested without a fresh row).

## Common queries

TODO: Examples to consider:

- Accepted friends of current user.
- Pending friend requests sent to current user.
- Blocked users to filter out of suggestions.

## Examples

TODO: One example of a valid Friendship payload per status (JSON, ISO string dates) and one example of an invalid state with the rule that catches it.
