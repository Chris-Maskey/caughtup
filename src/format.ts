const DAY = 86_400_000;

// A stable pale tint per creator, from their name.
export function tint(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return { background: `hsl(${h} 55% 91%)`, color: `hsl(${h} 40% 28%)` };
}

export function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "?";
}

function startOfDay(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const dayMonth = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long" });
const dayMonthShort = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

// Card timestamps: "14:05" today, "Yesterday", "3 Dec".
export function postTime(t: number, now: number) {
  const today = startOfDay(now);
  if (t >= today) return time.format(t);
  if (t >= today - DAY) return "Yesterday";
  return dayMonthShort.format(t);
}

// "since this morning", "since 21:58", "since last night", "since Tuesday", "since 3 November".
export function since(t: number, now: number) {
  const today = startOfDay(now);
  const h = new Date(t).getHours();
  if (t >= today) return h < 12 ? "since this morning" : `since ${time.format(t)}`;
  if (t >= today - DAY) return h < 12 ? "since yesterday morning" : h < 18 ? "since yesterday afternoon" : "since last night";
  if (t >= today - 6 * DAY) return `since ${weekday.format(t)}`;
  return `since ${dayMonth.format(t)}`;
}

export function partOfDay(now: number) {
  const h = new Date(now).getHours();
  return h >= 5 && h < 12 ? "Morning" : h >= 12 && h < 18 ? "Afternoon" : "Evening";
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
