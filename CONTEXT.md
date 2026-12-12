# Curated Feed

A web app where you pick specific creators and see only their posts, newest first. No algorithm, no suggestions, no ads. The feed ends at "You're all caught up".

## Decisions (2026-12-11)

- Web first. No mobile app yet.
- Free data sources only. No paid APIs, no scrapers.
- No Instagram and no X in v1.
- v1 has one user and no login.

## Sources

Every free source publishes RSS. The profile page links to it with `<link rel="alternate" type="application/rss+xml">` (checked 2026-12-11):

| Platform | Profile URL | Feed |
|---|---|---|
| YouTube | `youtube.com/@handle` | `youtube.com/feeds/videos.xml?channel_id=…` (Atom, last 15 videos) |
| Bluesky | `bsky.app/profile/handle` | `bsky.app/profile/did:plc:…/rss` (text only, no images) |
| Mastodon | `instance/@user` | `instance/@user.rss` (sends ETag) |
| Substack, blogs, podcasts | site URL | `/feed` or `/rss` |

So the app has one way to fetch posts. It finds the RSS link on the creator's page, then reads that RSS feed. The platform decides only the icon.

Out of scope, and why:

- X: costs about $0.005 for each post read, with no free tier.
- Instagram: the only official route is Business Discovery, which needs Meta app review and has low rate limits.
- Threads: free, but needs Meta app review. Add it later.
- TikTok, Reddit, LinkedIn: no usable public API.

## Architecture

Stack: pnpm, Vite, React, TypeScript, Tailwind, Convex. Use `fast-xml-parser` to read feeds, because Convex has no built-in XML parser.

Tables:

- `creators`: `{ name, avatarUrl? }`. Shared by all users.
- `sources`: `{ creatorId, platform: "youtube" | "bluesky" | "mastodon" | "rss", profileUrl, feedUrl, etag?, lastModified?, nextFetchAt, lastFetchedAt?, lastPostAt?, failures, lastError? }`. Unique on the normalized `feedUrl`. Index on `nextFetchAt`.
- `posts`: `{ sourceId, creatorId, platform, externalId, url, title, text?, thumbnailUrl?, publishedAt }`. Unique on `(sourceId, externalId)`. Index on `(creatorId, publishedAt)`.
- `subscriptions`: `{ userId, creatorId }`. Index on `userId` and on `creatorId`. In v1, `userId` is one fixed value. When login is added, nothing else changes.

There is no feed table. To build the feed, read the newest N posts of each creator the user follows, merge them and sort by `publishedAt`. This keeps the cost of a read in proportion to the number of creators one user follows. It does not grow with the total number of users or posts.

Fetching:

- `addCreator(url)` resolves the feed URL. If a source with that URL already exists, the user subscribes to it. If not, the app fetches it once and saves the creator, the source and the posts.
- A cron runs every minute. It takes a limited batch of sources whose `nextFetchAt` has passed and schedules one fetch for each.
- Each fetch sends `If-None-Match` and `If-Modified-Since`. It saves posts with an insert-or-update on `(sourceId, externalId)`, so a retry or a repeated fetch makes no duplicates.
- After a fetch, the app sets `nextFetchAt` and adds a small random offset so fetches do not all run at the same time.

Store only a link to each post plus its title, a short text and a thumbnail. Never copy media. Delete a post when the source deletes it.

## Scale and maintenance

Target: 10,000 users who follow 50 creators each. The figures below are estimates, not measurements.

Scale:

- **Fetch each source once, for all its followers.** The fetch load depends on the number of unique sources, not on the number of users. Many users follow the same popular creators.
- **Change the fetch interval for each source.** Fetch a source every 15 minutes if it posted in the last day, every hour if it posted in the last week, and every 6 hours if it posted less often. Back off after errors, and stop fetching after many failures in a row. Nobody fetches a source that has no subscribers.
- **Limit requests to each host.** One server sends all the requests to youtube.com and bsky.app. Cap how many requests run at the same time for each host, so the hosts do not block it. Their rate limits are not known.
- **Use push where it exists.** YouTube can push new uploads through WebSub. This removes most YouTube polling. Add it when polling cost becomes a problem.
- **Keep the posts table bounded.** A daily cron deletes posts older than 90 days. The feed shows recent posts only, and YouTube requires a refresh of stored data every 30 days.
- **Limit what users can do.** A user can follow at most 200 creators. This puts an upper limit on the cost of each feed read and keeps each read inside Convex's per-function limits.
- **When to change the design.** If follow counts grow far past 200, or feed reads become slow, add a feed table that is filled when a post arrives. Do this only after a measurement shows the need.

Maintenance:

- **One way to fetch posts.** All sources are RSS or Atom, so a new platform needs only one more row in the platform table: its hostname match, label and icon.
- **Pure parser.** Resolving and parsing are pure functions in one module, with no Convex code. They are tested against saved real feeds in `fixtures/`. When a platform changes its feed format, add the new feed as a fixture and fix the parser.
- **Check data where it enters.** Validate each parsed item before it is saved. If an item is bad, skip it and record why. One bad post must not break the feed.
- **Visible health.** Each source stores `failures` and `lastError`. The user sees a badge on any creator whose feed fails. An admin query lists failing sources.
- **Safe retries.** Every write is an insert-or-update on a unique key. A crash or a retry never leaves a different end state.
- **Small surface.** There are no background workers or queues outside Convex. Convex runs the crons, the scheduled fetches and the database.
- **Decisions on record.** Record each lasting design decision as a short ADR in `docs/adr/`.

## v1 scope

- Paste a creator's profile URL to follow them.
- See the creators you follow, each with a platform badge and an error badge if their feed fails. Remove any of them.
- Read one merged feed: filter by creator, load more posts, reach the "You're all caught up" end state.
- Checks: one vitest file for the parser and the feed-link finder, a type check and build, and an end-to-end run against local Convex.

## UI and design

For UI work, use these skills: `/emil-design-eng` (polish and interactions), `/design-taste-frontend` (art direction and the inspector), `/pick-ui-library` (libraries) and `/animate` (motion).

**Style.** This is an app screen that people read in. It is not a landing page, so the app rules in `design-taste-frontend` apply. The dealt style is **Editorial greeting**, light theme, seed 506253380, saved in `.taste-skill/direction.json`. To print it again, run `node ~/.claude/skills/design-taste-frontend/scripts/draw.mjs --show` from the repo root.

- **Layout:** one centred column, about 1100px wide on desktop. The feed column inside it is about 680px. On a phone, the column fills the screen and the top bar is 48px.
- **Greeting:** the `h1` is a typeset greeting built from real data, for example "Evening. 12 new posts from 8 creators since this morning." Set it in Instrument Serif at 48px, or 24px on a phone. Never write "Welcome back". Use no emoji.
- **Type:** Instrument Sans at weights 400, 500 and 600. Body text is 14px, and the creator panel title is 14/600. Use tabular figures for all counts and times. Use sentence case and no letter-spaced capitals.
- **Colour:** the ground is `#ffffff`, the panels are `#f9f9f9`, the text is `#1f201d` and the muted text is `#636361`. The one accent, teal `#1b6e66`, is on less than 2% of the screen, and only on the main action and on unread markers. Red `#b42318` is only for a failing feed.
- **Surfaces:** each layer is one tone step off white. Cards have a 22px radius, and controls and the main button are fully round. Nothing at rest has a shadow. The only things that float are the "N new posts" pill and menus.
- **What only this product has:** the "You're all caught up" end of the feed, built from real data, for example "That's everything from your 14 creators since Tuesday." This is the product's promise. It is the one element only this product has.
- **Creator identity:** each creator gets a stable pale tint from their name, shown on their avatar fallback. Platform badges are small and neutral.
- **Not used:** count tiles or statistics nobody needs, gradients, glass, icons in tinted squares, a grey tray around every card, monospace text, small labels above headings, and fake data.

**Libraries** (from the `pick-ui-library` list; add each one only when a screen needs it):

| Need | Library |
|---|---|
| Add-creator dialog, creator menu, filter select | base-ui |
| "Added Marques Brownlee" and error messages | Sonner |
| Conditional class names | clsx |
| A feed longer than about 1,000 cards | Virtuoso. Not needed in v1, because of pagination and the 90-day limit. |

Do not install Motion in v1. CSS transitions handle every animation below.

**Motion** (from `animate`; every row is set by how often the user sees it):

| Element | How often | Decision |
|---|---|---|
| Feed cards loading or paging | Tens of times a day | No entrance animation. New cards appear at once, with no stagger. |
| New posts arriving while the user reads | Often | Never insert posts above the user's reading position. Show a floating "N new posts" pill instead. It enters with `@starting-style`: `translateY(-8px)` and opacity, 200ms, `--ease-out`. It exits in 150ms. A click scrolls to the top. |
| Button and card press | Every press | `scale(0.97)`, 160ms, `--ease-out` |
| Card hover | Often | Background colour only, 150ms `ease`, only inside `@media (hover: hover) and (pointer: fine)` |
| Creator added or removed | Sometimes | Added: opacity and `translateY(4px)`, 200ms `--ease-out`. Removed: 150ms. |
| Menus and popovers | Sometimes | base-ui with `transform-origin: var(--transform-origin)`. Scale from 0.97 with opacity, 150ms `--ease-out`. |
| Add-creator dialog | Sometimes | Centred. Scale from 0.97 with opacity, 200ms `--ease-out`. |
| Toasts | Sometimes | Sonner defaults |
| Caught-up end state | Once a session | Fades in at 300ms when it scrolls into view. No confetti. |
| Keyboard shortcuts (`j`/`k` to move, `o` to open) | 100+ times a day | No animation |

- **Easing tokens:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` and `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`.
- **Properties:** animate only `transform` and `opacity`. Never use `transition: all`. Never animate from `scale(0)`.
- **Reduced motion:** under `prefers-reduced-motion`, keep the opacity changes and remove all movement.

**Check before shipping:** run `lint.mjs` and `inspect.mjs --app` from `design-taste-frontend` on the production build, at 1440, 768 and 390px. Fix every FAIL, then review the screenshots.

## Later

Login and accounts. One creator with several platform accounts, with cross-posts shown once. Rules per creator, such as no Shorts and no reposts. YouTube push updates (WebSub). Threads. X or Instagram, only if paid access becomes acceptable.

## Market

- **Rivals:** Tapestry, Reeder, Feeeed and Onefeed! are Apple-only. No strong web product shows only the creators you pick.
- **Demand:** about 1M Chrome users install extensions only to remove feeds (Unhook, News Feed Eradicator). Light users prefer chronological feeds 54% to 18%.
- **Main risk:** losing data access. Artifact closed in 2024, and apps built on Instagram broke when it cut off access in 2016.
- **Pricing that works:** $1 to $2 a month, or $79.99 for life.

## Legal

- Use only official APIs, RSS and official embeds.
- Scraping X risks $15k in damages per 1M posts.
- Under GDPR, keep only links and delete a post when the source deletes it.
- This is not legal advice.
