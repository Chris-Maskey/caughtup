import { setupGoogle } from "@convex-dev/auth/methods/google/server";
import { setupUsernamePasskey } from "@convex-dev/auth/methods/username-passkey/server";
import { setupConvexAuth } from "@convex-dev/auth/server";
import { components, internal } from "./_generated/api";
import { env } from "./_generated/server";

// The frontend origin. Set SITE_URL on any deployment whose frontend is not the Vite dev server.
const SITE_URL = env.SITE_URL ?? "http://localhost:5173";
// Passkeys are bound to this domain for good: set RP_ID on production before anyone signs up.
const RP_ID = env.RP_ID ?? "localhost";

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

export const {
  startSignInWithUsernamePasskey,
  startAutofillSignInWithUsernamePasskey,
  finishSignUpWithUsernamePasskey,
  finishSignInWithUsernamePasskey,
} = setupUsernamePasskey(auth, {
  component: components.authPasskey,
  usernameComponent: components.authUsername,
  rpId: RP_ID,
  origin: SITE_URL,
}).attachUserCallbacks({ createUser: internal.users.createUser });

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(auth, {
  component: components.authGoogle,
  allowedRedirectOrigins: [SITE_URL],
}).attachUserCallbacks({ createUser: internal.users.createUser });
