# Curated Feed: market research (as of 2026-12-11)

Goal: decide if a web app that shows only chosen creators' posts from YouTube, X, Instagram and others, in one chronological feed, has room to win.

Labels: **[v]** confirmed in a source this session. **[3p]** third-party estimate. **[mem]** prior knowledge, not checked again.

## 1. Competitive landscape

| Product | What it does | Platforms and how | Price | Traction | Status |
|---|---|---|---|---|---|
| Tapestry (Iconfactory) | Chronological "universal inbox" | RSS, Mastodon, Bluesky (read and post), Tumblr, YouTube, podcasts. Open connector system: "if it has a publicly-accessible feed, a connector can be built." Reddit connector removed after Reddit API changes. No X or Instagram. [v] [tapestry.iconfactory.com](https://tapestry.iconfactory.com/) | Free + premium $1.99/mo, $19.99/yr, $79.99 lifetime [v, may be stale] [help page](https://iconfactory.happyfox.com/kb/article/152-tapestry-premium-features-and-pricing) | Kickstarter funded in days, 2024 [v] [MacStories](https://www.macstories.net/news/the-iconfactory-launches-project-tapestry-a-kickstarter-campaign-to-create-a-universal-inbox-for-rss-social-media-and-more/). iOS only. | Alive |
| Reeder (new, 2024) | Unified timeline | RSS, YouTube, Reddit, Mastodon, Bluesky, podcasts [v] | Free, $1/mo or $10/yr [v] [TechCrunch](https://techcrunch.com/2024/09/23/the-new-reeder-app-is-built-for-rss-youtube-reddit-mastodon-and-more) | n/a. Apple only | Alive |
| Feeeed | Ad-free reader | RSS, Reddit, YouTube channels, TikTok profiles, Mastodon, Threads (public feeds or scraping) [v] [App Store](https://apps.apple.com/app/id1600187490) | Free | n/a. iOS | Alive |
| Folo (ex-Follow) | Open-source AI RSS reader | RSS plus RSSHub (scraping bridges to many sites) [v] [GitHub](https://github.com/RSSNext/Folo) | Basic $49.99/yr, Plus $99.99/yr; Pro limits RSSHub subscriptions to 5K [v] [folo.is/pricing](https://folo.is/pricing) | ~39k GitHub stars [v]; 0.7 to 0.9M visits/mo [3p] | Alive |
| Narro | Feeds of only the profiles you choose | X, Instagram, TikTok, Facebook, YouTube, LinkedIn. No algorithm, no ads [v] [AlternativeTo](https://alternativeto.net/software/narro/about/). Method not stated (probably scraping) | Not public | Small, new (2026) | Alive |
| Onefeed! | One timeline, no account needed | Reddit, X, YouTube, Bluesky, Mastodon, Telegram, HN, RSS (public scraping) [v] [App Store](https://apps.apple.com/us/app/-/id6763710264) | $0.99 sub | 4 ratings | Alive, tiny |
| SocialBoard, 1Feed | Follow creators across platforms | Public creator content [v] [Product Hunt](https://www.producthunt.com/posts/socialboard) | n/a | Product Hunt launches | Alive, small |
| Doomscrollr | Creator-owned chronological homepage (supply side, not reader) | Pulls creator's own YouTube, Instagram, Substack, Shopify [v] | Freemium, no ads | 5,000+ signups at launch; angel funded [v] [Tubefilter](https://www.tubefilter.com/2025/12/29/doomscrollr-social-platform-launch-interview-founders/) | Alive (Dec 2025) |
| Flipboard Surf | "Browser for the open social web", custom feeds | Bluesky, Mastodon, Threads, Pixelfed, PeerTube, RSS, YouTube, podcasts. Publishes feeds to Bluesky [v] [TechCrunch](https://techcrunch.com/2025/05/22/open-social-web-browser-surf-makes-it-easier-for-anyone-to-build-custom-feeds) | Free, beta [v] | Hundreds of feeds in Bluesky directory | Alive, beta |
| Bluesky custom feeds | User-built algorithms on ATProto | Bluesky only, open protocol [v] [atproto.com](https://atproto.com/guides/feeds) | Free | ~46M registered, ~10.4M mobile MAU (Jun 2026, down 27% YoY) [v] [TechCrunch](https://techcrunch.com/2026/08/11/blueskys-active-user-base-is-shrinking-as-its-focus-expands-beyond-the-app/) | Alive |
| Readwise Reader | Read-later + RSS + YouTube + newsletters | RSS, email, YouTube transcripts | $9.99/mo annual, $12.99 monthly [v] [readless](https://www.readless.app/blog/readwise-reader-pricing-2026) | ~4M registered [3p] [Fueler](https://fueler.io/blog/readwise-usage-revenue-valuation-growth-statistics) | Alive |
| Inoreader | Power RSS reader | RSS, some social via feeds | Pro $7.50/mo annual [v] [inoreader.com/pricing](https://inoreader.com/pricing) | n/a | Alive |
| Feedly | RSS + AI for pros | RSS | Pro ~$5/mo annual [3p] | ~14 to 15M users [3p] | Alive |
| NetNewsWire | Free open-source RSS (Apple) | RSS only | Free [mem] | n/a | Alive |
| Particle | AI news summaries | Publisher partners | Freemium | $15.3M raised, last round Jun 2024 [v] [CB Insights](https://www.cbinsights.com/company/particle-7/financials); 200 to 500K MAU [3p] | Alive |
| Unhook | Hides YouTube recs and Shorts | Browser extension, DOM hiding | Free | ~800K Chrome users, 4.9 stars [v] [Chrome store](https://chrome.google.com/webstore/detail/khncfooichmfjbepaaaebmommgaepoid) | Alive |
| News Feed Eradicator | Replaces feeds with a quote | Extension | Free | ~200K users [v] [Chrome store](https://chrome.google.com/webstore/detail/fjcldmjmjhkklehbacihaiopjklihlgg) | Alive |
| FreeTube / NewPipe | YouTube clients, local subscriptions, no recs | Scraping YouTube | Free, OSS [mem] | n/a | Alive, often broken by YouTube changes [mem] |
| Artifact | AI-personalized news | Publishers | Free | Stalled at ~12K new installs/mo by Oct 2023 [v] | Shut down Jan 2024. Systrom: market "isn't big enough" [v] [TechCrunch](https://techcrunch.com/2024/01/12/instagram-co-founders-news-aggregation-startup-artifact-to-shut-down) |
| Pocket | Read-later | Web saves | Freemium | Large, 10M+ [mem] | Shut down 8 Jul 2025. Mozilla refocused on Firefox [v] [TechCrunch](https://techcrunch.com/2025/05/22/mozilla-is-shutting-down-read-it-later-app-pocket) |

**Why the dead ones died.** Artifact: ad and VC model needed scale that a news reader could not reach. Pocket: parent company chose other priorities, not a product failure. Older social aggregators (Social Stream etc.): Instagram closed third-party feed access in 2016 and the products broke [v] ([PressReader](https://www.pressreader.com/australia/mac-life/20160823/284855120088449)). Platform access is the main cause of death in this category.

### Platform access in 2026 (decides what Curated Feed can show)

| Platform | Official route | Cost and limits |
|---|---|---|
| YouTube | Channel RSS `videos.xml` | Free, ~15 latest videos, short 404 outages since Dec 2025 [v] ([Google forum](https://discuss.ai.google.dev/t/youtube-rss-feed-endpoint-returns-404-errors/113379)) |
| X | Pay-per-use API | $0.005 per post read; $200 Basic tier retired Jun 2026 [v] ([docs.x.com](https://docs.x.com/x-api/getting-started/pricing)). 100 creators x 10 posts/day = ~$150/user/mo at worst |
| Instagram | Graph API Business Discovery only; Basic Display died Dec 2024 [v] ([Meta](https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api)) | Business and creator accounts only, no personal accounts |
| Threads | Public profile and post lookup, needs advanced access, profiles with 100+ followers, 1,000 req/24h [v] ([Meta docs](https://developers.facebook.com/docs/threads/threads-profiles)) | Free, gated |
| Bluesky, Mastodon | Open protocols | Free |

## 2. Demand signals

- Unhook (800K) + News Feed Eradicator (200K) = ~1M people install a tool only to delete algorithmic feeds [v]. This is the clearest proof of demand.
- 59% of Gen Z say they would like to go back to dumbphones (WhistleOut) [3p] ([Android Authority](https://cellphoneplans.androidauthority.com/CellPhones/Guides/gen-z-dumbphones)). Dumbphone sales +25% in 2025 (Statista, secondhand) [3p] ([WebProNews](https://www.webpronews.com/dumbphones-surge-in-2026-boosting-focus-amid-digital-overload)). Light Phone: 100K+ users [v] ([SlashGear](https://www.slashgear.com/2228810/gen-z-bringing-back-dumb-phones/)).
- 94% of Gen Z and Millennials have thought about cutting online time (Ipsos Doxa, n=3,500) [3p]. 7% of 18 to 29 year olds use no social media; average platforms per adult is falling [v] ([Axios, May 2026](https://axios.com/2026/05/07/gen-z-leads-drive-away-from-social-media)).
- ~31% of US adults doomscroll regularly (Morning Consult 2024) [v] ([Morning Consult](https://pro.morningconsult.com/analysis/doomscrolling-impact-users-mood-2024)).
- **Counter-signal:** YouGov: 18 to 29 year olds prefer algorithmic feeds 43% vs 31% chronological. Light users (<1h/day) prefer chronological 54% vs 18% [v] ([YouGov](https://yougov.com/en-us/articles/55416-frequent-social-media-users-are-more-likely-to-prefer-the-algorithm-to-chronological-feeds)). The target user is the intentional, light, often older user, not the heavy scroller.
- 69 to 71% of Americans (both parties) say social media companies have too much political power (Pew, Nov 2026) [v] ([Pew](https://pewresearch.org/short-reads/2026/11/06/majority-of-americans-say-social-media-companies-news-outlets-have-too-much-power-in-politics)).
- Builder demand: many 2025 to 2026 launches of the same idea (Narro, Onefeed!, SocialBoard, 1Feed, Doomscrollr) and blog posts like "Degoogling cost me my YouTube feed, so I made my own" [v] ([philippdubach.com](https://philippdubach.com/posts/degoogling-cost-me-my-youtube-feed-so-i-made-my-own/)). I found no large Reddit or HN thread with numbers. Search-volume data was not available.

## 3. Regulatory tailwinds

- **EU DSA Art. 38:** very large platforms must offer one feed not based on profiling [v] ([text](https://streamlex.eu/articles/dsa-en-art-38/)). Enforcement so far is private: Dutch court ordered Meta to give Instagram users a non-profiled feed; appeal (10 Mar 2026) doubled the max penalty to EUR 10M [v] ([DSA Observatory](https://dsa-observatory.eu/2026/07/30/ineffective-by-design-bits-of-freedom-vs-meta-at-the-forefront-of-enforcing-user-control-for-recommender-systems-under-the-dsa/)). EDRi complaint vs YouTube for a hidden non-profiled option (Mar 2026) [v] ([EDRi](https://edri.org/wp-content/uploads/2026/03/EDRi-DSA-complaint-Youtube.pdf)). No Commission fine on Art. 38 yet.
- **EU DMA:** first review (2026) did **not** extend interoperability to social networks, citing "no clear demand" [v] ([EFF](https://www.eff.org/id/deeplinks/2026/07/european-commission-chooses-keep-eu-users-locked-behind-big-techs-gates)). Headwind: no legal right to pull Instagram or X data.
- **NY SAFE for Kids Act:** final rules 28 Jul 2026, in force 25 Jan 2027. Platforms must turn off addictive (personalized) feeds for minors without parental consent; up to $5,000 per violation [v] ([NY AG](https://ag.ny.gov/press-release/2026/attorney-general-james-and-governor-hochul-release-final-safe-kids-act-rules)).
- **California SB 976:** Ninth Circuit (Sep 2025) let the addictive-feed ban for minors take effect; full enforcement Jan 2027; more appeals running [v] ([EPIC](https://epic.org/ninth-circuit-rejects-netchoices-attack-on-californias-addictive-feed-regulation/)).
- **Open protocols:** ATProto and ActivityPub give free, legal, full access. Threads shares to the fediverse for opted-in users [v]. But Bluesky MAU halved from its late-2024 peak and Mastodon is under 1M MAU [v] ([TechCrunch](https://techcrunch.com/2026/08/11/blueskys-active-user-base-is-shrinking-as-its-focus-expands-beyond-the-app/), [Marketful](https://marketful.com/mastodon-statistics)).

Net: laws make "chronological" a normal, expected option and a strong marketing message. They do not give third parties data access.

## 4. Monetization

| Model | Examples | Price point |
|---|---|---|
| Cheap freemium sub | Reeder, Tapestry, Onefeed! | $1 to $2/mo, $10 to $20/yr |
| Power-user sub | Inoreader, Folo Plus, Readwise | $7.50 to $13/mo, $50 to $120/yr |
| Lifetime | Tapestry | $79.99 |
| Ads / VC scale | Artifact | Failed |
| Free OSS / donations | NetNewsWire, FreeTube, Unhook | $0 |

Churn and cost risks:
- Unit cost: X reads at $0.005 each can cost more than the subscription. X must be capped, paid add-on, or left out.
- Platform breakage (Instagram 2016, Reddit 2023, YouTube RSS 404s) kills features overnight and drives churn.
- Wellbeing users leave once the habit is fixed. A product that reduces time spent has natural churn.
- Low price ceiling: indie competitors sell at $10/yr.

## 5. Gaps Curated Feed can own

1. **Web-first, cross-device.** Tapestry, Reeder, Feeeed and Onefeed! are Apple or iOS only. No strong web app does "chosen creators only" [v].
2. **Creator-first, not feed-first.** RSS readers make users find feed URLs. Gap: "add a person" once, map their YouTube, X, Instagram, Bluesky accounts to one creator card, dedupe cross-posts.
3. **Honest coverage per platform.** No product says clearly which platforms work, how fresh they are, and why. A status view turns platform limits into trust.
4. **Mainstream UX for intentional users.** Folo and Inoreader target power users. The YouGov light-user group (54% prefer chronological) is underserved.
5. **"Done" state.** Show "you're caught up" and stop. No infinite scroll. This fits the wellbeing demand and the DSA/SAFE message.
6. **Video and short-form handling.** Tapestry hides Shorts per feed. Gap: per-creator rules (no Shorts, no reposts, long-form only).

Biggest risk: X and Instagram, the two platforms users want most, are the hardest and costliest to get legally. Start with YouTube RSS, Bluesky, Mastodon, RSS/Substack and podcasts. Treat X and Instagram as later, optional, and capped.
