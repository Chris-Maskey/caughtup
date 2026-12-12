// Pure feed resolving and parsing. No Convex imports: tested against saved feeds in fixtures/.
import { XMLParser } from "fast-xml-parser";

export type ParsedPost = {
  externalId: string;
  url: string;
  title: string;
  text?: string;
  thumbnailUrl?: string;
  publishedAt: number;
};

export type ParsedFeed = {
  title: string;
  imageUrl?: string;
  posts: ParsedPost[];
  skipped: string[];
};

const TEXT_LIMIT = 400;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
export const MAX_FAILURES = 10;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  parseAttributeValue: false,
  htmlEntities: true,
  isArray: (name) => ["item", "entry", "link", "media:content", "media:thumbnail"].includes(name),
});

export function looksLikeFeed(body: string): boolean {
  return /^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<(rss|feed|rdf:RDF)[\s>]/i.test(body);
}

// The first <link rel="alternate" type="application/rss+xml|atom+xml"> on a page, made absolute.
export function findFeedLink(html: string, baseUrl: string): string | null {
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const attr = (name: string) =>
      tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(2).find((x) => x !== undefined);
    const rel = attr("rel")?.toLowerCase().split(/\s+/) ?? [];
    const type = attr("type")?.toLowerCase();
    const href = attr("href");
    if (rel.includes("alternate") && (type === "application/rss+xml" || type === "application/atom+xml") && href) {
      return new URL(decodeEntities(href), baseUrl).href;
    }
  }
  return null;
}

export function findImage(html: string): string | undefined {
  const m = html.match(/<meta\b[^>]*property\s*=\s*["']og:image["'][^>]*>/i)?.[0].match(/content\s*=\s*["']([^"']+)["']/i);
  return m?.[1] ? decodeEntities(m[1]) : undefined;
}

// Given the body fetched from a user-pasted URL, the feed URL to follow: the URL itself if it is a feed.
export function resolveFeedUrl(url: string, body: string): string | null {
  return looksLikeFeed(body) ? url : findFeedLink(body, url);
}

// Users paste URLs that the server fetches: allow only http(s) to a name or a public IP literal.
// shortcut: a public name that resolves to a private IP still passes (Convex has no DNS lookup); revisit if self-hosted.
export function isPublicHttpUrl(input: string): boolean {
  let url;
  try {
    url = new URL(input);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host === "localhost" || host.endsWith(".localhost")) return false;
  // The URL parser already turns 0x7f.1 or 2130706433 into 127.0.0.1, and shortens IPv6.
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
  if (v4) {
    const [a, b] = v4 as [number, number];
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168));
  }
  if (host.startsWith("[")) {
    // "::"-prefixed covers unspecified, loopback and IPv4-mapped; fc/fd unique local; fe8-feb link-local.
    return !/^\[(::|f[cd]|fe[89ab])/.test(host);
  }
  return true;
}

// The body as text, or null when it is larger than `max` bytes.
export async function readCapped(res: Response, max: number): Promise<string | null> {
  if (Number(res.headers.get("content-length")) > max) return null;
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export function normalizeFeedUrl(url: string): string {
  const u = new URL(url);
  u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  if (u.protocol === "http:") u.protocol = "https:";
  return u.href;
}

export function parseFeed(xml: string): ParsedFeed {
  const doc = parser.parse(xml) as Record<string, any>;
  if (doc.feed) return parseAtom(doc.feed);
  const channel = doc.rss?.channel ?? doc["rdf:RDF"]?.channel;
  if (!channel) throw new Error("Not an RSS or Atom feed");
  return parseRss(channel, doc.rss?.channel ? channel.item : doc["rdf:RDF"].item);
}

function parseAtom(feed: Record<string, any>): ParsedFeed {
  const out: ParsedFeed = { title: cleanTitle(text(feed.title)), imageUrl: str(feed.icon) ?? str(feed.logo), posts: [], skipped: [] };
  for (const entry of feed.entry ?? []) {
    const links: any[] = entry.link ?? [];
    const link = links.find((l) => !l["@_rel"] || l["@_rel"] === "alternate") ?? links[0];
    const group = entry["media:group"] ?? {};
    push(out, {
      externalId: text(entry["yt:videoId"]) || text(entry.id),
      url: link?.["@_href"] ?? "",
      title: text(entry.title),
      text: plain(dropPromo(text(group["media:description"])) || text(entry.summary) || text(entry.content)),
      thumbnailUrl: group["media:thumbnail"]?.[0]?.["@_url"] ?? image(entry),
      publishedAt: Date.parse(text(entry.published) || text(entry.updated)),
    });
  }
  return out;
}

function parseRss(channel: Record<string, any>, items: any[] = []): ParsedFeed {
  const out: ParsedFeed = { title: cleanTitle(text(channel.title)), imageUrl: str(channel.image?.url), posts: [], skipped: [] };
  for (const item of items) {
    const link = text(item.link?.[0]);
    const body = plain(text(item.description) || text(item["content:encoded"]));
    push(out, {
      externalId: text(item.guid) || link,
      url: link,
      title: plain(text(item.title)) ?? "",
      text: body,
      thumbnailUrl: image(item),
      publishedAt: Date.parse(text(item.pubDate) || text(item["dc:date"])),
    });
  }
  return out;
}

// Validate at the boundary: a bad item is skipped with a reason, never saved.
function push(out: ParsedFeed, post: ParsedPost) {
  const problem = !post.externalId
    ? "no id"
    : !/^https?:\/\//.test(post.url)
      ? "no link"
      : !Number.isFinite(post.publishedAt)
        ? "no date"
        : !post.title && !post.text
          ? "no title or text"
          : null;
  if (problem) out.skipped.push(`${post.externalId || post.url || "item"}: ${problem}`);
  else out.posts.push(dropUndefined(post));
}

function dropUndefined(post: ParsedPost): ParsedPost {
  return Object.fromEntries(Object.entries(post).filter(([, v]) => v !== undefined)) as ParsedPost;
}

function image(node: Record<string, any>): string | undefined {
  const media = (node["media:content"] ?? []).find((m: any) => m["@_medium"] === "image" || /^image\//.test(m["@_type"] ?? ""));
  const enclosure = node.enclosure;
  return (
    media?.["@_url"] ??
    node["media:thumbnail"]?.[0]?.["@_url"] ??
    (/^image\//.test(enclosure?.["@_type"] ?? "") ? enclosure["@_url"] : undefined)
  );
}

// Bluesky titles read "@handle - Name".
function cleanTitle(title: string): string {
  return title.replace(/^@\S+ - /, "").trim();
}

function text(node: unknown): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node).trim();
  if (typeof node === "object" && "#text" in node) return String(node["#text"]).trim();
  return "";
}

function str(node: unknown): string | undefined {
  return text(node) || undefined;
}

// YouTube descriptions open with the summary, then links, sponsor reads, dividers and chapters.
// Keep the lines before the first of those: that also drops link labels like "SUBMIT AN IDEA HERE".
// shortcut: an unlinked sponsor read inside the summary ("brought to you by…") stays; extend PROMO when real cards show one.
const PROMO =
  /https?:\/\/|www\.|\bsponsor|\bthanks to .+ for\b|\buse code\b|\d+% off|\baffiliate|\bsubscribe\b|\bsub to\b|\bfollow (me|us)\b|#ad\b|\bhere\s*:?\s*$|^\s*(#\w+\s*)+$|^\s*\(?\d{1,2}:\d{2}|^[\s\p{P}\p{S}]+$/iu;

function dropPromo(description: string): string {
  const lines = description.split("\n");
  const end = lines.findIndex((line) => PROMO.test(line));
  return (end === -1 ? lines : lines.slice(0, end)).join("\n");
}

function plain(html: string): string | undefined {
  const t = decodeEntities(html.replace(/<(br|\/p|\/div|\/li)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, ""))
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
  if (!t) return undefined;
  // Cut by code point: slicing UTF-16 can split an emoji into a lone surrogate, which Convex rejects.
  const chars = [...t];
  return chars.length > TEXT_LIMIT ? `${chars.slice(0, TEXT_LIMIT - 1).join("").trimEnd()}…` : t;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#"
      ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
      : (ENTITIES[e.toLowerCase()] ?? m),
  );
}

// Poll fast when a source posts often, back off on errors, stop after MAX_FAILURES in a row.
export function nextFetchDelay(lastPostAt: number | undefined, failures: number, now: number): number {
  if (failures >= MAX_FAILURES) return Infinity;
  if (failures > 0) return Math.min(15 * MINUTE * 2 ** failures, DAY);
  const age = now - (lastPostAt ?? 0);
  return age < DAY ? 15 * MINUTE : age < 7 * DAY ? HOUR : 6 * HOUR;
}
