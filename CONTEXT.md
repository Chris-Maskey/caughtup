# Curated Feed

A web app where you pick specific creators and see only their posts, newest first. No algorithm, no suggestions, no ads. The feed ends at "You're all caught up".

## Decisions (2026-12-11)

- Web first. No mobile app yet.
- Free data sources only. No paid APIs, no scrapers.
- No Instagram and no X in v1.
- v1 has one user and no login.
- 2026-12-12: before going live, each user signs in and has their own follows. Convex Auth with Google and passkeys (ADR 0002). Creators, sources and posts stay shared.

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

- `users`: `{ name?, email? }`. Convex Auth adds one row for each account. Google fills the name and email; a passkey account's username stays in Convex Auth's username component.
- `creators`: `{ name, avatarUrl? }`. Shared by all users.
- `sources`: `{ creatorId, platform: "youtube" | "bluesky" | "mastodon" | "rss", profileUrl, feedUrl, etag?, lastModified?, nextFetchAt, lastFetchedAt?, lastPostAt?, failures, lastError? }`. Unique on the normalized `feedUrl`. Index on `nextFetchAt`.
- `posts`: `{ sourceId, creatorId, platform, externalId, url, title, text?, thumbnailUrl?, publishedAt }`. Unique on `(sourceId, externalId)`. Index on `(creatorId, publishedAt)`.
- `subscriptions`: `{ userId: Id<"users">, creatorId }`. Index on `(userId, creatorId)` and on `creatorId`. The only per-user table.

There is no feed table. To build the feed, read the newest N posts of each creator the user follows, merge them and sort by `publishedAt`. This keeps the cost of a read in proportion to the number of creators one user follows. It does not grow with the total number of users or posts.

Fetching:

- A pasted URL is fetched on the server, so it is checked first (`isPublicHttpUrl` in `convex/lib/feed.ts`): only http and https, no `localhost`, and no IP literal in a private, loopback, link-local or unspecified range. Redirects are followed one hop at a time and each hop is checked again. A body over 5 MB is refused, and each request times out after 20 seconds. A public name that resolves to a private address still passes, because Convex functions cannot look up DNS.
- `addCreator(url)` resolves the feed URL. If a source with that URL already exists, the user subscribes to it. If not, the app fetches it once and saves the creator, the source and the posts.
- A cron runs every minute. It takes a limited batch of sources whose `nextFetchAt` has passed and schedules one fetch for each.
- Each fetch sends `If-None-Match` and `If-Modified-Since`. It saves posts with an insert-or-update on `(sourceId, externalId)`, so a retry or a repeated fetch makes no duplicates.
- After a fetch, the app sets `nextFetchAt` and adds a small random offset so fetches do not all run at the same time.

Store only a link to each post plus its title, a short text and a thumbnail. Never copy media. Delete a post when the source deletes it.

## Auth

Convex Auth 2.x runs as components in the deployment (`convex/convex.config.ts`): the core, Google, passkey and username. `convex/auth.ts` sets up the two methods, and `convex/users.ts` creates the `users` row. The deployment signs its own access tokens, so there is no signing key to manage.

- **Methods.** Google OAuth, and username plus passkey. The passkey flow has one username field: a new username creates the account and a passkey, and an existing one asks for its passkey. The browser also offers saved passkeys in that field.
- **Who is calling.** Every public function that touches follows calls `getAuthUserId`. Signed out, `creators.list`, `posts.feed` and `posts.summary` return empty results and `users.me` returns null. `creators.add` and `creators.remove` throw a `ConvexError`. `add` checks the caller before it fetches anything. Internal functions (fetch, dispatch, prune, purge) do not check, because only the server can call them.
- **Isolation.** A feed filter can only narrow the caller's own follows. `remove` deletes only the caller's subscription. When the last subscription to a creator goes, `creators.purge` deletes its posts 500 at a time, then its sources and the creator, and stops if anyone follows it again meanwhile.
- **Settings.** `SITE_URL` (frontend origin, default `http://localhost:5173`) and `RP_ID` (passkey domain, default `localhost`). Passkeys are bound to `RP_ID` for good, so set both on production before anyone signs up. `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET` are required; the Google redirect URI is `<CONVEX_SITE_URL>/oauth/google/callback`.

## Scale and maintenance

Target: 10,000 users who follow 50 creators each. The figures below are estimates, not measurements.

Scale:

- **Fetch each source once, for all its followers.** The fetch load depends on the number of unique sources, not on the number of users. Many users follow the same popular creators.
- **Change the fetch interval for each source.** Fetch a source every 15 minutes if it posted in the last day, every hour if it posted in the last week, and every 6 hours if it posted less often. Back off after errors, and stop fetching after many failures in a row. Nobody fetches a source that has no subscribers.
- **Limit requests to each host.** One server sends all the requests to youtube.com and bsky.app. Cap how many requests run at the same time for each host, so the hosts do not block it. Their rate limits are not known.
- **Use push where it exists.** YouTube can push new uploads through WebSub. This removes most YouTube polling. Add it when polling cost becomes a problem.
- **Keep the posts table bounded.** A daily cron deletes posts older than 90 days. The feed shows recent posts only, and YouTube requires a refresh of stored data every 30 days.
- **Limit what users can do.** Each user can follow at most 200 creators. This puts an upper limit on the cost of each feed read and keeps each read inside Convex's per-function limits.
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

- Sign in with Google or a passkey. Each user has their own follows.
- Paste a creator's profile URL to follow them.
- See the creators you follow, each with a platform badge and an error badge if their feed fails. Remove any of them.
- Read one merged feed: filter by creator, load more posts, reach the "You're all caught up" end state.
- Checks: vitest for the parser, the feed-link finder and the URL check (`test/feed.test.ts`); convex-test for sign-in rules, isolation between users, shared creators, the purge and the cap (`test/subscriptions.test.ts`); a type check and build; and an end-to-end run against local Convex.

## UI and design

For UI work, use these skills: `/emil-design-eng` (polish and interactions), `/design-taste-frontend` (art direction and the inspector), `/pick-ui-library` (libraries) and `/animate` (motion).

**Style.** This is an app screen that people read in. It is not a landing page, so the app rules in `design-taste-frontend` apply. The dealt style is **Editorial greeting**, light theme, seed 506253380, saved in `.taste-skill/direction.json`. To print it again, run `node ~/.claude/skills/design-taste-frontend/scripts/draw.mjs --show` from the repo root.

- **Layout:** one centred column, about 1100px wide on desktop. The feed column inside it is about 680px. On a phone, the column fills the screen and the top bar is 48px.
- **Greeting:** the `h1` is a typeset greeting built from real data, for example "Evening. 12 new posts from 8 creators since this morning." Set it in Instrument Serif at 48px, or 24px on a phone. Never write "Welcome back". Use no emoji.
- **Type:** Instrument Sans at weights 400, 500 and 600. Body text is 14px, and the creator panel title is 14/600. Use tabular figures for all counts and times. Use sentence case and no letter-spaced capitals.
- **Colour:** the ground is `#ffffff`, the panels are `#f9f9f9`, the text is `#1f201d` and the muted text is `#636361`. The one accent, teal `#1b6e66`, is on less than 2% of the screen, and only on the main action and on unread markers. Red `#b42318` is only for a failing feed.
- **Surfaces:** each layer is one tone step off white. Cards have a 22px radius, and controls and the main button are fully round. Nothing at rest has a shadow. The only things that float are the "N new posts" pill, menus and the dialog.
- **Signed out:** the same layout. The `h1` is the product's promise in the greeting style, "Only the creators you pick, newest first, until you're all caught up." Below it, a panel with "Continue with Google" and the passkey form (the one teal button), and a panel listing what can be followed. The states are a pending label with a spinner, errors under the control (`role="alert"`), and a sentence in place of the passkey form when the browser has no WebAuthn. While the session is checked, a flat bar holds the greeting's place.
- **Account:** a neutral disc with the user's initials, right of "Add creator". Its base-ui menu shows the name and email, then "Sign out".
- **What only this product has:** the "You're all caught up" end of the feed, built from real data, for example "That's everything from your 14 creators since Tuesday." This is the product's promise. It is the one element only this product has.
- **Creator identity:** each creator gets a stable pale tint from their name, shown on their avatar fallback. Platform badges are small and neutral.
- **Not used:** count tiles or statistics nobody needs, gradients, glass, icons in tinted squares, a grey tray around every card, monospace text, small labels above headings, and fake data.

**Libraries** (from the `pick-ui-library` list; add each one only when a screen needs it):

| Need | Library |
|---|---|
| Add-creator dialog, creator menu, filter select | base-ui |
| "Added Marques Brownlee" and error messages | Sonner |
| Conditional class names | clsx |
| Motion that CSS cannot do: exits, layout moves, interrupted state changes | motion (`motion/react`) |
| Counts that change (greeting, pill, "N of 200") | @number-flow/react |
| A feed longer than about 1,000 cards | Virtuoso. Not needed in v1, because of pagination and the 90-day limit. |

Use plain CSS for hover, press, image fades, menus, the dialog and the caught-up check. Use motion only where an element leaves the DOM, moves to a new layout position, or must stop mid-way and turn back. `main.tsx` wraps the app in `<MotionConfig reducedMotion="user">` and calls `preloadFeatures()`, because motion fetches its layout code on first use and would miss the first layout animation. Shared values are in `src/motion.ts`.

**Motion** (from `animate`; every row is set by how often the user sees it):

| Element | How often | Decision |
|---|---|---|
| Feed cards loading or paging | Tens of times a day | No entrance animation. New cards appear at once, with no stagger. |
| Keyboard shortcuts (`j`/`k` to move, `o` to open) | 100+ times a day | No animation |
| Button and card press | Every press | `scale(0.97)`, 160ms, `--ease-out`. CSS `.press`; motion `whileTap` on dialog buttons that motion also animates. |
| Card hover | Often | Background tone step, 150ms `ease`, and the thumbnail at most `scale(1.02)`, 200ms `--ease-out`. Only inside `@media (hover: hover) and (pointer: fine)`. |
| Images and avatars | Often | Fade in on load, opacity 200ms `--ease-out`, inside a frame that holds the space. |
| Counts | Often | NumberFlow rolls the digits. |
| New posts arriving while the user reads | Often | Never insert posts above the reading position. A floating "N new posts" pill enters with opacity and `y: -8`, 200ms `--ease-out`, and exits in 150ms. A click scrolls to the top, then the cards that were there slide down with a layout spring (`duration: 0.45, bounce: 0`) and the new ones fade in from `y: -8` after 100ms. |
| Filter change | Sometimes | The old and new lists crossfade in place, 180ms `--ease-out`, with `blur(2px)`. The new list is fetched first, so no skeleton shows. If the feed top is above the screen, it scrolls back to just under the top bar. |
| First load | Once a visit | Quiet skeletons at the real card and row sizes, in the panel tone, no shimmer. They fade out in 150ms as the content fades in over 200ms. |
| Creator added or removed | Sometimes | The row opens or closes in place: height and opacity, 220ms in, 160ms out, `--ease-out`. The rows below follow the height change. Remove is optimistic. |
| Add-creator dialog | Sometimes | Centred. Scale from 0.97 with opacity, 200ms `--ease-out`. The button morphs Add, Adding (spinner), Added (check): labels crossfade with `blur(4px)` and the width follows with a spring (`duration: 0.3, bounce: 0`). The panel holds its rows until the dialog has closed, then the new row opens. Errors show under the field (`aria-describedby`) and in a toast. |
| Menus and popovers | Sometimes | base-ui with `transform-origin: var(--transform-origin)`. Scale from 0.97 with opacity, 150ms `--ease-out`. |
| Toasts | Sometimes | Sonner defaults |
| Greeting | Once a browser session | Word by word: opacity, `y: 4` and `blur(4px)`, 300ms `--ease-out` each, with a stagger that starts at about 40ms and shortens. All done in under 600ms. Not again until the next session (`sessionStorage`). This is the one entrance on the screen; it is rare enough to be a moment. |
| Caught-up end state | Once a browser session | The first time it scrolls into view, a check draws its stroke, 500ms `--ease-in-out`, and the words fade in 300ms after a 200ms wait. Later it rests, already drawn. No confetti. |

- **Easing tokens:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` and `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`. Things that move use a critically damped spring (`bounce: 0`).
- **Properties:** animate only `transform`, `opacity`, `filter: blur()` under 20px, and height for creator rows. Never use `transition: all`. Never animate from `scale(0)`. Never use `ease-in`.
- **Reduced motion:** keep the opacity and colour changes, and remove travel, blur, scale, springs and the check draw. `MotionConfig` drops transforms and layout; blur goes through `blur()` in `src/motion.ts`; CSS has its own `prefers-reduced-motion` block.

**Check before shipping:** run `lint.mjs` and `inspect.mjs --app` from `design-taste-frontend` on the production build, at 1440, 768 and 390px. Fix every FAIL, then review the screenshots.

## Later

Linking a Google account and a passkey account that belong to one person. Passkey management (add, rename, remove). One creator with several platform accounts, with cross-posts shown once. Rules per creator, such as no Shorts and no reposts. YouTube push updates (WebSub). Threads. X or Instagram, only if paid access becomes acceptable.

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
