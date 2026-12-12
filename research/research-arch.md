# Curated Feed: legal, ingestion, architecture research (2026-12-11)

Goal: one chronological feed with posts from only the creators the user picks, across YouTube, X, Instagram and others.

Labels: **verified** means I read it in a source this session. **inferred** means my reasoning from sources. **memory** means my knowledge, not re-checked.

## 1. Legal risk

**CFAA (US federal anti-hacking law).** In *Van Buren* (2021), the Supreme Court used a "gates up or down" test (memory). In *hiQ v. LinkedIn* (9th Cir. 2022), the court held that scraping public pages is probably not "without authorization". But hiQ still lost on contract. The court found hiQ broke LinkedIn's user agreement through fake accounts and scraping. The case ended in Dec 2022 with a $500k consent judgment and a permanent injunction (verified: https://www.zwillgen.com/alternative-data/hiq-v-linkedin-wrapped-up-web-scraping-lessons-learned/). **Lesson:** CFAA risk is low for public pages. Contract and ToS risk is real as soon as you log in.

**Meta v. Bright Data (N.D. Cal., Jan 2024).** The court held that Meta's terms cover only *logged-in* use. Logged-out scraping of public data was not "use". Meta dropped the case in Feb 2024 (verified: https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued, https://www.fbm.com/technology/publications/major-decision-affects-law-of-scraping-and-online-data-collection-meta-platforms-v-bright-data/). This is a district-court ruling, so it is not binding precedent.

**X Corp v. Bright Data (N.D. Cal., 2024).** Judge Alsup dismissed X's contract claims in May 2024. He found them preempted by the Copyright Act, because users, not X, own the content. A Nov 2024 order dismissed the amended claims too (verified: https://www.skadden.com/insights/publications/2024/05/district-court-adopts-broad-view). I found no Ninth Circuit outcome, so the appeal status is unknown.

**X ToS.** X banned crawling in Sept 2023 (https://techcrunch.com/2023/09/08/x-updates-its-terms-to-ban-crawling-and-scraping). The terms also add liquidated damages of $15,000 per 1M posts accessed in 24 hours, with Texas venue. Sources do not agree on the effective date (late 2025 to 2026) (verified, but the date conflicts: https://www.theregister.com/2024/10/18/x_train_data/, https://conductatlas.com/platform/x/x-terms-of-service/liquidated-damages-for-high-volume-post-access/). X sues scrapers, so even when it loses, defense costs a lot.

**GDPR.** GDPR applies to scraped posts because they hold personal data. Public availability does not remove the need for a lawful basis. Legitimate interest under Art. 6(1)(f) needs a balancing test, and login walls and robots.txt count against the scraper (verified, draft EDPB Guidelines 03/2026: https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_2020603_webscraping_v1_en_0.pdf). The Dutch DPA fined Clearview €30.5M (https://www.edpb.europa.eu/news/national-news/2024/dutch-supervisory-authority-imposes-fine-clearview-because-illegal-data_en). **Inferred for us:** keep the minimum (post ID, URL, timestamp, creator ID). Delete posts when the source deletes them. Do not keep copies of bodies or media.

**Copyright, re-display vs embed.** The Ninth Circuit's **Server Test** says embedding is not a "display" if the content is not on your server. *Hunley v. Instagram* (2023) and *McGucken v. Valnet* (Dec 2024) reaffirmed it, and the Supreme Court declined review in 2025 (verified: https://www.nixonpeabody.com/insights/alerts/2025/07/09/supreme-court-declines-to-resolve-looming-split-on-embedded-content-rights). In SDNY, courts rejected the test: *Nicklen v. Sinclair* (2021, embedded Instagram video, memory) and *McGucken v. Newsweek* (2022) (verified: https://www.venable.com/insights/publications/2025/08/federal-courts-split-on-server-test-in-copyright). **Lesson:** copying media to your own storage is the clearest infringement risk. Official embeds are much safer, but not safe everywhere.

**Bottom line**
- **Safe:** official APIs within their terms, RSS/Atom that the platform publishes (YouTube), official oEmbed and embed widgets, open protocols (Bluesky, Mastodon). Store pointers, not content.
- **Grey:** logged-out scraping of public pages. It has won in court, but a big platform can still sue you.
- **High risk:** logged-in scraping, cookie-based bridges, fake accounts, rehosting media. X adds liquidated damages on top.

## 2. Ingestion patterns

- **RSS/Atom polling with conditional GET.** Send `If-None-Match` (ETag) and `If-Modified-Since`. Count a 304 as cheap. Back off for each feed by how often it changes. This is the standard pattern in feed readers (memory).
- **YouTube.** The channel Atom feed is `https://www.youtube.com/feeds/videos.xml?channel_id=...`. It needs no key and gives about 15 recent videos (memory). **WebSub push:** subscribe at `pubsubhubbub.appspot.com` with that topic. The hub POSTs Atom with `yt:videoId` and `yt:channelId` for uploads and title or description edits (verified: https://developers.google.com/youtube/v3/guides/push_notifications). Leases expire, so renew them on a schedule. Keep a slow poll as a backstop. Data API: 10,000 units/day by default, and `playlistItems.list` costs 1 (verified: https://developers.google.com/youtube/v3/determine_quota_cost).
- **X.** The official API is pay-per-use. A post read costs about $0.005, there is no free tier for new apps, and monthly caps apply (verified: https://docs.x.com/x-api/getting-started/pricing). **Inferred:** at roughly 20 posts per creator per day, 100 creators cost about $300/month. Shared fetch per creator is required.
- **Instagram.** There is no public feed. The official option is Graph API **Business Discovery**. Your own professional account queries another Business or Creator account by username, and the app needs App Review (verified: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery). Personal accounts are out of scope.
- **RSSHub / RSS-Bridge.** The X routes need a logged-in `auth_token`/`ct0` cookie, which is the high-risk category above (verified: https://docs.rsshub.app/deploy/config, https://github.com/CrackTC/xtoken). Instagram routes hit `login_required`/403 and 429 often (verified, but old: https://lightrun.com/answers/diygod-rsshub-instagram-rss-not-working-since-diygodrsshub2022-08-17). They are good for prototypes, not production.
- **oEmbed instead of storage.** Meta made oEmbed tokenless on 2026-06-15 for Instagram, Threads and Facebook (`GET graph.facebook.com/v25.0/instagram_oembed?url=`), with no App Review. The listed fields do not include `thumbnail_url` (verified: https://developers.facebook.com/blog/post/2026/06/15/tokenless-access-to-meta-oembed-apis/). X oEmbed at `publish.twitter.com/oembed` needs no auth and has no rate limit (verified: https://docs.x.com/x-for-websites/oembed-api). oEmbed renders a known URL, but it does not *discover* new posts.

## 3. Minimal reference architecture

**Data model** (fetch once per creator, read per user)
- `creators { name }`: the person.
- `sources { creatorId, platform, externalId, feedUrl, etag, lastModified, lastFetchedAt, nextFetchAt, status, failCount }`. Index `by_nextFetchAt`. Unique on `(platform, externalId)`.
- `posts { sourceId, creatorId, platform, externalId, url, publishedAt, title?, embedHtml? }`. Unique index on `(platform, externalId)` for dedup. Upsert on it so a retry has no effect.
- `subscriptions { userId, creatorId }`. Index `by_user`, `by_creator`.
- No `UserFeed` table in the MVP.

**Fan-out on read.** Query the user's creatorIds, then posts per creator `by_creator_publishedAt`, then merge and sort (inferred). Users follow tens of creators, so reading is cheap. Fan-out on write (a per-user feed table) only pays off at Twitter scale. It adds write amplification and backfill work when a user follows someone new. Skip it.

**Convex fit**
- `crons.interval("poll", {minutes: 1}, internal.ingest.tick)` (verified: https://docs.convex.dev/scheduling/cron-jobs). Convex runs at most one run of a cron at a time and skips overlaps.
- `tick` is a mutation. It selects sources with `nextFetchAt <= now`, limits the batch, and calls `ctx.scheduler.runAfter(0, internal.ingest.fetchSource, {id})` for each.
- `fetchSource` is an action. It does `fetch` with ETag, parses, then calls one internal mutation that upserts posts and sets `nextFetchAt` with backoff.
- WebSub callback is a Convex `httpAction` that handles the GET challenge and the POST body. Verify `X-Hub-Signature` with the `hub.secret`.
- Limits: about 64 concurrent actions on the base plan. The action timeout was 10 min, and a 2026-07 changelog says 30 min (verified, conflicting: https://docs.convex.dev/production/state/limits, https://ship.convex.dev/changelog/item-237-longer-running-actions). Batch to stay under the concurrency limit.
- Reactive queries push new posts to the client with no extra code.

**Alternative:** Postgres plus a worker (pg-boss or `SKIP LOCKED` polling) is the same shape and is standard in feed readers. Convex removes the queue, cron host and websocket layer, so it is the smaller choice with this stack (inferred).

**Smallest end-to-end MVP**
1. Convex + Vite/React + Tailwind. Auth comes later. Start with one hardcoded user.
2. Two sources: YouTube channel RSS (poll every 15 min) and Bluesky `getAuthorFeed`.
3. A form to add a creator by URL that resolves to a `channel_id` or DID.
4. Feed page: merged list sorted by `publishedAt`. Render YouTube with a lite facade (thumbnail at `i.ytimg.com`, then an iframe on click). Render Bluesky as text plus a link.
5. Add WebSub, Mastodon, then X (paid API) and Instagram (Business Discovery) only after this works.

## 4. Open-protocol shortcut

- **Bluesky (easiest).** `app.bsky.feed.getAuthorFeed?actor=<handle|did>` on `https://public.api.bsky.app` needs no auth, is cached, and has "generous" limits. Plan for 429s (verified: https://docs.bsky.app/docs/api/app-bsky-feed-get-author-feed, https://docs.bsky.app/docs/advanced-guides/rate-limits). For real time, use **Jetstream** (`wss://jetstream*.us-east.bsky.network/subscribe?wantedCollections=app.bsky.feed.post&wantedDids=...`). It sends JSON over a websocket filtered by DID, and a client library reports a cap near 10k DIDs (verified: https://docs.bsky.app/blog/jetstream). A websocket needs a long-lived process, not a Convex action, so poll `getAuthorFeed` first.
- **Mastodon.** Each account has a public RSS feed at `https://<instance>/@user.rss` and an ActivityPub outbox (memory, unverified this session). Use the same RSS path as YouTube. No code change is needed.
- **Threads.** Opt-in "fediverse sharing" federates public posts to Mastodon (verified: https://engineering.fb.com/2024/03/21/networking-traffic/threads-has-entered-the-Fediverse/, https://about.fb.com/news/2025/06/its-now-easier-see-more-fediverse-content-threads/). Only creators who opted in show up. Reading the outbox needs ActivityPub signed fetch, so it is not trivial (inferred). Tokenless Threads oEmbed handles rendering.

## 5. Mobile and web constraints

- **X embeds** load `platform.twitter.com/widgets.js` and an iframe. Server-side previews have broken behind X's login wall before (verified: https://meta.discourse.org/t/twitter-oneboxes-and-links-broken-now-that-login-is-required/270165/23).
- **Instagram embeds** need `instagram.com/embed.js`, an EmbedSDK bundle and an iframe from `instagram.com`. Strict tracking protection in Firefox breaks them (verified: https://bugzilla.mozilla.org/show_bug.cgi?id=1631091).
- **CSP:** allow `script-src platform.twitter.com www.instagram.com` and `frame-src platform.twitter.com www.instagram.com www.youtube-nocookie.com` (inferred from the above and https://developer.mozilla.org/docs/Web/HTTP/Headers/Content-Security-Policy/frame-src).
- **Performance:** each third-party embed costs hundreds of KB of JS and its own trackers (memory). In a long feed, use a **click-to-load facade**: a stored title, link and own-source thumbnail, then mount the embed on tap or near the viewport. This also limits privacy and GDPR exposure from third-party cookies (inferred). Tokenless Meta oEmbed may not return thumbnails, so an Instagram card may be text and a link until the user taps it.
- In native apps, embeds run in WebViews with the same script needs. Deep-linking out to the platform app is the simpler first version (inferred).

## Open questions
- Ninth Circuit status of X v. Bright Data, and the exact effective date of the X liquidated-damages clause.
- Whether tokenless Instagram oEmbed still returns `thumbnail_url`.
- Current Convex action timeout (10 vs 30 min). It does not matter for short fetches.
