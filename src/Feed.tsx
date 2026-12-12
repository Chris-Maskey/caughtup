import NumberFlow from "@number-flow/react";
import clsx from "clsx";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, motion } from "motion/react";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Avatar, Badge, type Creator } from "./Creators";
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

export function Feed(props: Props) {
  const { creators, filter, anchor, setAnchor } = props;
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

  if (creators.length === 0) return <EmptyFeed onAdd={props.onAdd} />;
  if (live === undefined) return <Skeleton />;

  const fresh = anchor === undefined ? [] : live.posts.filter((p) => p.publishedAt > anchor);
  const first = anchor === undefined ? live.posts : live.posts.filter((p) => p.publishedAt <= anchor);
  const more = (c: Cursor) => setCursors((cs) => [...cs, c]);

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

function PostCard({ post, creator, unread, now }: { post: Post; creator: Creator; unread: boolean; now: number }) {
  return (
    <>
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
            {post.title && <h3 className="line-clamp-2 text-[16px] font-semibold leading-6">{post.title}</h3>}
            {post.text && (
              <p className={clsx("whitespace-pre-line break-words", post.title ? "mt-1 line-clamp-3 text-muted" : "line-clamp-6")}>
                {post.text}
              </p>
            )}
          </div>
          {post.thumbnailUrl && (
            <img
              src={post.thumbnailUrl}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="aspect-video w-24 flex-none self-start rounded-xl object-cover sm:w-40"
            />
          )}
        </div>
      </a>
    </>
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

function CaughtUp({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) {
        setVisible(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} data-visible={visible || undefined} className="caught-up mt-4 rounded-card bg-surface px-5 py-10 text-center">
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
      <button type="button" onClick={onAdd} className="press mt-5 h-[38px] rounded-full bg-accent px-5 font-medium text-white">
        Add a creator
      </button>
    </div>
  );
}

function Skeleton() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[132px] rounded-card bg-surface" />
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
      <div role="alert" className="rounded-card bg-surface px-5 py-6">
        <p>Couldn't load the feed.</p>
        <button type="button" onClick={() => location.reload()} className="mt-2 font-medium underline">
          Retry
        </button>
      </div>
    );
  }
}
