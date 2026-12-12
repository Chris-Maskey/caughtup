import { ConvexError, v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { isPublicHttpUrl, nextFetchDelay, parseFeed, readCapped } from "./lib/feed";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const RETENTION = 90 * DAY;
const BATCH = 100;
const PER_HOST = 10;
const LEASE = 10 * MINUTE;
const MAX_REDIRECTS = 5;
const MAX_BODY = 5 * 1024 * 1024;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export const postValidator = v.object({
  externalId: v.string(),
  url: v.string(),
  title: v.string(),
  text: v.optional(v.string()),
  thumbnailUrl: v.optional(v.string()),
  publishedAt: v.number(),
});

export const outcomeValidator = v.union(
  v.object({
    kind: v.literal("posts"),
    posts: v.array(postValidator),
    etag: v.optional(v.string()),
    lastModified: v.optional(v.string()),
  }),
  v.object({ kind: v.literal("notModified") }),
  v.object({ kind: v.literal("error"), error: v.string() }),
);
type Outcome = Infer<typeof outcomeValidator>;

// Every hop is checked, so a public URL cannot redirect the server to a private one.
export async function fetchText(input: string, headers: Record<string, string> = {}) {
  let url = input;
  for (let hop = 0; ; hop++) {
    if (!isPublicHttpUrl(url)) throw new ConvexError("Curated Feed only reads public web addresses.");
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/html;q=0.8, */*;q=0.5",
        ...headers,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && res.status !== 304 && location) {
      if (hop === MAX_REDIRECTS) throw new ConvexError(`${new URL(input).hostname} redirects too many times.`);
      url = new URL(location, url).href;
      continue;
    }
    const body = res.status === 200 ? await readCapped(res, MAX_BODY) : "";
    if (body === null) throw new ConvexError(`${new URL(url).hostname} sent more than 5 MB.`);
    return { res, url, body };
  }
}

export const get = internalQuery({
  args: { sourceId: v.id("sources") },
  handler: (ctx, { sourceId }) => ctx.db.get(sourceId),
});

export const fetchSource = internalAction({
  args: { sourceId: v.id("sources") },
  handler: async (ctx, { sourceId }) => {
    const source = await ctx.runQuery(internal.sources.get, { sourceId });
    if (!source) return;
    const outcome = await fetchOutcome(source);
    console.log(`fetch ${source.feedUrl}: ${outcome.kind === "posts" ? `${outcome.posts.length} posts` : outcome.kind === "error" ? `error ${outcome.error}` : "not modified"}`);
    await ctx.runMutation(internal.sources.record, { sourceId, outcome });
  },
});

async function fetchOutcome(source: Doc<"sources">): Promise<Outcome> {
  try {
    const conditional: Record<string, string> = {};
    if (source.etag) conditional["If-None-Match"] = source.etag;
    if (source.lastModified) conditional["If-Modified-Since"] = source.lastModified;
    const { res, body } = await fetchText(source.feedUrl, conditional);
    if (res.status === 304) return { kind: "notModified" };
    if (res.status !== 200) return { kind: "error", error: `HTTP ${res.status}` };
    const feed = parseFeed(body);
    if (feed.skipped.length) console.warn(`Skipped items in ${source.feedUrl}`, feed.skipped);
    return {
      kind: "posts",
      posts: feed.posts,
      etag: res.headers.get("etag") ?? undefined,
      lastModified: res.headers.get("last-modified") ?? undefined,
    };
  } catch (e) {
    return { kind: "error", error: (e instanceof Error ? e.message : String(e)).slice(0, 200) };
  }
}

export const record = internalMutation({
  args: { sourceId: v.id("sources"), outcome: outcomeValidator },
  handler: async (ctx, { sourceId, outcome }) => {
    const source = await ctx.db.get(sourceId);
    if (source) await applyOutcome(ctx, source, outcome);
  },
});

// Every write is keyed, so a retried or repeated fetch converges to the same rows.
export async function applyOutcome(ctx: MutationCtx, source: Doc<"sources">, outcome: Outcome) {
  const now = Date.now();
  const failures = outcome.kind === "error" ? source.failures + 1 : 0;
  let lastPostAt = source.lastPostAt;
  if (outcome.kind === "posts") {
    for (const post of outcome.posts) {
      if (post.publishedAt < now - RETENTION) continue;
      lastPostAt = Math.max(lastPostAt ?? 0, post.publishedAt);
      const existing = await ctx.db
        .query("posts")
        .withIndex("by_source_external", (q) => q.eq("sourceId", source._id).eq("externalId", post.externalId))
        .unique();
      const doc = { ...post, sourceId: source._id, creatorId: source.creatorId, platform: source.platform };
      if (!existing) await ctx.db.insert("posts", doc);
      else if (changed(existing, doc)) await ctx.db.replace(existing._id, doc);
    }
  }
  const delay = nextFetchDelay(lastPostAt, failures, now);
  await ctx.db.patch(source._id, {
    failures,
    lastError: outcome.kind === "error" ? outcome.error : undefined,
    lastFetchedAt: now,
    lastPostAt,
    // Random offset so sources added together do not fetch together.
    nextFetchAt: Number.isFinite(delay) ? now + delay + Math.random() * delay * 0.1 : Number.MAX_SAFE_INTEGER,
    ...(outcome.kind === "posts" ? { etag: outcome.etag, lastModified: outcome.lastModified } : {}),
  });
}

function changed(a: Doc<"posts">, b: Infer<typeof postValidator>) {
  return a.url !== b.url || a.title !== b.title || a.text !== b.text || a.thumbnailUrl !== b.thumbnailUrl || a.publishedAt !== b.publishedAt;
}

export const dispatch = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const due = await ctx.db.query("sources").withIndex("by_nextFetchAt", (q) => q.lte("nextFetchAt", now)).take(BATCH);
    const perHost = new Map<string, number>();
    for (const source of due) {
      const followed = await ctx.db.query("subscriptions").withIndex("by_creator", (q) => q.eq("creatorId", source.creatorId)).first();
      if (!followed) {
        await ctx.db.patch(source._id, { nextFetchAt: now + 6 * 60 * MINUTE });
        continue;
      }
      const host = new URL(source.feedUrl).hostname;
      const n = perHost.get(host) ?? 0;
      if (n >= PER_HOST) {
        await ctx.db.patch(source._id, { nextFetchAt: now + MINUTE });
        continue;
      }
      perHost.set(host, n + 1);
      // The lease keeps the next cron run from fetching it again while this fetch is in flight.
      await ctx.db.patch(source._id, { nextFetchAt: now + LEASE });
      await ctx.scheduler.runAfter(n * 2000, internal.sources.fetchSource, { sourceId: source._id });
    }
    return due.length;
  },
});

export const prune = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db.query("posts").withIndex("by_published", (q) => q.lt("publishedAt", Date.now() - RETENTION)).take(500);
    for (const post of old) await ctx.db.delete(post._id);
    if (old.length === 500) await ctx.scheduler.runAfter(0, internal.sources.prune, {});
  },
});

// shortcut: scans every source; add an index on failures when sources pass a few thousand.
export const failing = internalQuery({
  args: {},
  handler: async (ctx) =>
    (await ctx.db.query("sources").collect())
      .filter((s) => s.failures > 0)
      .map(({ feedUrl, failures, lastError, lastFetchedAt }) => ({ feedUrl, failures, lastError, lastFetchedAt })),
});
