import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { platform } from "./lib/platforms";

export default defineSchema({
  // Filled from the Google profile at sign-up; a passkey account's username lives in the username component.
  users: defineTable({ name: v.optional(v.string()), email: v.optional(v.string()) }),
  creators: defineTable({ name: v.string(), avatarUrl: v.optional(v.string()) }),
  sources: defineTable({
    creatorId: v.id("creators"),
    platform,
    profileUrl: v.string(),
    feedUrl: v.string(),
    etag: v.optional(v.string()),
    lastModified: v.optional(v.string()),
    nextFetchAt: v.number(),
    lastFetchedAt: v.optional(v.number()),
    lastPostAt: v.optional(v.number()),
    failures: v.number(),
    lastError: v.optional(v.string()),
  })
    .index("by_feedUrl", ["feedUrl"])
    .index("by_nextFetchAt", ["nextFetchAt"])
    .index("by_creator", ["creatorId"]),
  posts: defineTable({
    sourceId: v.id("sources"),
    creatorId: v.id("creators"),
    platform,
    externalId: v.string(),
    url: v.string(),
    title: v.string(),
    text: v.optional(v.string()),
    thumbnailUrl: v.optional(v.string()),
    publishedAt: v.number(),
  })
    .index("by_source_external", ["sourceId", "externalId"])
    .index("by_creator_published", ["creatorId", "publishedAt"])
    .index("by_published", ["publishedAt"]),
  subscriptions: defineTable({ userId: v.id("users"), creatorId: v.id("creators") })
    .index("by_user", ["userId", "creatorId"])
    .index("by_creator", ["creatorId"]),
});
