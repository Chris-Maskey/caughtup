import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";

const PAGE = 30;

// Signed out, nobody is followed, so the feed and the summary are empty.
async function followedIds(ctx: QueryCtx): Promise<Id<"creators">[]> {
  const userId = await getAuthUserId(ctx);
  if (!userId) return [];
  const subs = await ctx.db.query("subscriptions").withIndex("by_user", (q) => q.eq("userId", userId)).collect();
  return subs.map((s) => s.creatorId);
}

// No feed table: read the newest posts of each followed creator, merge, sort. Cost grows with follows, not users.
export const feed = query({
  args: {
    creatorId: v.optional(v.id("creators")),
    cursor: v.optional(v.object({ publishedAt: v.number(), id: v.id("posts") })),
  },
  handler: async (ctx, { creatorId, cursor }) => {
    // A filter narrows the caller's own follows; it cannot reach a creator they do not follow.
    const ids = (await followedIds(ctx)).filter((id) => !creatorId || id === creatorId);
    const perCreator = await Promise.all(
      ids.map((id) =>
        ctx.db
          .query("posts")
          .withIndex("by_creator_published", (q) =>
            cursor ? q.eq("creatorId", id).lte("publishedAt", cursor.publishedAt) : q.eq("creatorId", id),
          )
          .order("desc")
          .take(PAGE + 1),
      ),
    );
    // Order is (publishedAt desc, _id desc); the cursor is the last post already shown.
    const merged = perCreator
      .flat()
      .filter((p) => !cursor || p.publishedAt < cursor.publishedAt || p._id < cursor.id)
      .sort((a, b) => b.publishedAt - a.publishedAt || (a._id < b._id ? 1 : -1));
    const posts = merged.slice(0, PAGE).map(({ _id, creatorId, platform, url, title, text, thumbnailUrl, publishedAt }) => ({
      _id,
      creatorId,
      platform,
      url,
      title,
      text,
      thumbnailUrl,
      publishedAt,
    }));
    const last = posts.at(-1);
    const more = merged.length > PAGE || perCreator.some((rows) => rows.length > PAGE);
    return { posts, cursor: more && last ? { publishedAt: last.publishedAt, id: last._id } : null };
  },
});

// For the greeting: posts published since `since`, and how many creators posted them.
export const summary = query({
  args: { since: v.number() },
  handler: async (ctx, { since }) => {
    const counts = await Promise.all(
      (await followedIds(ctx)).map(async (id) =>
        (
          await ctx.db
            .query("posts")
            .withIndex("by_creator_published", (q) => q.eq("creatorId", id).gte("publishedAt", since))
            .take(100)
        ).length,
      ),
    );
    return { posts: counts.reduce((a, b) => a + b, 0), creators: counts.filter(Boolean).length };
  },
});
