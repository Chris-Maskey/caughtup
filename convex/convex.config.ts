import auth from "@convex-dev/auth/convex.config.js";
import authGoogle from "@convex-dev/auth/components/google/convex.config.js";
import authPasskey from "@convex-dev/auth/components/passkey/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    AUTH_GOOGLE_CLIENT_ID: v.string(),
    AUTH_GOOGLE_CLIENT_SECRET: v.string(),
    // Defaults in auth.ts.
    SITE_URL: v.optional(v.string()),
    RP_ID: v.optional(v.string()),
  },
});

app.use(auth);
app.use(authPasskey);
app.use(authUsername);
// Google's redirect URI is <CONVEX_SITE_URL>/oauth/google/callback.
app.use(authGoogle, {
  httpPrefix: "/oauth/google",
  env: { CLIENT_ID: app.env.AUTH_GOOGLE_CLIENT_ID, CLIENT_SECRET: app.env.AUTH_GOOGLE_CLIENT_SECRET },
});

export default app;
