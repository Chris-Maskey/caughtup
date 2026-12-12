import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findFeedLink, nextFetchDelay, parseFeed, resolveFeedUrl } from "../convex/lib/feed";
import { platformOf } from "../convex/lib/platforms";

const fixture = (name: string) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");

const feeds = [
  { file: "youtube.xml", title: "Marques Brownlee", url: /^https:\/\/www\.youtube\.com\//, thumbnails: true },
  { file: "bluesky.xml", title: "Jay 🦋", url: /^https:\/\/bsky\.app\/profile\/jay\.bsky\.team\/post\//, thumbnails: false },
  { file: "mastodon.xml", title: "Eugen Rochko", url: /^https:\/\/mastodon\.social\/@Gargron\//, thumbnails: true },
  { file: "platformer.xml", title: "Platformer", url: /^https:\/\/www\.platformer\.news\//, thumbnails: true },
];

describe("parseFeed", () => {
  it.each(feeds)("normalizes $file to the post shape", ({ file, title, url, thumbnails }) => {
    const feed = parseFeed(fixture(file));
    expect(feed.title).toBe(title);
    expect(feed.skipped).toEqual([]);
    expect(feed.posts.length).toBeGreaterThan(0);
    for (const post of feed.posts) {
      expect(post.externalId).toBeTruthy();
      expect(post.url).toMatch(url);
      expect(typeof post.title).toBe("string");
      expect(post.title || post.text).toBeTruthy();
      expect(post.text ?? "").not.toMatch(/<[a-z/][^>]*>|&(amp|lt|gt|#\d+|#x[\da-f]+);/i);
      expect(post.publishedAt).toBeGreaterThan(Date.UTC(2005, 0));
      expect(post.publishedAt).toBeLessThan(Date.UTC(2027, 0));
    }
    expect(new Set(feed.posts.map((p) => p.externalId)).size).toBe(feed.posts.length);
    expect(feed.posts.some((p) => p.thumbnailUrl)).toBe(thumbnails);
  });

  it("reads the first YouTube entry exactly", () => {
    expect(parseFeed(fixture("youtube.xml")).posts[0]).toEqual({
      externalId: "E-LHnS-93Do",
      url: "https://www.youtube.com/shorts/E-LHnS-93Do",
      title: "10Gbps!",
      text: "MKBHQ Internet",
      thumbnailUrl: "https://i2.ytimg.com/vi/E-LHnS-93Do/hqdefault.jpg",
      publishedAt: Date.parse("2026-12-09T19:40:07+00:00"),
    });
  });

  it("parses Bluesky dates without weekday or seconds", () => {
    expect(parseFeed(fixture("bluesky.xml")).posts[0]?.publishedAt).toBe(Date.UTC(2026, 10, 27, 6, 31));
  });

  it("skips a bad item and keeps the rest", () => {
    const feed = parseFeed(
      `<rss><channel><title>T</title><item><title>No link</title><guid>1</guid><pubDate>Thu, 10 Dec 2026 01:20:31 +0000</pubDate></item><item><title>Ok</title><link>https://x.test/2</link><pubDate>Thu, 10 Dec 2026 01:20:31 +0000</pubDate></item></channel></rss>`,
    );
    expect(feed.posts.map((p) => p.title)).toEqual(["Ok"]);
    expect(feed.skipped).toEqual(["1: no link"]);
  });
});

describe("feed discovery", () => {
  it("finds the feed link in a real profile page", () => {
    expect(findFeedLink(fixture("youtube-profile.html"), "https://www.youtube.com/@mkbhd")).toBe(
      "https://www.youtube.com/feeds/videos.xml?channel_id=UCBJycsmduvYEL83R_U4JriQ",
    );
  });

  it("resolves relative and atom links", () => {
    const html = `<head><link rel="stylesheet" href="/a.css"><link type='application/atom+xml' href='/feed.atom' rel='alternate'></head>`;
    expect(resolveFeedUrl("https://blog.test/about", html)).toBe("https://blog.test/feed.atom");
    expect(resolveFeedUrl("https://blog.test/", "<html><body>no feed</body></html>")).toBeNull();
  });

  it("passes a direct feed URL through", () => {
    expect(resolveFeedUrl("https://mastodon.social/@Gargron.rss", fixture("mastodon.xml"))).toBe("https://mastodon.social/@Gargron.rss");
    expect(resolveFeedUrl("https://www.youtube.com/feeds/videos.xml?channel_id=x", fixture("youtube.xml"))).toBe(
      "https://www.youtube.com/feeds/videos.xml?channel_id=x",
    );
  });

  it("picks the badge from the feed URL", () => {
    expect(platformOf("https://www.youtube.com/feeds/videos.xml?channel_id=x")).toBe("youtube");
    expect(platformOf("https://bsky.app/profile/did:plc:x/rss")).toBe("bluesky");
    expect(platformOf("https://mastodon.social/@Gargron.rss")).toBe("mastodon");
    expect(platformOf("https://medium.com/feed/@someone")).toBe("rss");
    expect(platformOf("https://www.platformer.news/rss/")).toBe("rss");
  });
});

describe("nextFetchDelay", () => {
  const now = Date.UTC(2026, 11, 11);
  it("polls active sources often, quiet ones rarely, and backs off on failure", () => {
    expect(nextFetchDelay(now - 3_600_000, 0, now)).toBe(15 * 60_000);
    expect(nextFetchDelay(now - 3 * 86_400_000, 0, now)).toBe(3_600_000);
    expect(nextFetchDelay(undefined, 0, now)).toBe(6 * 3_600_000);
    expect(nextFetchDelay(now, 2, now)).toBe(60 * 60_000);
    expect(nextFetchDelay(now, 10, now)).toBe(Infinity);
  });
});
