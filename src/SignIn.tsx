import { useOauth, useSignInWithGoogle } from "@convex-dev/auth/methods/google/react";
import {
  useSignInWithUsernamePasskey,
  type SignInWithUsernamePasskeyResult,
  type UsernamePasskeyAutofillError,
} from "@convex-dev/auth/methods/username-passkey/react";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { api } from "../convex/_generated/api";
import { Badge, Spinner } from "./Creators";

// The browser has no WebAuthn at all: say so instead of offering a button that cannot work.
const PASSKEYS = typeof window !== "undefined" && "PublicKeyCredential" in window;

const SOURCES = [
  { platform: "youtube", paste: "youtube.com/@handle" },
  { platform: "bluesky", paste: "bsky.app/profile/handle" },
  { platform: "mastodon", paste: "mastodon.social/@user" },
  { platform: "rss", paste: "Substack, a blog or a podcast" },
] as const;

export function SignIn() {
  return (
    <main className="mx-auto max-w-[1140px] px-5 pb-24">
      <div className="pt-6 lg:pt-14">
        <h1 className="text-balance font-serif text-[24px] leading-[1.15] tracking-[-0.01em] md:text-[36px] md:leading-[1.1] lg:text-[48px] lg:leading-[1.05]">
          Only the creators you pick, newest first, until you're all caught up.
        </h1>
        <p className="mt-3 text-muted">No algorithm, no suggestions, no ads.</p>
      </div>
      <div className="mt-8 grid grid-cols-1 gap-4 lg:mt-[50px] lg:grid-cols-12">
        <section aria-labelledby="sign-in-title" className="rounded-card bg-surface p-5 lg:col-span-7 lg:p-8">
          <h2 id="sign-in-title" className="font-semibold">
            Sign in or create your account
          </h2>
          <GoogleButton />
          <div className="my-6 flex items-center gap-3 text-muted" aria-hidden>
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
          {PASSKEYS ? (
            <PasskeyForm />
          ) : (
            <p className="text-muted">This browser cannot use passkeys. Continue with Google, or open Curated Feed in a current browser.</p>
          )}
        </section>
        <section aria-labelledby="sources-title" className="rounded-card bg-surface p-5 lg:col-span-5 lg:p-8">
          <h2 id="sources-title" className="font-semibold">
            Follow anyone with a feed
          </h2>
          <ul className="mt-3">
            {SOURCES.map((s) => (
              <li key={s.platform} className="flex h-11 items-center justify-between gap-3 border-b border-border last:border-0">
                <span className="truncate text-muted">{s.paste}</span>
                <Badge platform={s.platform} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-muted">Up to 200 creators. Their posts arrive in one feed that ends when you've seen them all.</p>
        </section>
      </div>
    </main>
  );
}

function GoogleButton() {
  const { signIn } = useSignInWithGoogle(api.auth);
  // An error after Google sends the user back arrives here, once the page has loaded again.
  const { flowError } = useOauth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const shown = error ?? (flowError && oauthMessage(flowError.error));

  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-describedby={shown ? "google-error" : undefined}
        onClick={async () => {
          setError(undefined);
          setPending(true);
          const result = await signIn();
          if (result.status === "redirect") return;
          console.error("Google sign-in failed to start:", result.userError.cause);
          setPending(false);
          setError("Couldn't open Google sign-in. Try again.");
        }}
        className="press ghost mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-full border border-control bg-ground font-medium disabled:text-muted"
      >
        {pending ? <Spinner /> : <GoogleMark />}
        {pending ? "Opening Google" : "Continue with Google"}
      </button>
      {shown && (
        <p id="google-error" role="alert" className="mt-2 text-[12px] leading-4 text-negative">
          {shown}
        </p>
      )}
    </>
  );
}

function oauthMessage(code: "ACCESS_DENIED" | "EXPIRED" | "INVALID_FLOW" | "OTHER_ERROR") {
  switch (code) {
    case "ACCESS_DENIED":
      return "Google sign-in was cancelled.";
    case "EXPIRED":
      return "That sign-in took too long. Try again.";
    case "INVALID_FLOW":
      return "That sign-in can't finish here. Start again from this page.";
    case "OTHER_ERROR":
      return "Google sign-in failed. Try again.";
    default:
      code satisfies never;
      return "Google sign-in failed. Try again.";
  }
}

function PasskeyForm() {
  // While mounted, the browser also offers saved passkeys in the field's autofill list.
  const { signIn, pending, autofill } = useSignInWithUsernamePasskey(api.auth);
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { lastError } = autofill;
  useEffect(() => {
    if (lastError) setError(passkeyMessage(lastError));
  }, [lastError]);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        const result = await signIn({ username });
        if (result.status !== "complete") setError(passkeyMessage(result.userError));
      }}
    >
      <label htmlFor="username" className="block font-medium">
        Username
      </label>
      <input
        id="username"
        name="username"
        type="text"
        required
        autoComplete="username webauthn"
        autoCapitalize="none"
        spellCheck={false}
        readOnly={pending}
        value={username}
        onChange={(e) => {
          setUsername(e.target.value);
          setError(null);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "username-error username-help" : "username-help"}
        className={clsx(
          "mt-2 h-10 w-full rounded-full border bg-ground px-4 focus-visible:outline-offset-[-1px]",
          error ? "border-negative" : "border-border",
        )}
      />
      {error && (
        <p id="username-error" role="alert" className="mt-2 text-[12px] leading-4 text-negative">
          {error}
        </p>
      )}
      <p id="username-help" className="mt-2 text-[12px] leading-4 text-muted">
        A new username creates your account and a passkey on this device. An existing one asks for its passkey.
      </p>
      <button
        type="submit"
        disabled={pending}
        className="press mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-full bg-accent font-medium text-white"
      >
        {pending && <Spinner />}
        {pending ? "Waiting for your passkey" : "Continue with a passkey"}
      </button>
    </form>
  );
}

function passkeyMessage(userError: Extract<SignInWithUsernamePasskeyResult, { status: "error" }>["userError"] | UsernamePasskeyAutofillError): string | null {
  switch (userError.error) {
    case "ALREADY_PENDING":
      // The first attempt keeps its passkey dialog; nothing to say.
      return null;
    case "USERNAME_TOO_SHORT":
      return `Use at least ${userError.minimumLength} characters.`;
    case "USERNAME_TOO_LONG":
      return `Use at most ${userError.maximumLength} characters.`;
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Remove the spaces at the start or end.";
    case "USERNAME_HAS_INVALID_CHARACTERS":
      return "Use letters, numbers, dots, dashes or underscores.";
    case "USERNAME_TAKEN":
      return "Someone just took that username. Try another.";
    case "CHALLENGE_EXPIRED":
      return "That took too long. Try again.";
    case "UNKNOWN_CREDENTIAL":
      return "This passkey isn't registered here.";
    case "PROTOCOL_ERROR":
      return "Your passkey couldn't be checked. Try again.";
    case "PASSKEY_ALREADY_REGISTERED":
      return "This device already has a passkey for Curated Feed. Sign in with its username.";
    case "CEREMONY_ABORTED":
      return "Passkey sign-in was cancelled.";
    case "WEBAUTHN_UNSUPPORTED":
      return "This browser cannot use passkeys. Continue with Google.";
    case "OTHER_ERROR":
      console.error("Passkey sign-in failed:", userError.cause);
      return "Something went wrong. Try again.";
    default:
      userError satisfies never;
      return "Something went wrong. Try again.";
  }
}

function GoogleMark() {
  // Google's "G", which its sign-in branding asks for on this button.
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
