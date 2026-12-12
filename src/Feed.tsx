import NumberFlow from "@number-flow/react";
import clsx from "clsx";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, motion } from "motion/react";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Avatar, Badge, Img, type Creator } from "./Creators";
import { plural, postTime, since } from "./format";
import { easeOut, spring } from "./motion";

type Page = FunctionReturnType<typeof api.posts.feed>;
type Post = Page["posts"][number];
type Cursor = NonNullable<Page["cursor"]>;

type Props = {
  creators: Creator[];
  filter: Id<"creators"> | null;
  // Newest publishedAt the reader has been shown. Newer posts wait behind the pill, never above the reader.
  anchor: number | undefined;
  setAnchor: (t: number | undefined) => void;
  seenAt: number;
  now: number;
  onAdd: () => void;
};

export function Feed({ creators, ...rest }: Omit<Props, "creators"> & { creators: Creator[] | undefined }) {
  const { filter, anchor, setAnchor } = rest;
  const live = useQuery(api.posts.feed, filter ? { creatorId: filter } : {});
  const [cursors, setCursors] = useState<Cursor[]>([]);
  // Posts the reader asked to see from the pill. Their cards start measuring first, then the posts go in above them.
  const [arriving, setArriving] = useState<Set<Id<"posts">>>();

  useEffect(() => {
    if (anchor === undefined && live?.posts.length) setAnchor(live.posts[0]!.publishedAt);
  }, [anchor, live, setAnchor]);

  useEffect(() => {
    if (!arriving) return;
    setAnchor(undefined);
    const done = setTimeout(() => setArriving(undefined), 600);
    return () => clearTimeout(done);
  }, [arriving, setAnchor]);

  const more = (c: Cursor) => setCursors((cs) => [...cs, c]);
  const content = () => {
    if (creators === undefined || live === undefined) return null;
    if (creators.length === 0) return <EmptyFeed onAdd={rest.onAdd} />;
    const props = { ...rest, creators };
    const fresh = anchor === undefined ? [] : live.posts.filter((p) => p.publishedAt > anchor);
    const first = anchor === undefined ? live.posts : live.posts.filter((p) => p.publishedAt <= anchor);
    return (
      <>
        <NewPill
          count={fresh.length}
          onShow={() => {
            window.scrollTo({ top: 0 });
            setArriving(new Set(fresh.map((p) => p._id)));
          }}
        />
        <Posts posts={first} arriving={arriving} {...props} />
        {cursors.map((cursor, i) => (
          <LaterPage key={cursor.id} cursor={cursor} last={i === cursors.length - 1} onMore={more} {...props} />
        ))}
        {cursors.length === 0 && <Tail cursor={live.cursor} lastPost={first.at(-1)} onMore={more} {...props} />}
      </>
    );
  };
  const body = content();

  // First load only: the skeleton crossfades into the feed. A feed that mounts with its data (a filter swap) shows at once.
  return (
    <div className="relative">
      <AnimatePresence initial={false} mode="popLayout">
        {body ? (
          <motion.div key="feed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, ease: easeOut }}>
            {body}
          </motion.div>
        ) : (
          <motion.div key="loading" exit={{ opacity: 0 }} transition={{ duration: 0.15, ease: easeOut }}>
            <Skeleton />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LaterPage({ cursor, last, onMore, ...props }: Props & { cursor: Cursor; last: boolean; onMore: (c: Cursor) => void }) {
  const page = useQuery(api.posts.feed, props.filter ? { creatorId: props.filter, cursor } : { cursor });
  if (page === undefined) return <Skeleton />;
  return (
    <>
      <Posts posts={page.posts} {...props} />
      {last && <Tail cursor={page.cursor} lastPost={page.posts.at(-1)} onMore={onMore} {...props} />}
    </>
  );
}

function Posts({ posts, arriving, creators, seenAt, now }: Props & { posts: Post[]; arriving?: Set<Id<"posts">> }) {
  const byId = new Map(creators.map((c) => [c._id, c]));
  return (
    <ol className="flex flex-col gap-4">
      {posts.map((p) => {
        const creator = byId.get(p.creatorId);
        return (
          creator && (
            // Cards move only while posts the reader asked for arrive; reading and paging never animate.
            <motion.li
              key={p._id}
              layout={arriving ? "position" : false}
              initial={arriving?.has(p._id) ? { opacity: 0, y: -8 } : false}
              animate={{ opacity: 1, y: 0 }}
              // The fade waits a beat so the cards below have mostly cleared its space.
              transition={{ default: { duration: 0.25, ease: easeOut, delay: 0.1 }, layout: spring }}
            >
              <PostCard post={p} creator={creator} unread={p.publishedAt > seenAt} now={now} />
            </motion.li>
          )
        );
      })}
    </ol>
  );
}

// One body per kind of post, so cards of a kind share a shape whatever their text length.
const BODY = {
  video: "mt-1 line-clamp-2 text-muted",
  article: "mt-1 line-clamp-3 text-muted",
  note: "line-clamp-6",
} as const;

const kindOf = (post: Post): keyof typeof BODY => (!post.title ? "note" : post.platform === "youtube" ? "video" : "article");

function PostCard({ post, creator, unread, now }: { post: Post; creator: Creator; unread: boolean; now: number }) {
  return (
    <a
      data-post
      href={post.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-keyshortcuts="j k o"
      className="card press block scroll-mt-20 rounded-card bg-surface p-5"
    >
      <div className="flex items-center gap-2">
        <Avatar creator={creator} size={24} />
        <span className="min-w-0 truncate font-medium">{creator.name}</span>
        <Badge platform={post.platform} />
        {unread && <span className="size-2 flex-none rounded-full bg-accent" role="img" aria-label="New" />}
        <time dateTime={new Date(post.publishedAt).toISOString()} className="num ml-auto flex-none text-muted">
          {postTime(post.publishedAt, now)}
        </time>
      </div>
      <div className="mt-3 flex gap-4">
        <div className="min-w-0 flex-1">
          {post.title && <h3 className="line-clamp-2 text-[16px] font-semibold leading-6 text-pretty">{post.title}</h3>}
          {post.text && (
            <p className={clsx("max-w-[68ch] whitespace-pre-line break-words", BODY[kindOf(post)])}>
              {post.text}
            </p>
          )}
        </div>
        {post.thumbnailUrl && (
          // The frame holds the space and a tone while the picture loads.
          <span className="aspect-video w-24 flex-none self-start overflow-hidden rounded-xl bg-hover sm:w-40">
            <Img src={post.thumbnailUrl} loading="lazy" className="thumb size-full object-cover" />
          </span>
        )}
      </div>
    </a>
  );
}

function Tail({ cursor, lastPost, onMore, creators, filter, now }: Props & { cursor: Cursor | null; lastPost: Post | undefined; onMore: (c: Cursor) => void }) {
  if (cursor) {
    return (
      <button
        type="button"
        onClick={() => onMore(cursor)}
        className="press ghost mx-auto mt-6 block h-[38px] rounded-full bg-surface px-5 font-medium"
      >
        Load older posts
      </button>
    );
  }
  const who = filter ? (creators.find((c) => c._id === filter)?.name ?? "this creator") : `your ${plural(creators.length, "creator")}`;
  return <CaughtUp text={`That's everything from ${who}${lastPost ? ` ${since(lastPost.publishedAt, now)}` : ""}.`} />;
}

const CAUGHT_UP_KEY = "curatedfeed:caughtUp";

// The product's promise. The first time it scrolls into view in a session the check draws itself; after that it rests.
function CaughtUp({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(() => sessionStorage.getItem(CAUGHT_UP_KEY) !== null);
  useEffect(() => {
    if (visible) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      sessionStorage.setItem(CAUGHT_UP_KEY, "1");
      setVisible(true);
      io.disconnect();
    });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, [visible]);
  return (
    <div ref={ref} data-visible={visible || undefined} className="caught-up mt-4 rounded-card bg-surface px-5 py-10 text-center">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden className="mx-auto mb-3">
        <path d="M6 14.5 11.5 20 22 8.5" pathLength={1} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h3 className="text-[16px] font-semibold leading-6">You're all caught up</h3>
      <p className="mt-1 text-muted">{text}</p>
    </div>
  );
}

// Portalled: an ancestor's filter or transform would pin a fixed element to that ancestor instead of the screen.
function NewPill({ count, onShow }: { count: number; onShow: () => void }) {
  return createPortal(
    <div aria-live="polite">
      <AnimatePresence>
        {count > 0 && (
          <motion.div
            key="pill"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.15, ease: easeOut } }}
            transition={{ duration: 0.2, ease: easeOut }}
            className="fixed left-1/2 top-14 z-20 -translate-x-1/2 lg:top-[76px]"
          >
            <button
              type="button"
              onClick={onShow}
              className="press num h-[38px] rounded-full bg-ink px-5 font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.16)]"
            >
              <NumberFlow value={count} /> {count === 1 ? "new post" : "new posts"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

function EmptyFeed({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="rounded-card bg-surface px-5 py-10 text-center">
      <h3 className="text-[16px] font-semibold leading-6">Your feed is empty</h3>
      <p className="mx-auto mt-1 max-w-[46ch] text-muted">
        Follow a YouTube channel, a Bluesky or Mastodon profile, or a blog, and their posts appear here, newest first.
      </p>
      <button type="button" onClick={onAdd} className="press mt-5 h-[38px] rounded-full bg-ink px-5 font-medium text-white">
        Add a creator
      </button>
    </div>
  );
}

// The card's shape at its real size, flat bars in the panel tone, no shimmer.
function Skeleton() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-card bg-surface p-5">
          <div className="flex h-5 items-center gap-2">
            <span className="size-6 rounded-full bg-active" />
            <span className="h-3.5 w-28 rounded-full bg-active" />
          </div>
          <div className="mt-3 flex gap-4">
            <div className="flex-1">
              <div className="flex h-6 items-center">
                <span className="h-4 w-3/4 rounded-full bg-active" />
              </div>
              <div className="mt-1 flex h-10 flex-col justify-around">
                <span className="h-3 w-full rounded-full bg-active" />
                <span className="h-3 w-2/3 rounded-full bg-active" />
              </div>
            </div>
            <span className="aspect-video w-24 flex-none rounded-xl bg-active sm:w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export class FeedBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-card bg-surface px-5 py-10 text-center">
        <h3 className="text-[16px] font-semibold leading-6">Couldn't load the feed</h3>
        <p className="mt-1 text-muted">Your creators and posts are safe. Check the connection, then try again.</p>
        <button type="button" onClick={() => location.reload()} className="press ghost mt-5 h-[38px] rounded-full border border-control px-5 font-medium">
          Retry
        </button>
      </div>
    );
  }
}
