/*
 * Shared chart hooks, verbatim from the reference.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { msUntilNextDay, todayISO } from "../engine/format";
import { isEnterInBox } from "./bits";

/**
 * Entry-animation trigger: flips true one frame after mount so CSS
 * transitions (clip-rect widths, donut scale) animate from their start state.
 */
export function useReveal(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  return on;
}

/**
 * Two-step confirm for destructive taps (CLAUDE.md: nothing destroys data
 * without an explicit two-step confirm) — row deletes, and the shed's Start
 * fresh / Replant (ids "reset" / "replant"). `arm(id)` swaps that control
 * for its "Delete?" / "Really…?" confirm; it quietly disarms after `ms`,
 * only one item is armed at a time, and re-arming cancels the previous
 * timer. Returns a plain object — like a small Python class instance whose
 * attributes the component reads.
 */
export function useArmed(ms = 4000) {
  const [armedId, setArmedId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // No stray disarm firing after the component is gone.
  useEffect(() => () => clearTimeout(timer.current), []);
  const arm = (id: string) => {
    setArmedId(id);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setArmedId(null), ms);
  };
  const disarm = () => {
    clearTimeout(timer.current);
    setArmedId(null);
  };
  return { armedId, arm, disarm };
}

/**
 * "Tap a row to edit it": one list whose rows each open a form in their own
 * place (the ledger, the vines, the plots, the holdings). It holds what they
 * all need — which row is open, whether its form was touched, where focus
 * goes, and the guards against double-taps. The boxes' own state stays in
 * the component; `draft` is those boxes as one string, so the hook can tell
 * a touched form from an untouched one without knowing what's in it.
 *
 * To use it: put `cardRef` on the list's card, `listProps` on the list and
 * `formProps(id, save)` on the open form, give each row's button
 * `data-entry={id}`, and the card's title `tabIndex={-1}`.
 *
 * `typeAtOnce` is for a form with a single box: opening it puts the cursor
 * there on a phone too, since typing is all you can have come to do.
 */
export function useRowEditor(draft: string, { typeAtOnce = false } = {}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  // The form's boxes as they were when it opened — to tell a touched form.
  const [openedWith, setOpenedWith] = useState("");
  const unsaved = editingId !== null && draft !== openedWith;
  // Set when another row is tapped while this form has unsaved changes.
  const [nudged, setNudged] = useState(false);
  const { armedId, arm, disarm } = useArmed();
  const cardRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLInputElement>(null); // the form's first box
  const coarsePointer = useMediaQuery("(pointer: coarse)");
  // Where keyboard focus goes once the form has closed: a row's id, or
  // "title". null = nothing to do (the form wasn't just closed by us).
  const focusNext = useRef<string | null>(null);

  // Opening, closing and arming all move things under your finger, so the
  // second half of a double-tap would land on something you never aimed at:
  // "Income" in the form that just opened, or the armed "Delete?". The list
  // ignores it: a browser numbers quick repeat clicks in `detail` (2, 3, …),
  // and since phones may not, also any tap within 0.4s of such a change.
  // Keyboard presses have detail 0; there it's a held Enter that repeats.
  // Starts at "now", the moment the tab opened: "Log one" on the Overview can
  // sit right where the 🌵 button appears. (Only the first render's value counts.)
  const changedAt = useRef(performance.now());
  /** Something in the list just moved: ignore taps for the next 0.4s. */
  const moved = () => { changedAt.current = performance.now(); };
  const ignoreStrayClick = (e: MouseEvent) => {
    if (e.detail > 1 || (e.detail === 1 && performance.now() - changedAt.current < 400)) e.stopPropagation();
  };
  const ignoreHeldEnter = (e: KeyboardEvent) => {
    if (e.key === "Enter" && e.repeat && e.target instanceof HTMLButtonElement) e.preventDefault();
  };

  /** Bring the open form on screen (clear of the phone tab bar) and into focus. */
  const showForm = () => {
    // On touch, focusing a box would raise the keyboard over a form you may
    // only want to read or delete from — so focus the form itself.
    if (coarsePointer && !typeAtOnce) formRef.current?.focus({ preventScroll: true });
    else boxRef.current?.focus({ preventScroll: true });
    // "nearest": scroll only as far as needed; not at all if it's all visible.
    // The page's scroll-padding (global.css) keeps it above the tab bar.
    formRef.current?.scrollIntoView({ block: "nearest" });
  };
  // Opening or closing swaps a row for a form, which drops keyboard focus to
  // the page. So after every swap: into the new form, or back to the row
  // (found by id — a ledger entry's new date moves it), or on to its neighbour.
  useEffect(() => {
    if (editingId) return showForm();
    const target = focusNext.current;
    focusNext.current = null;
    if (!target) return;
    const card = cardRef.current;
    const row = card?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(target)}"]`);
    // Let go of the old box first. A precaution for Safari (Chrome doesn't
    // need it): focus that code moves on from a text box may count as keyboard
    // focus, which would leave an outline on the row after a tap.
    (document.activeElement as HTMLElement | null)?.blur();
    // The row can be gone (last one deleted, or re-dated to another month).
    if (row) row.focus();
    else card?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  /**
   * Open a row's form; `opened` is its `draft` before anything is typed.
   * False = another form has unsaved changes: that one is pointed at and kept,
   * so don't fill the boxes. (No formRef = its row is gone, deleted in another tab.)
   */
  const open = (id: string, opened: string): boolean => {
    moved();
    if (unsaved && formRef.current) {
      setNudged(true);
      showForm();
      return false;
    }
    setOpenedWith(opened);
    disarm();
    setNudged(false);
    setEditingId(id);
    return true;
  };
  /** Close the form, then put keyboard focus on `next` (a row's id or "title"). */
  const close = (next: string) => {
    focusNext.current = next;
    moved();
    disarm();
    setNudged(false);
    setEditingId(null);
  };

  return {
    editingId, unsaved, nudged, cardRef, formRef, boxRef, moved, open, close,
    /** Close without touching focus (the form left the screen by other means). */
    drop: () => setEditingId(null),
    /** The open form's Delete was tapped once; the next tap counts. */
    armed: editingId !== null && armedId === editingId,
    arm: () => { moved(); if (editingId) arm(editingId); },
    /** On whatever holds the rows: swallows double-taps and a held Enter. */
    listProps: { onClickCapture: ignoreStrayClick, onKeyDownCapture: ignoreHeldEnter },
    /** On the open form: Enter in a box saves, Escape closes. */
    formProps: (id: string, save: () => void) => ({
      ref: formRef, className: "mg-entry-form", tabIndex: -1, role: "group",
      onKeyDown: (e: KeyboardEvent) => {
        if (isEnterInBox(e) && !e.repeat) {
          // Saving moves focus to the row, a button — and the rest of this
          // same key press would then press it, reopening the form.
          // preventDefault stops it here.
          e.preventDefault();
          save();
        }
        if (e.key === "Escape") close(id);
      },
      onChange: () => setNudged(false),
    }),
  };
}

/**
 * Today's local date (YYYY-MM-DD), kept current while the app stays open.
 * Memos that depend on the clock add it as a key — like a Python
 * lru_cache keyed on the date — so "today" numbers (daily pace, due dates,
 * the header month) turn over at midnight instead of on the next save.
 *
 * Checks at the next local midnight (a timer, rescheduled each day),
 * whenever the tab is shown or focused, and once a minute: a sleeping phone
 * or a throttled background tab can miss the timer entirely, and waking up
 * is exactly when a stale "today" would be seen. The value only changes
 * when the DATE does, so these checks don't re-render anything on the same day.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => todayISO());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      // Same string → React skips the re-render (setState bails out on an
      // unchanged value, like an `if new != old` guard).
      setToday(todayISO());
      clearTimeout(timer);
      // +1s past midnight: timers can fire a hair early; a too-early check
      // just finds the same date and schedules again.
      timer = setTimeout(check, msUntilNextDay(new Date()) + 1000);
    };
    const onWake = () => { if (document.visibilityState === "visible") check(); };
    check();
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    // Safety net: a laptop that sleeps through midnight with this window
    // focused gets neither event, and timers don't count time asleep — so
    // also look once a minute. Free on an unchanged day (setState bails out).
    const minutely = setInterval(check, 60_000);
    return () => {
      clearInterval(minutely);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
    };
  }, []);
  return today;
}

/**
 * A form's date field that defaults to today — and keeps following today
 * for as long as the user hasn't picked a date of their own. A Log tab left
 * open overnight would otherwise stamp the morning's first entry with
 * yesterday's date. A different date the user chose (backdating a receipt)
 * is never moved; re-picking today's date looks the same as the untouched
 * default, so that one follows too. Returns the same [value, setter] pair
 * as useState.
 */
export function useDateDefault(today: string) {
  const [date, setDate] = useState(today);
  // The "today" the field last followed. A ref, not state: remembering it
  // must not itself cause a render (like a plain attribute on self).
  const followed = useRef(today);
  useEffect(() => {
    // Still showing the old default → move to the new day; anything else
    // was picked by the user and stays. (Function form: read the CURRENT
    // field value, not the one from the render that scheduled this.)
    setDate((d) => (d === followed.current ? today : d));
    followed.current = today;
  }, [today]);
  return [date, setDate] as const;
}

/**
 * Reactive media-query match — re-renders when the query flips (resize,
 * rotation). Used for copy that adapts to the space available (e.g. the
 * search placeholder on very narrow phones).
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener("change", onChange);
    onChange(); // sync in case the query changed between render and effect
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/**
 * Map a pointer event into an SVG's viewBox x-coordinate. getScreenCTM
 * accounts for preserveAspectRatio letterboxing exactly — the element is
 * often wider than the drawing, which skewed the old proportional math.
 * Falls back to the proportional estimate if the CTM isn't available.
 */
export function svgX(el: SVGSVGElement, e: PointerEvent<SVGSVGElement>, W: number): number {
  const ctm = el.getScreenCTM();
  if (ctm) return new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()).x;
  const r = el.getBoundingClientRect();
  return ((e.clientX - r.left) / r.width) * W;
}

/**
 * The chart's real on-screen size in CSS pixels, kept current as the
 * container resizes (rotation, window resize, a card reflowing). Charts draw
 * with W/H = this size and viewBox="0 0 W H", so one drawing unit is one
 * pixel: fontSize="11" really renders at 11px and the plot fills its box at
 * every width, instead of a fixed 640-wide drawing squeezed to fit.
 *
 * `ref` is a callback ref (React calls it with the element when it mounts,
 * null when it goes) — like registering a callback rather than holding a
 * pointer, so a chart that first renders nothing (too little data) still
 * starts measuring once its <svg> appears. Measured in a layout effect,
 * before the browser paints, so the fallback size is never seen.
 */
export function useChartSize(fallbackW: number, fallbackH: number) {
  const [el, setEl] = useState<SVGSVGElement | null>(null);
  const [size, setSize] = useState({ w: fallbackW, h: fallbackH });
  useLayoutEffect(() => {
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return; // hidden — keep the last size
      // Same numbers → hand back the same object so React skips the re-render.
      setSize((s) => (s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return { ref: setEl, el, W: size.w, H: size.h };
}

/**
 * Tooltip hit-testing for line charts: maps the pointer's x position into
 * viewBox space and rounds to the nearest data index. Touch-friendly — no
 * per-point hover targets needed. `el` is the chart's <svg> (useChartSize).
 */
export function useNearest(el: SVGSVGElement | null, W: number, pl: number, pr: number, n: number) {
  const [hi, setHi] = useState<number | null>(null);
  const locate = (e: PointerEvent<SVGSVGElement>) => {
    if (!el || n < 2) return;
    const fx = svgX(el, e, W);
    setHi(Math.max(0, Math.min(n - 1, Math.round(((fx - pl) / (W - pl - pr)) * (n - 1)))));
  };
  return { hi, locate, clear: () => setHi(null) };
}
