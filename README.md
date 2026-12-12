# Caught Up

Follow specific creators and read only their posts, newest first, in one feed that ends at "You're all caught up". No algorithm, no suggestions, no ads. Design notes are in `CONTEXT.md`.

Live at https://caughtup-beta.vercel.app. Sign in with Google or a passkey.

## Run it

Needs Node 22+ and pnpm.

```bash
pnpm install
pnpm convex   # terminal 1: local Convex backend, no account (CONVEX_AGENT_MODE=anonymous convex dev)
pnpm dev      # terminal 2: the app at http://localhost:5173
```

The first `pnpm convex` stops until four variables are set. Without real Google credentials, set placeholders once. Passkey sign-in then works, and the Google button opens Google, which rejects the placeholder client:

```bash
npx convex env set AUTH_GOOGLE_CLIENT_ID placeholder-not-a-real-client
npx convex env set AUTH_GOOGLE_CLIENT_SECRET placeholder-not-a-real-secret
npx convex env set SITE_URL http://localhost:5173
npx convex env set RP_ID localhost
```

Sign in with a username and a passkey, or with Google. Click "Add creator" and paste a profile link. Press `j` and `k` to move between posts, and `o` to open one.

## Sign-in setup

Sign-in uses [Convex Auth](https://docs.convex.dev/auth/convex-auth) 2.x (`convex/auth.ts`, `convex/convex.config.ts`). The deployment signs its own tokens, so there is no JWT key to generate.

Environment variables on the Convex deployment (`npx convex env set NAME value`):

| Variable | Needed | Value |
|---|---|---|
| `AUTH_GOOGLE_CLIENT_ID` | Yes | The OAuth client ID from Google Cloud |
| `AUTH_GOOGLE_CLIENT_SECRET` | Yes | The OAuth client secret from Google Cloud |
| `SITE_URL` | Yes | The frontend origin: `http://localhost:5173` locally, for example `https://caughtup.vercel.app` in production. Sign-in returns here, and passkeys are accepted only from this origin. |
| `RP_ID` | Yes | The frontend domain: `localhost` locally, for example `caughtup.vercel.app` in production. |

All four are declared required in `convex/convex.config.ts`, so Convex refuses to delete them. Passkeys are bound to `RP_ID` for good: set `RP_ID` and `SITE_URL` on the production deployment before anyone signs up there.

If a deploy fails with `allowedRedirectOrigins entry is not a valid http(s) origin: "undefined"`, `SITE_URL` is not set on that deployment.

### Google OAuth

1. Get the deployment's site URL: `npx convex env get CONVEX_SITE_URL`. For the local backend it is `http://127.0.0.1:3211`; for a cloud deployment it looks like `https://happy-animal-123.convex.site`.
2. In [Google Cloud Console](https://console.cloud.google.com/), choose or create a project. Under **Google Auth Platform**, set up the consent screen (app name, support email; audience **External**), and add yourself as a test user while the app is in testing.
3. Under **Clients**, create an OAuth client of type **Web application**. Add this **Authorized redirect URI**: `<CONVEX_SITE_URL>/oauth/google/callback`, for example `https://happy-animal-123.convex.site/oauth/google/callback`. Add one URI for each deployment that offers Google sign-in. JavaScript origins are not needed: the callback runs on the Convex site, not on the frontend.
4. Copy the client ID and secret into the deployment, then point it at your frontend:

```bash
npx convex env set AUTH_GOOGLE_CLIENT_ID <client id>
npx convex env set AUTH_GOOGLE_CLIENT_SECRET <client secret>
npx convex env set SITE_URL https://caughtup.example
npx convex env set RP_ID caughtup.example
```

Never commit the secret. It lives only in the Convex deployment's environment.

## Checks

```bash
pnpm test          # parser, feed-link finder and URL check (test/feed.test.ts); sign-in rules,
                   # per-user isolation, shared creators, purge and cap with convex-test (test/subscriptions.test.ts)
pnpm typecheck     # app and Convex functions
pnpm build         # production build
scripts/e2e.sh     # needs `pnpm convex` running: adds 4 creators, refetches, checks for duplicates and order
```

## Supported

Any page that links its feed with `<link rel="alternate" type="application/rss+xml">` (or `atom+xml`), or a direct RSS or Atom URL:

| Platform | Paste | Notes |
|---|---|---|
| YouTube | `youtube.com/@handle` | Last 15 videos |
| Bluesky | `bsky.app/profile/handle` | Text only, no images |
| Mastodon | `instance/@user` | |
| Substack, blogs, podcasts | the site URL or its feed URL | |

The platform only picks the badge (`convex/lib/platforms.ts`). Every source goes through the same path: find the feed link, fetch it with `If-None-Match` and `If-Modified-Since`, parse it in `convex/lib/feed.ts` (pure, no Convex code), and upsert posts on `(sourceId, externalId)`.

A cron runs every minute and fetches due sources: every 15 minutes if the source posted in the last day, every hour if in the last week, otherwise every 6 hours. It backs off after errors and stops after 10 failures in a row. A creator whose feed fails shows a "Feed failing" badge. `npx convex run sources:failing` lists failing sources. A daily cron deletes posts older than 90 days.

## Out of scope

- X, Instagram, Threads, TikTok, Reddit, LinkedIn: no free, usable API. No scrapers, no paid APIs.
- Linking a Google account and a passkey account that belong to one person, and managing passkeys (add, rename, remove).
- A mobile app, YouTube push updates (WebSub), one creator with several accounts, and per-creator rules.
- Deleting a post when the source deletes it. A feed lists only recent items, so a missing item does not prove it was deleted.
