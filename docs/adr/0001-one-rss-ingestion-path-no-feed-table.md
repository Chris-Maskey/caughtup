# 1. One RSS ingestion path and no feed table

Date: 2026-12-11. Status: accepted.

## Context

v1 reads YouTube, Bluesky, Mastodon and blogs for free. Every one of them publishes RSS or Atom and links it from the profile page. The target is 10,000 users who follow 50 creators each.

## Decision

- All sources use one path: resolve the profile URL to its feed link, fetch it conditionally, parse it with a pure module (`convex/lib/feed.ts`), and upsert on `(sourceId, externalId)`. The platform only picks the badge, from a registry keyed by platform.
- A source is fetched once for all its followers. Sources are unique on the normalized feed URL.
- There is no feed table. A feed read takes the newest 30 posts of each followed creator, merges them and sorts by `publishedAt`. Paging uses a `(publishedAt, _id)` cursor. Follows are capped at 200.

## Consequences

- A new platform that has RSS needs one registry row. A platform without RSS (X, Instagram) cannot be added without a second path.
- The cost of a feed read grows with one user's follows, not with the number of users or posts. If follow counts grow far past 200 or reads become slow, add a feed table filled when a post arrives, after a measurement shows the need.
