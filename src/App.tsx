import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import { Select } from "@base-ui/react/select";
import { useAuthActions } from "@convex-dev/auth/react";
import NumberFlow from "@number-flow/react";
import clsx from "clsx";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Fragment, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Creators, itemClass, Spinner, type Creator } from "./Creators";
import { Feed, FeedBoundary } from "./Feed";
import { initials, partOfDay, since } from "./format";
import { blur, easeOut } from "./motion";
import { SignIn } from "./SignIn";

const SEEN_KEY = "curatedfeed:seenAt";
const DAY = 86_400_000;

export function App() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (isAuthenticated) return <Home />;
  return (
    <>
      <Header />
      {isLoading ? (
        // Checking the session, or finishing a Google sign-in: hold the greeting's place, no shimmer.
        <main aria-busy className="mx-auto max-w-[1140px] px-5 pt-6 lg:pt-14">
          <div className="h-7 w-2/3 rounded-full bg-active md:h-10 lg:h-[50px]" />
        </main>
      ) : (
        <SignIn />
      )}
    </>
  );
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 bg-ground">
      <div className="mx-auto flex h-12 max-w-[1140px] items-center justify-between px-5 lg:h-16">
        <a href="/" className="flex items-center gap-2 font-semibold">
          <Mark />
          Curated Feed
        </a>
        <div className="flex items-center gap-2">{children}</div>
      </div>
    </header>
  );
}

function Home() {
  const creators = useQuery(api.creators.list);
  // Optimistic, so the row leaves the moment Remove is chosen; Convex puts it back if the mutation fails.
  const remove = useMutation(api.creators.remove).withOptimisticUpdate((store, { creatorId }) => {
    const list = store.getQuery(api.creators.list);
    if (list) store.setQuery(api.creators.list, {}, list.filter((c) => c._id !== creatorId));
  });
  const [now] = useState(() => Date.now());
  // Posts newer than the last visit are "new". First visit: the last day.
  const [seenAt] = useState(() => Number(localStorage.getItem(SEEN_KEY)) || now - DAY);
  const [filter, setFilter] = useState<Id<"creators"> | null>(null);
  // The feed swaps to a new filter once that filter's posts have loaded, so the crossfade never passes through a skeleton.
  const [shown, setShown] = useState(filter);
  const next = useQuery(api.posts.feed, filter ? { creatorId: filter } : {});
  const feedRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [anchor, setAnchor] = useState<number>();
  const [adding, setAdding] = useState(false);
  // During an add the panel keeps the rows it had, so the new row enters after the dialog has gone.
  const [held, setHeld] = useState<Set<Id<"creators">>>();

  useEffect(() => {
    const save = () => localStorage.setItem(SEEN_KEY, String(Date.now()));
    addEventListener("pagehide", save);
    return () => removeEventListener("pagehide", save);
  }, []);

  useEffect(() => {
    if (next === undefined || filter === shown) return;
    // A shorter list would leave the reader below its end: bring the top of the feed back into view first.
    const top = feedRef.current!.getBoundingClientRect().top;
    if (top < 0) window.scrollBy({ top: top - 80 });
    setShown(filter);
  }, [next, filter, shown]);

  useKeyboardNavigation(adding);

  const onRemove = (c: Creator) => {
    if (filter === c._id) setFilter(null);
    remove({ creatorId: c._id }).then(
      () => toast(`Removed ${c.name}`),
      () => toast.error(`Could not remove ${c.name}. Try again.`),
    );
  };

  return (
    <>
      <Header>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="press h-[38px] rounded-full bg-accent px-4 font-medium text-white max-sm:h-9"
        >
          Add creator
        </button>
        <Account />
      </Header>
      <main className="mx-auto max-w-[1140px] px-5 pb-24">
        <Greeting creators={creators} seenAt={seenAt} now={now} />
        <div className="mt-8 grid grid-cols-1 gap-4 lg:mt-[50px] lg:grid-cols-12">
          <section ref={feedRef} aria-labelledby="feed-title" className="lg:col-span-8">
            <div className="mb-4 flex h-[38px] items-center justify-between gap-4">
              <h2 id="feed-title" className="font-semibold">
                Latest posts
              </h2>
              {creators && creators.length > 0 && <Filter creators={creators} filter={filter} setFilter={setFilter} />}
            </div>
            <FeedBoundary>
              {/* popLayout lifts the old list out of the flow, so the two lists crossfade in place. */}
              <div className="relative">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.div
                    key={shown ?? "all"}
                    initial={{ opacity: 0, filter: blur(2, reduce) }}
                    animate={{ opacity: 1, filter: "blur(0px)" }}
                    exit={{ opacity: 0, filter: blur(2, reduce) }}
                    transition={{ duration: 0.18, ease: easeOut }}
                  >
                    <Feed
                      creators={creators}
                      filter={shown}
                      anchor={anchor}
                      setAnchor={setAnchor}
                      seenAt={seenAt}
                      now={now}
                      onAdd={() => setAdding(true)}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </FeedBoundary>
          </section>
          <div className="lg:col-span-4">
            <Creators
              creators={held ? creators?.filter((c) => held.has(c._id)) : creators}
              filter={filter}
              setFilter={setFilter}
              onRemove={onRemove}
            />
          </div>
        </div>
      </main>
      <AddCreator
        open={adding}
        setOpen={setAdding}
        onStart={() => setHeld(new Set(creators?.map((c) => c._id)))}
        onAdded={() => setAnchor(undefined)}
        onSettled={() => setHeld(undefined)}
      />
    </>
  );
}

// Who is signed in, and the way out. The menu grows from its trigger (.popup); nothing else moves.
function Account() {
  const me = useQuery(api.users.me);
  const { signOut } = useAuthActions();
  const name = me?.name ?? "";
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Account"
        className="press flex size-[38px] items-center justify-center rounded-full bg-active text-[13px] font-semibold max-sm:size-9"
      >
        {name && initials(name)}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-30">
          <Menu.Popup className="popup min-w-56 max-w-72 rounded-2xl bg-ground p-1 shadow-[0_8px_24px_rgba(0,0,0,0.12)] outline-none">
            <div className="px-3 py-2">
              <p className="truncate font-semibold">{name}</p>
              {me?.email && <p className="truncate text-muted">{me.email}</p>}
            </div>
            <Menu.Separator className="mx-3 my-1 h-px bg-border" />
            <Menu.Item className={itemClass} onClick={() => void signOut()}>
              Sign out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const GREETED_KEY = "curatedfeed:greeted";

function Greeting({ creators, seenAt, now }: { creators: Creator[] | undefined; seenAt: number; now: number }) {
  const summary = useQuery(api.posts.summary, { since: seenAt });
  const reduce = useReducedMotion();
  // The reveal plays on the first full greeting of a browser session, never again.
  const [reveal, setReveal] = useState(() => !sessionStorage.getItem(GREETED_KEY));
  const hello = `${partOfDay(now)}.`;
  const when = `${since(seenAt, now)}.`;
  const noun = (n: number, one: string) => (n === 1 ? one : `${one}s`);
  const words =
    creators === undefined || summary === undefined
      ? [hello]
      : creators.length === 0
        ? split(hello, "Paste a creator's link to start your feed.")
        : summary.posts === 0
          ? split(hello, "Nothing new from your", creators.length, noun(creators.length, "creator"), when)
          : split(hello, summary.posts, noun(summary.posts, "new post"), "from", summary.creators, noun(summary.creators, "creator"), when);
  const ready = words.length > 1;

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(GREETED_KEY, "1");
    setReveal(false);
  }, [ready]);

  // Word k of n starts at an eased fraction of the span: early gaps near 60ms, later ones closer.
  const span = Math.min(40 * (words.length - 2), 280) / 1000;
  const delay = (i: number) => span * (1 - (1 - (i - 1) / Math.max(words.length - 2, 1)) ** 1.5);

  return (
    <div className="pt-6 lg:pt-14">
      {/* On a phone the greeting runs to two lines: hold them while it loads so nothing below shifts. */}
      <h1 className="num min-h-[2.3em] font-serif text-[24px] leading-[1.15] tracking-[-0.01em] md:min-h-0 md:text-[36px] md:leading-[1.1] lg:text-[48px] lg:leading-[1.05]">
        {words.map((word, i) => (
          <Fragment key={i}>
            {i > 0 && " "}
            <motion.span
              className="inline-block"
              initial={reveal && i > 0 ? { opacity: 0, y: 4, filter: blur(4, reduce) } : false}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.3, ease: easeOut, delay: delay(i) }}
            >
              {typeof word === "number" ? <NumberFlow value={word} /> : word}
            </motion.span>
          </Fragment>
        ))}
      </h1>
      <p className="mt-3 text-muted">
        {new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(now)}
      </p>
    </div>
  );
}

// Words for the greeting; numbers stay numbers so NumberFlow can roll them.
function split(...parts: (string | number)[]) {
  return parts.flatMap<string | number>((p) => (typeof p === "number" ? p : p.split(" ")));
}

function Filter({ creators, filter, setFilter }: { creators: Creator[]; filter: Id<"creators"> | null; setFilter: (id: Id<"creators"> | null) => void }) {
  const items = [{ value: "all", label: "All creators" }, ...creators.map((c) => ({ value: c._id, label: c.name }))];
  return (
    <Select.Root
      items={items}
      value={filter ?? "all"}
      onValueChange={(v) => setFilter(creators.find((c) => c._id === v)?._id ?? null)}
    >
      <Select.Trigger
        aria-label="Show posts from"
        className="press ghost flex h-[38px] min-w-0 items-center gap-2 rounded-full border border-control bg-ground px-4"
      >
        <span className="truncate">
          <Select.Value />
        </span>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="flex-none text-muted">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner align="end" sideOffset={4} alignItemWithTrigger={false} className="z-30">
          <Select.Popup className="popup max-h-[60vh] min-w-56 overflow-y-auto rounded-2xl bg-ground p-1 shadow-[0_8px_24px_rgba(0,0,0,0.12)] outline-none">
            {items.map((item) => (
              <Select.Item key={item.value} value={item.value} className={`${itemClass} data-[selected]:font-semibold`}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

const BUTTON = { idle: "Add", adding: "Adding", added: "Added", following: "Following" } as const;
type Phase = keyof typeof BUTTON;

function AddCreator({ open, setOpen, onStart, onAdded, onSettled }: {
  open: boolean;
  setOpen: (o: boolean) => void;
  onStart: () => void;
  onAdded: (id: Id<"creators">) => void;
  onSettled: () => void;
}) {
  const add = useAction(api.creators.add);
  const reduce = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setPhase("adding");
    onStart();
    try {
      const { name, creatorId, added } = await add({ url });
      setPhase(added ? "added" : "following");
      toast.success(added ? `Added ${name}` : `You already follow ${name}`);
      onAdded(creatorId);
      // Long enough to read the button's new state before the dialog leaves.
      setTimeout(() => setOpen(false), 700);
    } catch (err) {
      const message = err instanceof ConvexError ? String(err.data) : "Something went wrong. Try again.";
      setPhase("idle");
      setError(message);
      toast.error(message);
      onSettled();
      input.current?.focus();
    }
  };

  return (
    <Dialog.Root
      open={open}
      // An add in flight finishes before the dialog can close.
      onOpenChange={(o) => phase !== "adding" && setOpen(o)}
      onOpenChangeComplete={(o) => {
        if (o) return;
        setUrl("");
        setPhase("idle");
        setError(undefined);
        onSettled();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="backdrop fixed inset-0 z-40 bg-black/20" />
        <Dialog.Popup className="dialog fixed left-1/2 top-1/2 z-50 w-[min(480px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-card bg-ground p-6 shadow-[0_16px_48px_rgba(0,0,0,0.16)]">
          <Dialog.Title className="text-[16px] font-semibold leading-6">Add a creator</Dialog.Title>
          <form onSubmit={submit} className="mt-4">
            <label htmlFor="creator-url" className="block font-medium">
              Profile or feed link
            </label>
            <input
              ref={input}
              id="creator-url"
              type="text"
              inputMode="url"
              autoComplete="url"
              spellCheck={false}
              required
              autoFocus
              readOnly={phase !== "idle"}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(undefined);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "creator-url-error creator-url-help" : "creator-url-help"}
              placeholder="https://www.youtube.com/@mkbhd"
              className={clsx(
                "mt-2 h-10 w-full rounded-full border bg-ground px-4 placeholder:text-muted focus-visible:outline-offset-[-1px]",
                error ? "border-negative" : "border-border",
              )}
            />
            {error && (
              <p id="creator-url-error" className="mt-2 text-[12px] leading-4 text-negative">
                {error}
              </p>
            )}
            <p id="creator-url-help" className="mt-2 text-[12px] leading-4 text-muted">
              YouTube, Bluesky, Mastodon, Substack, or any site with an RSS feed.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Dialog.Close
                disabled={phase !== "idle"}
                // Motion owns this button's transform (it slides as the Add button resizes), so the press is whileTap, not .press.
                render={
                  <motion.button
                    layout="position"
                    whileTap={{ scale: 0.97 }}
                    transition={{ layout: { type: "spring", duration: 0.3, bounce: 0 }, scale: { duration: 0.16, ease: easeOut } }}
                  />
                }
                className="ghost h-[38px] rounded-full px-4 font-medium disabled:text-muted"
              >
                Cancel
              </Dialog.Close>
              {/* The button morphs Add, Adding, Added: its width follows the label on a spring, the labels crossfade through a blur. */}
              <motion.button
                layout
                type="submit"
                disabled={phase !== "idle"}
                whileTap={{ scale: 0.97 }}
                transition={{ layout: { type: "spring", duration: 0.3, bounce: 0 }, scale: { duration: 0.16, ease: easeOut } }}
                style={{ borderRadius: 19 }}
                className="flex h-[38px] items-center justify-center overflow-hidden bg-accent px-5 font-medium text-white"
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={phase}
                    layout
                    initial={{ opacity: 0, filter: blur(4, reduce) }}
                    animate={{ opacity: 1, filter: "blur(0px)" }}
                    exit={{ opacity: 0, filter: blur(4, reduce), transition: { duration: 0.12, ease: easeOut } }}
                    transition={{ duration: 0.2, ease: easeOut }}
                    className="flex items-center gap-2 whitespace-nowrap"
                  >
                    {phase === "adding" && <Spinner />}
                    {(phase === "added" || phase === "following") && <Check />}
                    {BUTTON[phase]}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path d="M2.75 7.5 5.5 10.25 11.25 4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// j and k move between posts, o opens the focused one. No animation: this runs 100+ times a day.
function useKeyboardNavigation(paused: boolean) {
  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable], [role=menu], [role=listbox]")) return;
      const posts = [...document.querySelectorAll<HTMLAnchorElement>("a[data-post]")];
      const i = posts.findIndex((p) => p === document.activeElement);
      if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        posts[e.key === "j" ? Math.min(i + 1, posts.length - 1) : Math.max(i - 1, 0)]?.focus();
      } else if (e.key === "o" && posts[i]) {
        window.open(posts[i].href, "_blank", "noopener");
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [paused]);
}

function Mark() {
  // Three posts and the end of the feed.
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
      <rect x="2" y="3" width="16" height="3" rx="1.5" fill="#1f201d" />
      <rect x="2" y="8.5" width="12" height="3" rx="1.5" fill="#1f201d" />
      <rect x="2" y="14" width="7" height="3" rx="1.5" fill="#1f201d" />
      <circle cx="15.5" cy="15.5" r="2" fill="#1b6e66" />
    </svg>
  );
}
