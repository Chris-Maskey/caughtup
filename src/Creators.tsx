import { Menu } from "@base-ui/react/menu";
import NumberFlow from "@number-flow/react";
import clsx from "clsx";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import type { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { PLATFORMS, type Platform } from "../convex/lib/platforms";
import { initials, tint } from "./format";

export type Creator = FunctionReturnType<typeof api.creators.list>[number];

export function Avatar({ creator, size }: { creator: Pick<Creator, "name" | "avatarUrl">; size: number }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (creator.avatarUrl && !broken) {
    return (
      <img
        src={creator.avatarUrl}
        alt=""
        style={style}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="flex-none rounded-full object-cover"
      />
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
  creators: Creator[];
  filter: Id<"creators"> | null;
  setFilter: (id: Id<"creators"> | null) => void;
  justAdded: Id<"creators"> | undefined;
  removing: Id<"creators"> | undefined;
  onRemove: (creator: Creator) => void;
};

export function Creators({ creators, filter, setFilter, justAdded, removing, onRemove }: Props) {
  return (
    <section aria-labelledby="creators-title" className="rounded-card bg-surface p-5 lg:sticky lg:top-20">
      <div className="flex items-baseline justify-between">
        <h2 id="creators-title" className="font-semibold">
          Your creators
        </h2>
        <span className="num text-muted">
          <NumberFlow value={creators.length} /> of 200
        </span>
      </div>
      {creators.length === 0 ? (
        <p className="mt-3 text-muted">Nobody yet. Paste a profile link to follow someone.</p>
      ) : (
        <ul className="-mx-2 mt-3 flex flex-col gap-1 lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto">
          {creators.map((c) => {
            const selected = filter === c._id;
            return (
              <li
                key={c._id}
                className={clsx(
                  "flex items-center gap-1 rounded-2xl pr-1",
                  selected && "bg-active",
                  c._id === justAdded && "creator-added",
                  c._id === removing && "creator-removing",
                )}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilter(selected ? null : c._id)}
                  className="press ghost flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-2 text-left"
                >
                  <Avatar creator={c} size={32} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="mt-1 flex gap-1">
                      <Badge platform={c.platform} />
                      {c.lastError && (
                        <span
                          title={c.lastError}
                          className="flex-none whitespace-nowrap rounded-full bg-pill-negative px-2 text-[12px] leading-5 text-pill-negative-ink"
                        >
                          Feed failing
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                <Menu.Root>
                  <Menu.Trigger
                    aria-label={`Options for ${c.name}`}
                    className="press ghost flex size-9 flex-none items-center justify-center rounded-full text-muted"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="currentColor">
                      <circle cx="3" cy="8" r="1.5" />
                      <circle cx="8" cy="8" r="1.5" />
                      <circle cx="13" cy="8" r="1.5" />
                    </svg>
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner align="end" sideOffset={4} className="z-30">
                      <Menu.Popup className="popup min-w-48 rounded-2xl bg-ground p-1 shadow-[0_8px_24px_rgba(0,0,0,0.12)] outline-none">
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
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export const itemClass = "flex h-9 cursor-default items-center rounded-xl px-3 outline-none select-none data-[highlighted]:bg-hover";
