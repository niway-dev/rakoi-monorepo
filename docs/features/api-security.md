---
title: API security
description: Cross-site request protection, session cookie policy and user search limits
lastVerified: 2026-12-28
paths:
  - apps/rakoi-api/src/middleware/csrf.ts
  - apps/rakoi-api/src/index.ts
  - packages/infra-auth/src/config/base-config.ts
  - packages/api-contract/src/friends.contract.ts
  - packages/infra-db/src/repositories/friendship.repository.ts
---

## What it does

Another website cannot change data with a signed-in user's session. A signed-in user can find
another account only by typing its full email address, so accounts cannot be listed by browsing
partial names or addresses.

## How it works

1. `/api/v1/*` checks every method except GET, HEAD and OPTIONS before any handler runs.
2. With an `Origin` header, it must be the request's own origin, an entry of `CORS_ORIGIN`, or an
   app scheme (`mobile:`, `exp:`). Web origins are compared as whole parsed origins.
3. The own origin comes from `x-forwarded-proto` and `x-forwarded-host`, which the web Worker
   proxy sets; without a forwarded host it comes from the request URL.
4. Without `Origin`, the request passes unless `Sec-Fetch-Site` says it is not `same-origin`.
5. A rejected request gets 403 with `{ data: null, error: { message: "Forbidden" } }`.
6. `/api/auth/*` is left to Better Auth, which checks origins itself.
7. Session cookies are `SameSite=Lax`, `Secure` and `HttpOnly`.
8. `GET /users/search` accepts only a well-formed email, matches it whole and ignoring case, and
   returns at most one user, never the caller.

## Decisions

- **Own Origin middleware.** The mobile app and server-side rendering send no `Origin`, and they
  have to keep working without a new release. _Rejected:_ `hono/csrf` (checks only form content
  types and rejects requests without `Origin`) and an oRPC required-header plugin (needs a mobile
  release). _Reopen when:_ the mobile app sends a fixed header.
- **`SameSite=Lax` as a second layer.** The web app is same-origin through the proxy and the
  mobile app sends the `Cookie` header itself. _Rejected:_ keeping `SameSite=None`. Cookies issued
  before the change stay `None` until reissued, so the Origin check is still required.
  _Reopen when:_ a cross-site web client appears.
- **Search matches the full email only.** Any partial match lets an account enumerate users.
  _Rejected:_ substring search on name and email, and a minimum query length. The cost is that
  friends cannot be found by name. _Reopen when:_ users can opt in to being discoverable.

## Gotchas

- Production `CORS_ORIGIN` holds only the apex domain. `www` and preview hosts work because of the
  forwarded headers, so a proxy that stops setting them gets 403 on every write from those hosts.
- Behind the Service Binding the request URL is `http://internal/...`; never read the public scheme
  or host from it.
- The parsed `.origin` of a custom scheme is the string `"null"`; check the protocol first.
- A new client or script that sends an `Origin` outside the rules above cannot write to the API.
