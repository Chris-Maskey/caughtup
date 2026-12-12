import { setupGoogle } from "@convex-dev/auth/methods/google/server";
import { setupUsernamePasskey } from "@convex-dev/auth/methods/username-passkey/server";
import { setupConvexAuth } from "@convex-dev/auth/server";
import { components, internal } from "./_generated/api";
import { env } from "./_generated/server";

// The frontend origin, where sign-in returns and the only origin passkeys accept.
const SITE_URL = env.SITE_URL;
// Passkeys are bound to this domain for good: set RP_ID on production before anyone signs up.
const RP_ID = env.RP_ID;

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
