// @vitest-environment edge-runtime
import authTest from "@convex-dev/auth/test";
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, components } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.*s");

// Each URL serves its own small RSS feed, so adds never touch the network.
const fetchSpy = vi.fn(async (input: string | URL | Request) => {
  const host = new URL(String(input)).hostname;
  const items = [1, 2, 3]
    .map((i) => `<item><guid>${host}-${i}</guid><link>https://${host}/${i}</link><title>${host} post ${i}</title><pubDate>${new Date(Date.now() - i * 60_000).toUTCString()}</pubDate></item>`)
    .join("");
  return new Response(`<rss><channel><title>${host}</title>${items}</channel></rss>`);
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchSpy);
  fetchSpy.mockClear();
  // The backend always sets it; Convex Auth checks token issuers against it.
  vi.stubEnv("CONVEX_CLOUD_URL", "https://test.convex.cloud");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function setup() {
  const t = convexTest(schema, modules);
  authTest.registerCore(t);
  // A real session in the auth component, so getAuthUserId resolves it like any sign-in.
  const signIn = async () => {
    const userId = await t.run((ctx) => ctx.db.insert("users", {}));
    const tokens = await t.run((ctx) =>
      ctx.runMutation(components.auth.public._internal_dangerous_signIn, {
        claims: { method: "test", profile: {} },
        componentPath: "test",
        userId,
        accessTokenTtlSeconds: 3600,
        refreshInactivityTimeoutSeconds: 86_400,
        sessionMaxLifetimeSeconds: 86_400,
      }),
    );
    return t.withIdentity(authTest.sessionIdentity(tokens));
  };
  return { t, signIn };
}

const titles = (feed: { posts: { title: string }[] }) => feed.posts.map((p) => p.title);

describe("signed out", () => {
  it("sees an empty feed and cannot add or remove, and nothing is fetched", async () => {
    const { t, signIn } = setup();
    const a = await signIn();
    const { creatorId } = await a.action(api.creators.add, { url: "https://alice.test/" });
    fetchSpy.mockClear();

    expect(await t.query(api.posts.feed, {})).toEqual({ posts: [], cursor: null });
    expect(await t.query(api.posts.feed, { creatorId })).toEqual({ posts: [], cursor: null });
    expect(await t.query(api.creators.list, {})).toEqual([]);
    expect(await t.query(api.posts.summary, { since: 0 })).toEqual({ posts: 0, creators: 0 });
    expect(await t.query(api.users.me, {})).toBeNull();
    await expect(t.action(api.creators.add, { url: "https://bob.test/" })).rejects.toBeInstanceOf(ConvexError);
    await expect(t.mutation(api.creators.remove, { creatorId })).rejects.toBeInstanceOf(ConvexError);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await a.query(api.creators.list, {})).toHaveLength(1);
  });
});

describe("per-user follows", () => {
  it("never shows one user's creators in another user's feed, list or greeting", async () => {
    const { signIn } = setup();
    const [a, b] = [await signIn(), await signIn()];
    const { creatorId: alice } = await a.action(api.creators.add, { url: "https://alice.test/" });
    await b.action(api.creators.add, { url: "https://bob.test/" });

    expect((await b.query(api.creators.list, {})).map((c) => c.name)).toEqual(["bob.test"]);
    expect(titles(await b.query(api.posts.feed, {}))).toEqual(["bob.test post 1", "bob.test post 2", "bob.test post 3"]);
    expect(await b.query(api.posts.feed, { creatorId: alice })).toEqual({ posts: [], cursor: null });
    expect(await b.query(api.posts.summary, { since: 0 })).toEqual({ posts: 3, creators: 1 });
    expect((await a.query(api.creators.list, {})).map((c) => c.name)).toEqual(["alice.test"]);
  });

  it("shares one source: a second follower reuses it without fetching the feed again", async () => {
    const { t, signIn } = setup();
    const [a, b] = [await signIn(), await signIn()];
    const first = await a.action(api.creators.add, { url: "https://shared.test/" });
    const second = await b.action(api.creators.add, { url: "https://shared.test/" });

    expect(second).toEqual({ ...first, added: true });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(await t.run((ctx) => ctx.db.query("sources").collect())).toHaveLength(1);
  });
});

describe("unfollow", () => {
  async function counts(t: ReturnType<typeof setup>["t"], creatorId: Id<"creators">) {
    return t.run(async (ctx) => ({
      creator: (await ctx.db.get(creatorId)) ? 1 : 0,
      sources: (await ctx.db.query("sources").withIndex("by_creator", (q) => q.eq("creatorId", creatorId)).collect()).length,
      posts: (await ctx.db.query("posts").withIndex("by_creator_published", (q) => q.eq("creatorId", creatorId)).collect()).length,
    }));
  }

  it("leaves a shared creator for the users who still follow it", async () => {
    const { t, signIn } = setup();
    const [a, b] = [await signIn(), await signIn()];
    const { creatorId } = await a.action(api.creators.add, { url: "https://shared.test/" });
    await b.action(api.creators.add, { url: "https://shared.test/" });

    await b.mutation(api.creators.remove, { creatorId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await b.query(api.creators.list, {})).toEqual([]);
    expect((await a.query(api.creators.list, {})).map((c) => c._id)).toEqual([creatorId]);
    expect(titles(await a.query(api.posts.feed, {}))).toHaveLength(3);
    expect(await counts(t, creatorId)).toEqual({ creator: 1, sources: 1, posts: 3 });
  });

  it("cannot remove a creator the caller does not follow", async () => {
    const { t, signIn } = setup();
    const [a, b] = [await signIn(), await signIn()];
    const { creatorId } = await a.action(api.creators.add, { url: "https://alice.test/" });

    await b.mutation(api.creators.remove, { creatorId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await a.query(api.creators.list, {})).toHaveLength(1);
    expect(await counts(t, creatorId)).toEqual({ creator: 1, sources: 1, posts: 3 });
  });

  it("deletes the creator, its sources and its posts on the last unfollow", async () => {
    const { t, signIn } = setup();
    const a = await signIn();
    const { creatorId } = await a.action(api.creators.add, { url: "https://alice.test/" });

    await a.mutation(api.creators.remove, { creatorId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await counts(t, creatorId)).toEqual({ creator: 0, sources: 0, posts: 0 });
    expect(await a.query(api.posts.feed, {})).toEqual({ posts: [], cursor: null });
  });

  it("keeps the creator when someone follows it again before the delete runs", async () => {
    const { t, signIn } = setup();
    const [a, b] = [await signIn(), await signIn()];
    const { creatorId } = await a.action(api.creators.add, { url: "https://alice.test/" });

    await a.mutation(api.creators.remove, { creatorId });
    await b.action(api.creators.add, { url: "https://alice.test/" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect((await b.query(api.creators.list, {})).map((c) => c._id)).toEqual([creatorId]);
    expect(await counts(t, creatorId)).toEqual({ creator: 1, sources: 1, posts: 3 });
  });
});

describe("follow cap", () => {
  it("stops one user at 200 creators without limiting anyone else", async () => {
    const { t, signIn } = setup();
    const [a, b] = [await signIn(), await signIn()];
    await a.action(api.creators.add, { url: "https://first.test/" });
    const aliceId = await t.run(async (ctx) => (await ctx.db.query("subscriptions").first())!.userId);
    await t.run(async (ctx) => {
      for (let i = 1; i < 200; i++) await ctx.db.insert("subscriptions", { userId: aliceId, creatorId: await ctx.db.insert("creators", { name: `c${i}` }) });
    });

    await expect(a.action(api.creators.add, { url: "https://one-more.test/" })).rejects.toBeInstanceOf(ConvexError);
    expect(await b.action(api.creators.add, { url: "https://one-more.test/" })).toMatchObject({ added: true });
  });
});

describe("fetching pasted links", () => {
  it("refuses a public link that redirects to a private address, without fetching it", async () => {
    const { signIn } = setup();
    const a = await signIn();
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data/" } }));

    await expect(a.action(api.creators.add, { url: "https://redirector.test/" })).rejects.toBeInstanceOf(ConvexError);
    expect(fetchSpy.mock.calls.map(([url]) => String(url))).toEqual(["https://redirector.test/"]);
  });

  it("refuses a private address before fetching", async () => {
    const { signIn } = setup();
    const a = await signIn();
    await expect(a.action(api.creators.add, { url: "http://localhost:3210/" })).rejects.toBeInstanceOf(ConvexError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
