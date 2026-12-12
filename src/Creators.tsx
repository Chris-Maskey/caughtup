import { Menu } from "@base-ui/react/menu";
import NumberFlow from "@number-flow/react";
import clsx from "clsx";
import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { PLATFORMS, type Platform } from "../convex/lib/platforms";
import { initials, tint } from "./format";
import { easeOut } from "./motion";

export type Creator = FunctionReturnType<typeof api.creators.list>[number];

// Fades in once loaded, so a picture never pops in; its parent holds the space.
export function Img({ className, ...props }: React.ComponentProps<"img">) {
  return (
    <img
      alt=""
      referrerPolicy="no-referrer"
      {...props}
      ref={(el) => {
        if (el?.complete && el.naturalWidth) el.dataset.loaded = "";
      }}
      onLoad={(e) => {
        e.currentTarget.dataset.loaded = "";
      }}
      className={clsx("fade-img", className)}
    />
  );
}

export function Avatar({ creator, size }: { creator: Pick<Creator, "name" | "avatarUrl">; size: number }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (creator.avatarUrl && !broken) {
    // A neutral disc holds the place until the picture fades in; the creator's tint is for the initials fallback.
    return (
      <span style={style} className="flex-none overflow-hidden rounded-full bg-hover">
        <Img src={creator.avatarUrl} onError={() => setBroken(true)} className="size-full object-cover" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      style={{ ...style, ...tint(creator.name), fontSize: size * 0.38 }}
      className="flex flex-none items-center justify-center rounded-full font-semibold"
    >
      {initials(creator.name)}
    </span>
  );
}

export function Badge({ platform }: { platform: Platform }) {
  return (
    <span className="flex-none whitespace-nowrap rounded-full bg-pill px-2 text-[12px] leading-5 text-pill-ink">
      {PLATFORMS[platform].label}
    </span>
  );
}

type Props = {
  creators: Creator[] | undefined;
  filter: Id<"creators"> | null;
  setFilter: (id: Id<"creators"> | null) => void;
  onRemove: (creator: Creator) => void;
};

export function Creators({ creators, filter, setFilter, onRemove }: Props) {
  return (
    <section aria-labelledby="creators-title" className="rounded-card bg-surface p-5 lg:sticky lg:top-20">
      <div className="flex items-baseline justify-between">
        <h2 id="creators-title" className="font-semibold">
          Your creators
        </h2>
        {creators && (
          <span className="num text-muted">
            <NumberFlow value={creators.length} /> of 200
          </span>
        )}
      </div>
      <div className="relative mt-3">
        <AnimatePresence initial={false} mode="popLayout">
          {creators === undefined ? (
            <motion.div key="loading" aria-busy exit={{ opacity: 0 }} transition={{ duration: 0.15, ease: easeOut }} className="-mx-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="my-0.5 flex h-[60px] items-center gap-3 px-2">
                  <span className="size-8 flex-none rounded-full bg-active" />
                  <span className="flex flex-col gap-2">
                    <span className="h-3.5 w-28 rounded-full bg-active" />
                    <span className="h-3 w-16 rounded-full bg-active" />
                  </span>
                </div>
              ))}
            </motion.div>
          ) : creators.length === 0 ? (
            <motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-muted">
              Nobody yet. Paste a profile link to follow someone.
            </motion.p>
          ) : (
            <motion.ul
              key="list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: easeOut }}
              className="-mx-2 lg:max-h-[calc(100vh-200px)] lg:overflow-y-auto"
            >
              <AnimatePresence initial={false}>
                {creators.map((c) => (
                  <CreatorRow key={c._id} creator={c} selected={filter === c._id} setFilter={setFilter} onRemove={onRemove} />
                ))}
              </AnimatePresence>
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

function CreatorRow({ creator: c, selected, setFilter, onRemove }: { creator: Creator; selected: boolean } & Pick<Props, "setFilter" | "onRemove">) {
  return (
    // Height opens and closes the gap, so the rows below follow it; the margins live inside so nothing is left at 0.
    <motion.li
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1, transition: { duration: 0.22, ease: easeOut } }}
      exit={{ height: 0, opacity: 0, transition: { duration: 0.16, ease: easeOut } }}
      className="overflow-hidden"
    >
      <div className={clsx("my-0.5 flex items-center gap-1 rounded-2xl pr-1", selected && "bg-active")}>
        <button
          type="button"
          aria-pressed={selected}
          onClick={() => setFilter(selected ? null : c._id)}
          className="press ghost flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-2 text-left focus-visible:outline-offset-[-2px]"
        >
          <Avatar creator={c} size={32} />
          <span className="min-w-0">
            <span className="block truncate font-medium">{c.name}</span>
            <span className="mt-1 flex gap-1">
              <Badge platform={c.platform} />
              {c.lastError && (
                <span className="flex-none whitespace-nowrap rounded-full bg-pill-negative px-2 text-[12px] leading-5 text-pill-negative-ink">
                  Feed failing
                </span>
              )}
            </span>
          </span>
        </button>
        <Menu.Root>
          <Menu.Trigger
            aria-label={`Options for ${c.name}`}
            className="press ghost flex size-9 flex-none items-center justify-center rounded-full text-muted focus-visible:outline-offset-[-2px]"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="currentColor">
              <circle cx="3" cy="8" r="1.5" />
              <circle cx="8" cy="8" r="1.5" />
              <circle cx="13" cy="8" r="1.5" />
            </svg>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner align="end" sideOffset={4} className="z-30">
              <Menu.Popup className="popup min-w-48 max-w-72 rounded-2xl bg-ground p-1 shadow-[0_8px_24px_rgba(0,0,0,0.12)] outline-none">
                {c.lastError && <p className="px-3 py-2 text-[12px] leading-4 text-muted">Last fetch failed: {c.lastError}</p>}
                <Menu.Item className={itemClass} onClick={() => setFilter(selected ? null : c._id)}>
                  {selected ? "Show all creators" : "Show only their posts"}
                </Menu.Item>
                <Menu.Item className={itemClass} onClick={() => window.open(c.profileUrl, "_blank", "noopener")}>
                  Open profile
                </Menu.Item>
                <Menu.Item className={itemClass} onClick={() => onRemove(c)}>
                  Remove
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </div>
    </motion.li>
  );
}

export function Spinner() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="spin">
      <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
      <path d="M12.5 7A5.5 5.5 0 0 0 7 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export const itemClass = "flex h-9 cursor-default items-center rounded-xl px-3 outline-none select-none data-[highlighted]:bg-hover";
