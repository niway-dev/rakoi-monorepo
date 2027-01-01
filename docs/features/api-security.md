---
title: API security
description: Cross-site request protection, session cookie policy, user search limits, ownership checks, web security headers and safe redirects
lastVerified: 2026-12-29
paths:
  - apps/rakoi-api/src/middleware/csrf.ts
  - apps/rakoi-api/src/index.ts
  - packages/infra-auth/src/config/base-config.ts
  - packages/api-contract/src/friends.contract.ts
  - packages/infra-db/src/repositories/friendship.repository.ts
  - packages/application/src/recurring/recurring/toggle-recurring-config.ts
  - packages/application/src/settlements/create-settlement.ts
  - packages/domain/src/constants/invite-code.ts
  - apps/rakoi-web/src/server.ts
  - apps/rakoi-web/src/lib/security-headers.ts
  - apps/rakoi-web/public/_headers
  - apps/rakoi-web/src/lib/auth/safe-redirect.ts
---

## What it does

Another website cannot change data with a signed-in user's session. A signed-in user can find
another account only by typing its full email address, so accounts cannot be listed by browsing
partial names or addresses. A group admin or member cannot act on records of another group.
The web app cannot be framed by another page, and signing in never sends anyone to another site.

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
9. Turning a recurring config on or off requires the config to belong to the group, and a
   settlement requires both the debtor and the creditor to be members of the group.
10. Invite codes and share slugs come from `crypto.getRandomValues`.
11. The web Worker's entry (`src/server.ts`) adds the security headers to every response it
    returns, proxied API responses included. Static assets are served without the Worker and get
    the same list from `public/_headers`; a test fails if the two differ.
12. After sign-in or sign-up, the `redirect` search param is followed only through
    `safeRedirect`: a path on this site outside `/auth`, otherwise `/groups`.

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
- **Ownership is checked in the use case.** The caller's role in a group says nothing about an ID
  sent with the request. Members who left stay valid settlement parties, since they can still owe.
  _Rejected:_ rejecting members who left. _Reopen when:_ leaving a group requires settling first.
- **No mark-as-paid route.** It had no caller in `apps/`, so it was removed instead of hardened.
  _Rejected:_ keeping it with the added checks. _Reopen when:_ a client needs that flow.
- **No balance cap on a settlement without a currency.** Every amount input is capped at the
  32-bit column limit (2,147,483,647 minor units); a cap tied to a balance belongs to the path
  that knows the currency's balance. _Rejected:_ comparing against a balance that mixes
  currencies. _Reopen when:_ every settlement carries a currency.
- **Headers are set in a custom server entry.** It sees every response the Worker returns.
  _Rejected:_ Start request middleware, which sees a redirect before it is resolved and never sees
  some early responses. _Reopen when:_ Start gives middleware the final response.
- **CSP without `script-src` for now.** Start's inline hydration scripts and PostHog need a nonce
  design, which is the follow-up. _Rejected:_ `'unsafe-inline'`, which would look like protection
  without giving it. _Reopen when:_ the nonce design is done.
- **HSTS without `includeSubDomains` or `preload`.** Both commit hosts beyond this app and are
  slow to undo. _Rejected:_ preloading the apex. _Reopen when:_ every subdomain is HTTPS only.
- **Any path on this site is a valid redirect target.** The point is to keep the visitor on the
  site and off the auth pages. _Rejected:_ a list of allowed routes, which every new shareable page
  would have to join. _Reopen when:_ a page on this site acts on load.

## Gotchas

- Production `CORS_ORIGIN` holds only the apex domain. `www` and preview hosts work because of the
  forwarded headers, so a proxy that stops setting them gets 403 on every write from those hosts.
- Behind the Service Binding the request URL is `http://internal/...`; never read the public scheme
  or host from it.
- The parsed `.origin` of a custom scheme is the string `"null"`; check the protocol first.
- A new client or script that sends an `Origin` outside the rules above cannot write to the API.
- A header added to `SECURITY_HEADERS` must also be added to `public/_headers`.
- TanStack Start protects server functions against cross-site requests by default only from
  1.168 on, and only while there is no `src/start.ts`. A `src/start.ts` must register
  `createCsrfMiddleware` itself, filtered to server functions.
