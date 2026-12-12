import { v, type Infer } from "convex/values";

export const platform = v.union(
  v.literal("youtube"),
  v.literal("bluesky"),
  v.literal("mastodon"),
  v.literal("rss"),
);
export type Platform = Infer<typeof platform>;

// Matched against the feed URL in key order; rss is the catch-all and must stay last.
export const PLATFORMS: Record<Platform, { label: string; matches: (feed: URL) => boolean }> = {
  youtube: { label: "YouTube", matches: (u) => /(^|\.)youtube\.com$/.test(u.hostname) },
  bluesky: { label: "Bluesky", matches: (u) => u.hostname === "bsky.app" },
  mastodon: { label: "Mastodon", matches: (u) => /^\/@[\w.]+\.rss$/.test(u.pathname) },
  rss: { label: "RSS", matches: () => true },
};

export function platformOf(feedUrl: string): Platform {
  const url = new URL(feedUrl);
  return (Object.keys(PLATFORMS) as Platform[]).find((p) => PLATFORMS[p].matches(url)) ?? "rss";
}
