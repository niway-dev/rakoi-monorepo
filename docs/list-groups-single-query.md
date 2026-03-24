# listGroups: Single Query Optimization (Option B)

Current implementation (Option A) uses ~7 batch queries with constant count regardless of group count.
This doc describes the next optimization: collapsing everything into a single SQL query.

## Goal

Replace the 7 batch queries with 1 query using subqueries or lateral joins.

## Approach: Single query with subqueries

```sql
SELECT
  g.id,
  g.name,
  g.description,
  g.currency_code,
  g.category,
  g.pinned_at,
  g.important_at,
  g.archived_at,
  -- member count
  (
    SELECT count(*)::int
    FROM rakoi_group_member gm
    WHERE gm.group_id = g.id AND gm.left_at IS NULL
  ) AS member_count,
  -- total expenses
  (
    SELECT COALESCE(sum(e.amount), 0)::int
    FROM rakoi_expense e
    WHERE e.group_id = g.id AND e.deleted_at IS NULL
  ) AS total_expenses,
  -- user balance (paid - owed + sent - received)
  (
    SELECT COALESCE(sum(ep.amount), 0)::int
    FROM rakoi_expense_payer ep
    JOIN rakoi_expense e ON ep.expense_id = e.id
    WHERE e.group_id = g.id AND e.deleted_at IS NULL AND ep.member_id = m.id
  ) - (
    SELECT COALESCE(sum(es.amount), 0)::int
    FROM rakoi_expense_split es
    JOIN rakoi_expense e ON es.expense_id = e.id
    WHERE e.group_id = g.id AND e.deleted_at IS NULL AND es.member_id = m.id
  ) + (
    SELECT COALESCE(sum(p.amount), 0)::int
    FROM rakoi_payment p
    JOIN rakoi_settlement s ON p.settlement_id = s.id
    WHERE s.group_id = g.id AND s.deleted_at IS NULL AND p.status = 'confirmed' AND s.debtor_id = m.id
  ) - (
    SELECT COALESCE(sum(p.amount), 0)::int
    FROM rakoi_payment p
    JOIN rakoi_settlement s ON p.settlement_id = s.id
    WHERE s.group_id = g.id AND s.deleted_at IS NULL AND p.status = 'confirmed' AND s.creditor_id = m.id
  ) AS user_balance
FROM rakoi_group g
JOIN rakoi_group_member m ON m.group_id = g.id AND m.user_id = $1 AND m.left_at IS NULL
ORDER BY g.pinned_at DESC NULLS LAST, g.created_at DESC;
```

Member previews would need a separate query or a lateral join:

```sql
-- Alternative: use LATERAL to get top 3 members per group
SELECT g.*, previews.*
FROM rakoi_group g
JOIN rakoi_group_member m ON m.group_id = g.id AND m.user_id = $1 AND m.left_at IS NULL
LEFT JOIN LATERAL (
  SELECT json_agg(json_build_object(
    'memberId', gm.id,
    'displayName', gm.display_name
  )) AS member_previews
  FROM (
    SELECT id, display_name
    FROM rakoi_group_member gm
    WHERE gm.group_id = g.id AND gm.left_at IS NULL
    LIMIT 3
  ) gm
) previews ON TRUE;
```

## Trade-offs

- **Pro**: 1 round-trip to DB instead of 7. Minimum latency.
- **Pro**: DB optimizer can plan the entire query together.
- **Con**: Complex SQL, harder to maintain.
- **Con**: Cannot use Drizzle ORM query builder easily — likely needs `sql.raw()` or a raw query.
- **Con**: Harder to test individual parts in isolation.

## When to migrate

- When query latency is still too high after Option A
- When the number of groups per user grows significantly
- When the app needs sub-200ms response times for this endpoint
