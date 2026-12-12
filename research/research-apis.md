# Curated Feed: platform access research (as of 2026-12-11)

Goal: fetch new posts from specific public creators on each platform, legally, for an MVP with about 1,000 users who follow about 50 creators each. Fetch once per unique creator, not once per user. Cost depends on unique creators and posts per day, not on user count.

Labels: **[official]** = the vendor's own docs; **[3p]** = a third-party blog, not verified against the vendor.

## Summary table

| Platform | Cheapest legal path | Can read accounts the app user does not own? | Verdict |
|---|---|---|---|
| YouTube | Channel RSS + WebSub push; Data API `playlistItems.list` as backup | Yes, with an API key | **Easy, free** |
| Bluesky | Profile RSS or public `getAuthorFeed` (no auth) | Yes | **Easy, free** |
| Substack / podcasts | `/feed` RSS | Yes | **Easy, free** |
| X | Pay-per-use API, `GET /2/users/:id/tweets` | Yes | **Paid** (about $0.005 per post) |
| Threads | `GET /profile_posts?username=` (needs advanced access) | Yes, after Meta app review | **Possible, gated by review** |
| Instagram | Graph API `business_discovery` | Only professional accounts. Each query runs as an IG professional account | **Hard / gray area** |
| TikTok | None for arbitrary creators. oEmbed for single known URLs only | No | **Effectively blocked** |
| Reddit | Data API needs approval (since Nov 2025) | Yes, if approved | **Blocked for new commercial apps** |
| LinkedIn | None | No | **Blocked** |

## YouTube

- **Official API:** Get the channel's uploads playlist ID with `channels.list` (`contentDetails.relatedPlaylists.uploads`), then call `playlistItems.list`. Each call costs 1 unit. The default quota is 10,000 units/day, shared by all methods except `search.list` and `videos.insert`. Those two now have **their own buckets of 100 calls/day each, at 1 unit per call**. Third-party blogs date this change to 2026-06-01. Before it, `search.list` cost 100 units from the shared pool. Do not use `search.list` to poll. [official](https://developers.google.com/youtube/v3/determine_quota_cost), [revision history](https://developers.google.com/youtube/v3/revision_history), [3p date](https://sociavault.com/blog/youtube-data-api-quota-2026). Auth: an API key is enough for public data. There is no paid tier. You get more quota through a quota and compliance audit. [official](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
- **Free:** `https://www.youtube.com/feeds/videos.xml?channel_id=UC...` returns about the last 15 uploads. Still in use in late 2026, but Google does not document it formally. [3p](https://feeder.co/help/rss/youtube-feeds/), [3p](https://www.lexisnexis.com/community/infopro/b/researchtip/posts/adding-a-youtube-channel-rss-feed-to-newsdesk). YouTube also sends WebSub (PubSubHubbub) push notifications for new uploads, so you do not need to poll. Unverified this session.
- **ToS** ([developer policies](https://developers.google.com/youtube/terms/developer-policies)): delete or refresh stored API data after 30 days (III.E.4.c). Do not scrape (III.E.6). Show clearly that YouTube is the source, and do not obscure YouTube attribution (III.F.2). Do not mix other sources into results presented as YouTube results (III.C.5). Do not combine API data across content owners for aggregated statistics (III.E.2.a). That clause is aimed at metrics, but a legal reviewer should check it. Play videos in the embedded player, and turn off tracking for Made For Kids videos (III.E.4.j).
- **MVP:** RSS + WebSub at $0. With 10k units/day you can also poll 10k channels once a day.

## X (Twitter)

- **Pricing:** Pay-per-use credits, bought up front. No free tier for new developers. **Post read $0.005 per resource, user read $0.010.** Reads of your own posts cost $0.001. The same resource is charged once per UTC day (a "soft guarantee"). Cap: **3M post reads per monthly billing cycle**. Above that you need Enterprise. [official](https://docs.x.com/x-api/getting-started/pricing)
- **Tier history [3p]:** Basic ($200/mo) was deprecated 2026-05-21, and subscribers moved to pay-per-use after 2026-06-01. Pro ($5,000/mo) was deprecated 2026-08-14, with the move after 2026-09-01. One source says Pro has no published retirement date. [3p](https://postproxy.dev/blog/x-api-pricing-2026/), [3p](https://www.blotato.com/blog/twitter-api-pricing)
- **Endpoint:** `GET /2/users/:id/tweets` with `since_id`. App-only bearer token. Works for any public account.
- **ToS** ([Developer Policy](https://docs.x.com/developer-terms/policy.md), [Agreement, updated 2026-04-27](https://docs.x.com/developer-terms/agreement)): show the most current version of each post. If a post is deleted, made private, or its account is suspended, delete or update your stored copy. Remove content within 24h of a request from X or the account owner. Do not exceed or get around rate limits. Republishing content obtained "by means other than via the X API" needs consent. That clause targets scrapers. Follow X's separate Display Requirements.
- **MVP cost:** (unique X creators) x (posts/day) x 30 x $0.005. Example: 2,000 creators x 5 posts/day = 300k reads = **about $1,500/mo**. Example: 10,000 creators = about 1.5M reads = about $7,500/mo, which is close to the 3M cap. To cut cost, fetch post IDs only and render with X's official embed. Unverified whether embeds avoid read charges.

## Instagram

- **Basic Display API** was shut down on **2024-12-04**. Meta now offers no consumer API. [official](https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api), [TechCrunch](https://techcrunch.com/2024/12/06/instagram-locks-out-developers-of-third-party-consumer-apps)
- **Business Discovery:** `GET /<YOUR_IG_USER_ID>?fields=business_discovery.username(X){media{...}}`. It reads **other professional (business/creator) accounts only**. Personal and age-gated accounts return nothing. The query must run under an IG professional account that the app user owns. Uses the Instagram API with Facebook Login. `media_url` is omitted for videos with licensed audio and for reels whose owner turned off downloads. [official](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-discovery.md). There is no fee. Rate limit is about 200 calls/hour x app users [3p](https://www.getphyllo.com/post/instagram-api-rate-limits-explained-and-how-to-scale-beyond-them-2026). 2026 changelog: crossposted `view_count` (2026-06-22) [official](https://developers.facebook.com/documentation/instagram-platform/changelog.md).
- **Free:** oEmbed returns embed HTML for a known post URL only. It cannot list posts and needs app review.
- **Gray area:** one app-owned professional account that queries all creators for all users scales poorly (about 200 calls/hour) and may conflict with Meta Platform Terms. Unverified.
- **Verdict:** hard. MVP options: (a) cover professional accounts only, through one service account, with low polling frequency, or (b) skip Instagram at launch.

## Threads

- **Endpoint:** `GET /profile_posts?username=` (exact match). Needs `threads_basic` + `threads_profile_discovery` and **advanced access through app review**. With standard access you can read only @meta, @threads, @instagram, and @facebook. Returns public profiles with at least 100 followers (lowered from 1,000 in April 2026). Rate limit: 1,000 requests per user per rolling 24h. Needs a Threads user token. Free. [official](https://developers.facebook.com/documentation/threads/retrieve-and-discover-posts/retrieve-posts.md), [official](https://developers.facebook.com/documentation/threads/threads-profiles), [blog 2026-04-14](https://developers.facebook.com/blog/post/2026/04/14/whats-new-in-the-threads-api/)
- **Free:** no native RSS found.
- **Verdict:** feasible if Meta approves the app. Each user signs in with Threads and spends their own 1,000/day budget, which is enough for 50 creators.

## TikTok

- **Display API** `POST /v2/video/list/` (`video.list` scope) returns **only the authorizing user's own videos**. Max 20 per page. [official](https://developers.tiktok.com/docs/en/tiktok-api-v2-video-list), [scopes](https://developers.tiktok.com/doc/tiktok-api-scopes/)
- **Research API:** for non-profit academics only. "creators, advertisers, and commercial users are not eligible." [official FAQ](https://developers.tiktok.com/docs/en/research-api-faq)
- **Free:** oEmbed (`tiktok.com/oembed?url=`) for known video URLs only. Cannot list a creator's videos.
- **Verdict:** effectively blocked for arbitrary creators. A creator could opt in with OAuth, but that does not fit this product.

## Bluesky

- **API:** `app.bsky.feed.getAuthorFeed` on `public.api.bsky.app`. No auth, max 100 per page. [official](https://docs.bsky.app/docs/api/app-bsky-feed-get-author-feed). Read rate limits are not published, and Bluesky says its limits "are likely to evolve." The Jetstream/firehose can push new posts in real time.
- **Free:** `https://bsky.app/profile/<handle>/rss`. [3p](https://feeder.co/knowledge-base/rss-feed-creation/bluesky-rss-feeds/), [OpenRSS](https://openrss.org/blog/bluesky-has-launched-rss-feeds)
- **Verdict:** easy and free. The protocol is open, with no app review.

## Substack / podcasts

- Every publication serves RSS at `<publication-root>/feed`. The feed belongs to the publication, not the author handle. Paid posts show a preview only. [Feedly](https://docs.feedly.com/article/645-how-to-find-substack-rss-feeds), [OpenRSS](https://openrss.org/blog/substack-feeds). Podcasts publish standard RSS by design. Easy and free. Link out to the full post and do not republish paywalled bodies.

## Reddit

- Self-service API access ended in Nov 2025 under the **Responsible Builder Policy**. New OAuth tokens now need approval, and commercial use needs a contract. [r/redditdev announcement](https://r.datuan.dev/r/redditdev/comments/1oug31u/introducing_the_responsible_builder_policy_new/nobt04v). The often-quoted price of **$0.24 per 1,000 calls** (since 2023-07-01) has no official source [3p](https://data365.co/blog/reddit-api-pricing). Unverified [3p](https://www.redditapis.com/blogs/reddit-data-api-2026) claims: logged-out `.json` returns 403 since 2026-05-30, new requests close 2026-10-31, and public access ends 2027-03. Per-user `.rss` status is unverified.
- **Verdict:** blocked unless Reddit approves the app. Leave it out of the MVP.

## LinkedIn

- The Posts API returns personal posts only when the authorized member is the author. `r_member_social` is restricted. Do not combine member data with third-party data. [official](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/social-access-control?view=li-lms-2024-05), [restricted uses](https://learn.microsoft.com/en-us/linkedin/marketing/restricted-use-cases). **Blocked.**

## Third-party data vendors (legally risky)

| Vendor | Price | Notes |
|---|---|---|
| twitterapi.io | $0.15 per 1k tweets, $0.18 per 1k profiles, 15-credit minimum per call | [site](https://twitterapi.io/), [3p compare](https://twitterapi.io/compare/vs-socialdata) |
| SocialData | $0.20 per 1k results, 120 req/min | [pricing](https://socialdata.tools/pricing.md) |
| Apify (official IG Profile Scraper) | $2.30 per 1k results. Community actors cost $0.05 to $10 per 1k | [pricing](https://apify.com/apify/instagram-profile-scraper/pricing) |
| Bright Data | from $0.75 per 1k records. Datasets from $250 per 100k | [IG scraper](https://brightdata.com/products/web-scraper/Instagram) |

Risk: these vendors scrape. *Meta v. Bright Data* (N.D. Cal., 2024-01-23) held that Meta's terms did not cover logged-out scraping, and Meta then dropped the suit [TechCrunch](https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued). That was a district court ruling, not binding precedent. It does not protect your app from losing official API access. X's policy forbids republishing content obtained outside the API without consent. YouTube forbids scraping outright. These vendors can also stop working at any time. Use them for prototyping only, not for production.

## Recommended MVP path

1. Launch with **YouTube (RSS + WebSub), Bluesky (RSS/AppView), and Substack/podcasts (RSS)**. All are free, need no app review, and use one fetch path: an RSS poller with dedupe per unique creator.
2. Add **X** on pay-per-use with a monthly spend cap. Budget about $1.5k/mo per 2,000 active creators.
3. Apply for **Threads** advanced access and Instagram review in parallel. Ship them when approved.
4. Leave out TikTok, Reddit, and LinkedIn. Show deep links to the creator's profile instead.

Not verified this session: YouTube WebSub status, the text of X's Display Requirements, whether X embeds incur read charges, exact Instagram Business Discovery rate limits, Bluesky read limits, Reddit dates, and Meta Platform Terms on a shared service account.
