import { Dialog } from "@base-ui/react/dialog";
import { Select } from "@base-ui/react/select";
import NumberFlow from "@number-flow/react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Fragment, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Creators, itemClass, type Creator } from "./Creators";
import { Feed, FeedBoundary } from "./Feed";
import { partOfDay, since } from "./format";
import { blur, easeOut } from "./motion";

const SEEN_KEY = "curatedfeed:seenAt";
const DAY = 86_400_000;

export function App() {
  const creators = useQuery(api.creators.list);
  const remove = useMutation(api.creators.remove);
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
  const [justAdded, setJustAdded] = useState<Id<"creators">>();
  const [removing, setRemoving] = useState<Id<"creators">>();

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
    setRemoving(c._id);
    setTimeout(() => {
      remove({ creatorId: c._id })
        .then(() => toast(`Removed ${c.name}`))
        .catch(() => toast.error(`Could not remove ${c.name}. Try again.`))
        .finally(() => setRemoving(undefined));
      if (filter === c._id) setFilter(null);
    }, 150);
  };

  return (
    <>
      <header className="sticky top-0 z-10 bg-ground">
        <div className="mx-auto flex h-12 max-w-[1140px] items-center justify-between px-5 lg:h-16">
          <a href="/" className="flex items-center gap-2 font-semibold">
            <Mark />
            Curated Feed
          </a>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="press h-[38px] rounded-full bg-accent px-4 font-medium text-white max-sm:h-9"
          >
            Add creator
          </button>
        </div>
      </header>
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
              {creators === undefined ? null : (
                // popLayout lifts the old list out of the flow, so the two lists crossfade in place.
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
              )}
            </FeedBoundary>
          </section>
          <div className="lg:col-span-4">
            {creators && (
              <Creators
                creators={creators}
                filter={filter}
                setFilter={setFilter}
                justAdded={justAdded}
                removing={removing}
                onRemove={onRemove}
              />
            )}
          </div>
        </div>
      </main>
      <AddCreator
        open={adding}
        setOpen={setAdding}
        onAdded={(id) => {
          setJustAdded(id);
          setAnchor(undefined);
        }}
      />
    </>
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
      <h1 className="num font-serif text-[24px] leading-[1.15] tracking-[-0.01em] md:text-[36px] md:leading-[1.1] lg:text-[48px] lg:leading-[1.05]">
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

function AddCreator({ open, setOpen, onAdded }: { open: boolean; setOpen: (o: boolean) => void; onAdded: (id: Id<"creators">) => void }) {
  const add = useAction(api.creators.add);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { name, creatorId, added } = await add({ url });
      toast.success(added ? `Added ${name}` : `You already follow ${name}`);
      onAdded(creatorId);
      setUrl("");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof ConvexError ? String(err.data) : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="backdrop fixed inset-0 z-40 bg-black/20" />
        <Dialog.Popup className="dialog fixed left-1/2 top-1/2 z-50 w-[min(480px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-card bg-ground p-6 shadow-[0_16px_48px_rgba(0,0,0,0.16)]">
          <Dialog.Title className="text-[16px] font-semibold leading-6">Add a creator</Dialog.Title>
          <form onSubmit={submit} className="mt-4">
            <label htmlFor="creator-url" className="block font-medium">
              Profile or feed link
            </label>
            <input
              id="creator-url"
              type="url"
              required
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-describedby="creator-url-help"
              placeholder="https://www.youtube.com/@mkbhd"
              className="mt-2 h-10 w-full rounded-full border border-border bg-ground px-4 placeholder:text-muted"
            />
            <p id="creator-url-help" className="mt-2 text-[12px] leading-4 text-muted">
              YouTube, Bluesky, Mastodon, Substack, or any site with an RSS feed.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Dialog.Close className="press ghost h-[38px] rounded-full px-4 font-medium">Cancel</Dialog.Close>
              <button type="submit" disabled={busy} className="press h-[38px] rounded-full bg-accent px-5 font-medium text-white disabled:opacity-70">
                {busy ? "Adding…" : "Add"}
              </button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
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
