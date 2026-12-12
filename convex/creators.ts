import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { findImage, normalizeFeedUrl, parseFeed, resolveFeedUrl } from "./lib/feed";
import { platformOf } from "./lib/platforms";
import { applyOutcome, fetchText, postValidator } from "./sources";

const MAX_FOLLOWS = 200;
const PURGE_BATCH = 500;

async function requireUser(ctx: QueryCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError("Sign in to change who you follow.");
  return userId;
}

export const add = action({
  args: { url: v.string() },
  handler: async (ctx, { url }): Promise<{ name: string; creatorId: Id<"creators">; added: boolean }> => {
    // Checked before any fetch; the mutations below resolve the user, since auth carries over to them.
    if (!(await ctx.auth.getUserIdentity())) throw new ConvexError("Sign in to change who you follow.");
    const profileUrl = parseHttpUrl(url);
    const page = await get(profileUrl);
    const resolved = resolveFeedUrl(page.url, page.body);
    if (!resolved) throw new ConvexError("No RSS or Atom feed found on that page.");
    const feedUrl = normalizeFeedUrl(resolved);

    const existing = await ctx.runQuery(internal.creators.byFeed, { feedUrl });
    if (existing) return await ctx.runMutation(internal.creators.subscribe, { creatorId: existing });

    const feedPage = resolved === page.url ? page : await get(feedUrl);
    let feed;
    try {
      feed = parseFeed(feedPage.body);
    } catch {
      throw new ConvexError("That feed could not be read.");
    }
    return await ctx.runMutation(internal.creators.create, {
      profileUrl,
      feedUrl,
      name: feed.title || new URL(profileUrl).hostname,
      avatarUrl: feed.imageUrl ?? (feedPage === page ? undefined : findImage(page.body)),
      posts: feed.posts,
      etag: feedPage.etag,
      lastModified: feedPage.lastModified,
    });
  },
});

function parseHttpUrl(input: string): string {
  const trimmed = input.trim();
  try {
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (u.protocol === "https:" || u.protocol === "http:") return u.href;
  } catch {}
  throw new ConvexError("Paste a full link, such as https://www.youtube.com/@mkbhd.");
}

async function get(url: string) {
  let fetched;
  try {
    fetched = await fetchText(url);
  } catch (e) {
    if (e instanceof ConvexError) throw e;
    throw new ConvexError(`Could not reach ${new URL(url).hostname}.`);
  }
  const { res, body } = fetched;
  if (res.status !== 200) throw new ConvexError(`${new URL(fetched.url).hostname} answered HTTP ${res.status}.`);
  return {
    url: fetched.url,
    body,
    etag: res.headers.get("etag") ?? undefined,
    lastModified: res.headers.get("last-modified") ?? undefined,
  };
}

export const byFeed = internalQuery({
  args: { feedUrl: v.string() },
  handler: async (ctx, { feedUrl }) =>
    (await ctx.db.query("sources").withIndex("by_feedUrl", (q) => q.eq("feedUrl", feedUrl)).unique())?.creatorId ?? null,
});

export const subscribe = internalMutation({
  args: { creatorId: v.id("creators") },
  handler: async (ctx, { creatorId }) => follow(ctx, await requireUser(ctx), creatorId),
});

export const create = internalMutation({
  args: {
    profileUrl: v.string(),
    feedUrl: v.string(),
    name: v.string(),
    avatarUrl: v.optional(v.string()),
    posts: v.array(postValidator),
    etag: v.optional(v.string()),
    lastModified: v.optional(v.string()),
  },
  handler: async (ctx, { profileUrl, feedUrl, name, avatarUrl, posts, etag, lastModified }) => {
    const userId = await requireUser(ctx);
    // Re-check inside the transaction: two adds of the same feed must end with one source.
    const existing = await ctx.db.query("sources").withIndex("by_feedUrl", (q) => q.eq("feedUrl", feedUrl)).unique();
    if (existing) return await follow(ctx, userId, existing.creatorId);
    const creatorId = await ctx.db.insert("creators", { name, avatarUrl });
    const sourceId = await ctx.db.insert("sources", {
      creatorId,
      platform: platformOf(feedUrl),
      profileUrl,
      feedUrl,
      nextFetchAt: Date.now(),
      failures: 0,
    });
    await applyOutcome(ctx, (await ctx.db.get(sourceId))!, { kind: "posts", posts, etag, lastModified });
    return await follow(ctx, userId, creatorId);
  },
});

async function follow(ctx: MutationCtx, userId: Id<"users">, creatorId: Id<"creators">) {
  const creator = await ctx.db.get(creatorId);
  if (!creator) throw new ConvexError("That creator no longer exists.");
  const already = await ctx.db
    .query("subscriptions")
    .withIndex("by_user", (q) => q.eq("userId", userId).eq("creatorId", creatorId))
    .unique();
  if (!already) {
    const count = (await ctx.db.query("subscriptions").withIndex("by_user", (q) => q.eq("userId", userId)).take(MAX_FOLLOWS)).length;
    if (count >= MAX_FOLLOWS) throw new ConvexError(`You can follow at most ${MAX_FOLLOWS} creators.`);
    await ctx.db.insert("subscriptions", { userId, creatorId });
    // A source nobody followed was parked; fetch it soon now that someone does.
    for (const source of await ctx.db.query("sources").withIndex("by_creator", (q) => q.eq("creatorId", creatorId)).collect()) {
      if (source.nextFetchAt > Date.now() + 60_000 && source.failures === 0) await ctx.db.patch(source._id, { nextFetchAt: Date.now() });
    }
  }
  return { name: creator.name, creatorId, added: !already };
}

// Signed out, the list is empty.
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    const subs = userId ? await ctx.db.query("subscriptions").withIndex("by_user", (q) => q.eq("userId", userId)).collect() : [];
    const creators = await Promise.all(
      subs.map(async ({ creatorId }) => {
        const creator = (await ctx.db.get(creatorId))!;
        const source = (await ctx.db.query("sources").withIndex("by_creator", (q) => q.eq("creatorId", creatorId)).first())!;
        return {
          _id: creator._id,
          name: creator.name,
          avatarUrl: creator.avatarUrl,
          platform: source.platform,
          profileUrl: source.profileUrl,
          lastError: source.failures > 0 ? (source.lastError ?? "Feed failing") : undefined,
        };
      }),
    );
    return creators.sort((a, b) => a.name.localeCompare(b.name));
  },
});

// Unsubscribe the caller. The last unsubscribe deletes the creator, so nobody else's follow is touched.
export const remove = mutation({
  args: { creatorId: v.id("creators") },
  handler: async (ctx, { creatorId }) => {
    const userId = await requireUser(ctx);
    const sub = await ctx.db
      .query("subscriptions")
      .withIndex("by_user", (q) => q.eq("userId", userId).eq("creatorId", creatorId))
      .unique();
    if (!sub) return;
    await ctx.db.delete(sub._id);
    await ctx.scheduler.runAfter(0, internal.creators.purge, { creatorId });
  },
});

// Deletes posts in batches, then the sources and the creator. Stops if anyone follows it again meanwhile.
export const purge = internalMutation({
  args: { creatorId: v.id("creators") },
  handler: async (ctx, { creatorId }) => {
    if (await ctx.db.query("subscriptions").withIndex("by_creator", (q) => q.eq("creatorId", creatorId)).first()) return;
    const posts = await ctx.db.query("posts").withIndex("by_creator_published", (q) => q.eq("creatorId", creatorId)).take(PURGE_BATCH);
    for (const post of posts) await ctx.db.delete(post._id);
    if (posts.length === PURGE_BATCH) {
      await ctx.scheduler.runAfter(0, internal.creators.purge, { creatorId });
      return;
    }
    for (const source of await ctx.db.query("sources").withIndex("by_creator", (q) => q.eq("creatorId", creatorId)).collect()) {
      await ctx.db.delete(source._id);
    }
    if (await ctx.db.get(creatorId)) await ctx.db.delete(creatorId);
  },
});
