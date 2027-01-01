/*
 * Formatting + small shared helpers, ported verbatim from the reference file.
 * Pure — no React, no DOM.
 *
 * Functions that need "now" take it as a parameter with a default of
 * `new Date()` so tests can inject a fixed clock (like passing `now=` into a
 * Python function instead of calling datetime.now() inside it).
 */

/** Compact axis labels: $1.2M / $14k / $980. */
export const fmtK = (v: unknown): string => {
  const n = Number(v) || 0;
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return "$" + Math.round(n / 1e3) + "k";
  return "$" + Math.round(n);
};

/** The two everyday money formats, each built once and reused — a lazily
 * filled module-level cache, like a memoized global in Python: fmt runs
 * hundreds of times per screen, and building an Intl.NumberFormat is the
 * slow part. Built on first use rather than at import, so code that only
 * needs the date helpers below never pays for them (or trips on a picky
 * Intl engine). */
const CURRENCY = { style: "currency", currency: "USD" } as const;
let withCents: Intl.NumberFormat | undefined;
let wholeDollars: Intl.NumberFormat | undefined;

/** Currency formatting; whole dollars once |n| ≥ 1000, cents below that.
 * Custom `opts` (rare) still get a formatter of their own. */
export const fmt = (n: number, opts?: Intl.NumberFormatOptions): string => {
  const whole = Math.abs(n) >= 1000;
  if (opts) {
    const options = { ...CURRENCY, maximumFractionDigits: whole ? 0 : 2, ...opts };
    return new Intl.NumberFormat("en-US", options).format(n);
  }
  // `??=` assigns only if still undefined — like `x = x or make()` in Python.
  if (whole) {
    wholeDollars ??= new Intl.NumberFormat("en-US", { ...CURRENCY, maximumFractionDigits: 0 });
    return wholeDollars.format(n);
  }
  withCents ??= new Intl.NumberFormat("en-US", { ...CURRENCY, maximumFractionDigits: 2 });
  return withCents.format(n);
};

/** Random-enough id for local, single-user data (not a UUID on purpose — reference behavior). */
export const uid = (): string =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Format a Date as YYYY-MM-DD on the LOCAL calendar — "the date is whatever
 * your device's calendar said when you logged it". The reference used
 * toISOString() (UTC), which for a UTC+8 user stamped anything logged before
 * ~8am with yesterday's date. Dates already stored under the old convention
 * are plain strings and load unchanged.
 */
export const toLocalISO = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** Today as YYYY-MM-DD, local calendar. */
export const todayISO = (now: Date = new Date()): string => toLocalISO(now);

/**
 * Milliseconds from `now` until the next local day begins — when "today"
 * turns over. Built from the calendar (`new Date(y, m, d + 1)` = the next
 * day's first instant), not `now + 24h`, so daylight-saving days of 23 or
 * 25 hours land exactly; month/year overflow is handled by Date itself
 * (day 32 of October = November 1). Always > 0.
 */
export const msUntilNextDay = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();

/** Current month as YYYY-MM, local calendar. */
export const monthKey = (d: Date = new Date()): string =>
  toLocalISO(d).slice(0, 7);

export const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

/** "June" (or "June 2026") for a YYYY-MM key — display only. */
export const monthLabel = (ym: string, withYear = false): string => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", withYear ? { month: "long", year: "numeric" } : { month: "long" });
};

/** "Sep 2026" — monthLabel(ym, true) for where the full name doesn't fit. */
export const shortMonthLabel = (ym: string): string => {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
};

/** "Sep 15" — local calendar, consistent with todayISO/monthKey. */
export const shortDate = (dt: Date): string =>
  `${MONTH_NAMES[dt.getMonth()]} ${dt.getDate()}`;

/**
 * A ledger day's heading: "Today", "Yesterday", else "Sun, Dec 20" — with
 * the year when `withYear` (a search across seasons can span several).
 * `today` is YYYY-MM-DD. A save can hold an empty or unreadable date, so
 * those read "No date" rather than "Invalid Date".
 */
export const dayHeading = (date: string, today: string, withYear = false): string => {
  const [y, m, d] = today.split("-").map(Number);
  if (date === today) return "Today";
  // Day 0 of a month = the last day of the month before; Date handles it.
  if (date === toLocalISO(new Date(y, m - 1, d - 1))) return "Yesterday";
  const dt = new Date(date + "T12:00");
  if (Number.isNaN(dt.getTime())) return "No date";
  return dt.toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });
};
