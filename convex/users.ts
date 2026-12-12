import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { components } from "./_generated/api";
import { internalMutation, query } from "./_generated/server";

// Google sends a name and email; a passkey account has only its username, which the username component keeps.
export const createUser = internalMutation({
  args: {
    method: v.union(
      v.object({ name: v.literal("google"), profile: vGoogleProfile }),
      v.object({ name: v.literal("usernamePasskey"), profile: v.object({}) }),
    ),
  },
  returns: v.id("users"),
  handler: (ctx, { method }) =>
    ctx.db.insert("users", method.name === "google" ? { name: method.profile.name, email: method.profile.email } : {}),
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    const user = userId && (await ctx.db.get(userId));
    if (!user) return null;
    const username = user.name ? null : await ctx.runQuery(components.authUsername.public.getUsername, { userId: user._id });
    return { name: user.name ?? username ?? "Your account", email: user.email };
  },
});
