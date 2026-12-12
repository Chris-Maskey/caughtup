# 2. Convex Auth for sign-in, with Google and passkeys

Date: 2026-12-12. Status: accepted.

## Context

Before going live, each user needs their own creators and feed. The app runs on Convex. The two candidates were Convex Auth (`@convex-dev/auth` 2.x) and Better Auth through its Convex component. Creators, sources and posts stay shared, because a feed is fetched once for all its followers (ADR 1).

## Decision

- Use Convex Auth 2.x. The Convex docs recommend it for new Convex apps. It runs inside the deployment as components, with no outside auth service, and the deployment signs its own tokens, so there is no signing key to make or rotate. Better Auth targets relational databases, and the Convex Auth docs list integration points that do not fit Convex well.
- Offer two methods: Google OAuth, and username plus passkey. The passkey flow is identifier-first: one username field creates an account for a new username and asks for the passkey of an existing one. The browser also offers saved passkeys in that field.
- Keep a `users` table in the app's schema. Convex Auth creates one row for each account through `convex/users.ts:createUser`. A Google account stores its name and email there. A passkey account's username stays in the username component, which owns it.
- Key `subscriptions.userId` to `v.id("users")`. Every public function that reads or writes follows resolves the caller with `getAuthUserId`. Signed out, queries return empty results and mutations and actions throw a `ConvexError`.
- Removing a creator unsubscribes the caller only. When the last subscription goes, a scheduled purge deletes the creator's posts in batches, then its sources and the creator. The purge stops if someone follows the creator again before it runs.

## Consequences

- Passkeys are bound to `RP_ID` for good. Production must set `RP_ID` and `SITE_URL` before the first user signs up, or those passkeys never work on the real domain.
- `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET` are required deployment variables. A deployment without them refuses to push and names both. Local development sets placeholders, so Google sign-in starts but Google rejects the client.
- Convex Auth cannot do SAML SSO or SCIM. If the app ever needs them, move to a provider that can.
- Accounts are not linked: one person who signs in with Google and with a passkey has two accounts with separate follows.
