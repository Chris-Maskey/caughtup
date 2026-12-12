import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findFeedLink, isPublicHttpUrl, nextFetchDelay, parseFeed, readCapped, resolveFeedUrl } from "../convex/lib/feed";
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

describe("YouTube card text", () => {
  const video = (description: string) =>
    parseFeed(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
<title>Channel</title><entry><id>yt:video:abc</id><yt:videoId>abc</yt:videoId><title>A video</title>
<link rel="alternate" href="https://www.youtube.com/watch?v=abc"/><published>2026-12-11T10:00:00+00:00</published>
<media:group><media:description>${description}</media:description></media:group></entry></feed>`).posts[0]!;

  it("keeps the summary and drops the sponsor read and its link", () => {
    expect(
      video("GPT 6.3 is actually insane.\nAnd I can't believe I'm saying it but OpenAI is back.\nThanks to WorkOS for sponsoring! Check them out here: https://soydev.link/workos").text,
    ).toBe("GPT 6.3 is actually insane.\nAnd I can't believe I'm saying it but OpenAI is back.");
  });

  it("leaves no text when every line is promotion, so the card shows title and thumbnail", () => {
    const post = video("🎥 Watch Side+ FREE with 3-Day Free Trial: https://SidePlus.com\n🍗 Order food NOW at: https://www.eatsides.com/\n#sidemen #challenge\n0:00 Intro");
    expect(post.title).toBe("A video");
    expect(post.text).toBeUndefined();
  });

  it("stops at the first divider or link label, even when no pattern matches the lines after it", () => {
    expect(
      video("We're back and trying to survive another 24 hours in the forest!\n✏️ SUBMIT A #SidemenSunday IDEA HERE\n------\nWhat a journey it's been").text,
    ).toBe("We're back and trying to survive another 24 hours in the forest!");
    expect(video("Can you trust MKBHD videos? Part 2.\n~\nPhone provided by Apple for review.").text).toBe("Can you trust MKBHD videos? Part 2.");
  });

  it("leaves a plain description alone", () => {
    expect(video("We're back and trying to survive another 24 hours in the forest!\nThanks for watching.").text).toBe(
      "We're back and trying to survive another 24 hours in the forest!\nThanks for watching.",
    );
  });
});

describe("long text", () => {
  it("never cuts an emoji in half", () => {
    const description = `${"a".repeat(398)}🎥 Watch now`;
    const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title><item><guid>1</guid><link>https://example.com/1</link>
<pubDate>Fri, 11 Dec 2026 10:00:00 GMT</pubDate><description>${description}</description></item></channel></rss>`;
    const text = parseFeed(feed).posts[0]!.text!;
    expect(text.endsWith("…")).toBe(true);
    expect(text).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });
});

describe("URL safety", () => {
  it.each([
    "https://www.youtube.com/@mkbhd",
    "http://blog.test/feed",
    "https://8.8.8.8/rss",
    "https://172.32.0.1/",
    "https://[2606:4700::1111]/",
  ])("fetches the public address %s", (url) => {
    expect(isPublicHttpUrl(url)).toBe(true);
  });

  it.each([
    "file:///etc/passwd",
    "ftp://blog.test/feed",
    "javascript:alert(1)",
    "not a url",
    "http://localhost:3210/",
    "http://LOCALHOST./",
    "http://app.localhost/",
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://0x7f.1/",
    "http://0.0.0.0/",
    "http://10.1.2.3/",
    "http://172.16.0.1/",
    "http://172.31.255.255/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/",
    "http://[::]/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fd00::1]/",
    "http://[fe80::1]/",
  ])("refuses %s", (url) => {
    expect(isPublicHttpUrl(url)).toBe(false);
  });
});

describe("readCapped", () => {
  it("reads a body within the cap, multi-byte characters across chunks intact", async () => {
    const bytes = new TextEncoder().encode("héllo 🎥");
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes.slice(0, 2));
        c.enqueue(bytes.slice(2));
        c.close();
      },
    });
    expect(await readCapped(new Response(body), 100)).toBe("héllo 🎥");
  });

  it("refuses a body over the cap, by header or by bytes read", async () => {
    expect(await readCapped(new Response("x".repeat(11)), 10)).toBeNull();
    expect(await readCapped(new Response("x", { headers: { "content-length": "11" } }), 10)).toBeNull();
    const endless = new ReadableStream<Uint8Array>({ pull: (c) => c.enqueue(new Uint8Array(4)) });
    expect(await readCapped(new Response(endless), 10)).toBeNull();
  });
});
