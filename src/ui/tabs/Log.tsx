/*
 * LOG — the daily driver: add expenses/income, browse this month's ledger.
 * Rows are for reading; tap one to edit or delete it.
 */
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";
import type { State, Transaction } from "../../engine/types";
import { CATEGORIES } from "../../engine/types";
import type { Derived, MonthView } from "../../engine/stats";
import { isDraw } from "../../engine/stats";
import { canRemoveTransaction, linkedAmountBounds } from "../../engine/state";
import type { JournalFilter } from "../../engine/journal";
import { groupByDate, isFilterActive, matchesFilter, newestDateFirst, SAVING_LABEL } from "../../engine/journal";
import { dayHeading, fmt, monthLabel } from "../../engine/format";
import { C, inputStyle } from "../theme";
import { useDateDefault, useMediaQuery } from "../hooks";
import { CardTitle, Empty, Field, isEnterInBox, XIcon } from "../bits";

/** Rows rendered per "page" of the ledger — more revealed via Show more. */
const PAGE = 40;

/**
 * The Type dropdown's story-based kinds: the basic transaction types plus
 * narrower slices distinguished by what the entry is LINKED to (a different
 * axis from category — a draw has a category like any expense).
 */
type FilterKind = "all" | "expense" | "draw" | "income" | "saving" | "goalSaving" | "investment";
const KIND_FILTER: Record<FilterKind, Pick<JournalFilter, "type" | "link">> = {
  all: {},
  expense: { type: "expense" },
  draw: { type: "expense", link: "goal" },
  income: { type: "income" },
  saving: { type: "saving" },
  goalSaving: { type: "saving", link: "goal" },
  investment: { type: "saving", link: "holding" },
};
const KIND_OPTIONS: [FilterKind, string][] = [
  ["all", "All"],
  ["expense", "🧾 Expenses"],
  ["draw", "🌸 Spent from goals"],
  ["income", "💵 Income"],
  ["saving", "🪴 Savings"],
  ["goalSaving", "💧 Sent to goals"],
  ["investment", "🌳 Orchard investments"],
];
/** Save / Cancel / Delete in the edit form: as tall as its boxes (40px). */
const formButton: CSSProperties = {
  height: 40, padding: "0 11px", borderRadius: 10, fontWeight: 700, fontSize: 13, cursor: "pointer",
  // Three parts, not `border: …`: callers override just the colour, and React
  // warns when a shorthand and one of its parts are mixed.
  borderWidth: 1.5, borderStyle: "solid", borderColor: C.border, background: "transparent",
};
/** Kinds whose entries carry a meaningful category (draws do — they're expenses). */
const CATEGORY_KINDS: FilterKind[] = ["all", "expense", "draw"];

export function Log({ state, d, view, today, addTransaction, deleteTransaction, updateTransaction, markNoSpend, initialFilter }: {
  state: State;
  d: Derived;
  /** A browsed past month; null/undefined = today. */
  view?: MonthView | null;
  /** Today's local date (App's useToday) — the new entry's default date follows it. */
  today: string;
  addTransaction: (tx: Omit<Transaction, "id">) => void;
  deleteTransaction: (id: string) => void;
  updateTransaction: (id: string, patch: Partial<Omit<Transaction, "id">>) => void;
  /** Bumps the streak without a journal entry — no-spend days count as tending. */
  markNoSpend: () => void;
  /** One-shot preset from the Overview's "Spent from goals" line: mount with search open + this kind selected. */
  initialFilter?: "draw" | null;
}) {
  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("groceries");
  const [note, setNote] = useState("");
  const [date, setDate] = useDateDefault(today);

  // Inline editing — one entry at a time, in place of its row.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eType, setEType] = useState<"expense" | "income">("expense");
  const [eAmount, setEAmount] = useState("");
  const [eCategory, setECategory] = useState("groceries");
  const [eNote, setENote] = useState("");
  const [eDate, setEDate] = useState("");
  // The form's boxes as they were when it opened — to tell a touched form.
  const [openedWith, setOpenedWith] = useState("");
  const draft = JSON.stringify([eType, eAmount, eCategory, eNote, eDate]);
  const unsaved = editingId !== null && draft !== openedWith;
  // Set when another row is tapped while this form has unsaved changes.
  const [nudged, setNudged] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const eAmountRef = useRef<HTMLInputElement>(null);
  // Where keyboard focus goes once the form has closed: an entry's id, or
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
  const ignoreStrayClick = (e: MouseEvent) => {
    if (e.detail > 1 || (e.detail === 1 && performance.now() - changedAt.current < 400)) e.stopPropagation();
  };
  const ignoreHeldEnter = (e: KeyboardEvent) => {
    if (e.key === "Enter" && e.repeat && e.target instanceof HTMLButtonElement) e.preventDefault();
  };

  // Search & filters — the 🔍 morphs into a search pill; everything clears
  // when it collapses, so a narrowed list can never be an invisible mystery.
  // An initialFilter preset mounts with the pill and panel already open, so
  // the active filter is always visible.
  const [searchOpen, setSearchOpen] = useState(Boolean(initialFilter));
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(Boolean(initialFilter));
  const [fType, setFType] = useState<FilterKind>(initialFilter ?? "all");
  const [fCategory, setFCategory] = useState("all");
  const [fFrom, setFFrom] = useState("");
  const [fTo, setFTo] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE);
  const searchRef = useRef<HTMLInputElement>(null);
  const ledgerCardRef = useRef<HTMLElement>(null);
  // Below ~380px the pill can't fit the full placeholder next to its buttons.
  const narrowScreen = useMediaQuery("(max-width: 379px)");
  // Touch devices get the search pinned to the top of the viewport on focus:
  // the browser's default puts a focused input just above the on-screen
  // keyboard, which hides the results (they render below the input). Same
  // guard as the 16px input-zoom rule in global.css.
  const coarsePointer = useMediaQuery("(pointer: coarse)");
  // Scrolls the whole card (not the pill row) so its rounded top edge stays
  // on screen; .mg-search-hold adds a scroll-margin for a little breathing room.
  const pinSearchToTop = () => {
    if (coarsePointer) ledgerCardRef.current?.scrollIntoView({ block: "start" });
  };

  // Arriving with a preset (Overview's "Spent from goals") means "show me
  // these entries", so land on the ledger, not the entry form above it — on
  // a phone the filtered list was below the fold. Every width: the open
  // filter panel pushes the rows down on laptops too. A passive useEffect on
  // purpose: App's "new tab opens at its top" is a layout effect, and React
  // runs a parent's layout effects AFTER its children's, so a layout effect
  // here would be scrolled straight back to the top. Passive effects run
  // after every layout effect — and, after a click, still before the paint.
  // The empty dependency list runs it once, on mount (a bit like
  // __post_init__); the preset is only read at mount anyway.
  useEffect(() => {
    if (initialFilter) ledgerCardRef.current?.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Bring the open form on screen (clear of the phone tab bar) and into focus. */
  const showForm = () => {
    // On touch, focusing the Amount would raise the keyboard over a form you
    // may only want to read or delete from — so focus the form itself.
    if (coarsePointer) formRef.current?.focus({ preventScroll: true });
    else eAmountRef.current?.focus({ preventScroll: true });
    // "nearest": scroll only as far as needed; not at all if it's all visible.
    // The page's scroll-padding (global.css) keeps it above the tab bar.
    formRef.current?.scrollIntoView({ block: "nearest" });
  };
  // Opening or closing swaps a row for a form, which drops keyboard focus to
  // the page. So after every swap: into the new form, or back to the entry
  // (found by id — a new date moves its row), or on to its neighbour.
  useEffect(() => {
    if (editingId) return showForm();
    const target = focusNext.current;
    focusNext.current = null;
    if (!target) return;
    const card = ledgerCardRef.current;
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

  const openSearch = () => {
    setSearchOpen(true);
    // autoFocus only fires on mount; the input is always mounted (it animates),
    // so focus on the next frame once it's visible. preventScroll matters:
    // mid-animation the pill is still narrow, and the browser's scroll-into-
    // view on focus would scroll the pill's clipped contents sideways,
    // pushing the 🔍 out of the box for good.
    requestAnimationFrame(() => searchRef.current?.focus({ preventScroll: true }));
  };
  const clearFilters = () => {
    setQuery(""); setFType("all"); setFCategory("all"); setFFrom(""); setFTo("");
  };
  const closeSearch = () => {
    changedAt.current = performance.now(); // today's line appears right under the ✕
    clearFilters();
    setShowFilters(false);
    setSearchOpen(false);
  };

  // Two-step delete, same idiom as the footer's reset: first tap arms the
  // form's button ("Delete?"), auto-reverting after 4s; second tap deletes.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const armDelete = (id: string) => {
    changedAt.current = performance.now();
    setConfirmDeleteId(id);
    clearTimeout(confirmTimer.current);
    confirmTimer.current = setTimeout(() => setConfirmDeleteId(null), 4000);
  };

  const openEdit = (t: Transaction) => {
    // Another form is open with unsaved changes: don't throw them away, point
    // at it. (No formRef = its entry is gone, deleted in another tab.)
    if (unsaved && formRef.current) {
      changedAt.current = performance.now();
      setNudged(true);
      showForm();
      return;
    }
    const type = t.type === "income" ? "income" : "expense";
    changedAt.current = performance.now();
    setOpenedWith(JSON.stringify([type, String(t.amount), t.category, t.note, t.date]));
    setConfirmDeleteId(null);
    setNudged(false);
    setEditingId(t.id);
    setEType(type);
    setEAmount(String(t.amount));
    setECategory(t.category);
    setENote(t.note);
    setEDate(t.date);
  };
  /** Close the form, then put keyboard focus on `next` (an entry's id or "title"). */
  const closeEdit = (next: string) => {
    focusNext.current = next;
    changedAt.current = performance.now();
    setConfirmDeleteId(null);
    setNudged(false);
    setEditingId(null);
  };
  // Linked entries keep their type: saving entries belong to watering flows,
  // goalId/commitmentId entries have side effects a type change would orphan.
  const typeLocked = (t: Transaction) => t.type === "saving" || Boolean(t.goalId || t.commitmentId);
  // Goal-linked amounts stay inside what the goal can give back (engine
  // linkedAmountBounds): a draw can only grow by what the goal still holds,
  // and a watering can only shrink by what it still holds — otherwise
  // undoing entries later couldn't reverse them exactly.
  const canSaveFor = (t: Transaction) => {
    const a = parseFloat(eAmount);
    // A cleared date box reads "" — an undated entry belongs to no month.
    if (!(a > 0) || !eDate) return false;
    // An unchanged amount is always fine (note/date-only edits); the
    // cent-rounded bounds could otherwise sit a hair below a sub-cent amount.
    if (a === t.amount) return true;
    const { min, max } = linkedAmountBounds(state, t);
    return a >= min && a <= max;
  };
  const saveEdit = (t: Transaction) => {
    if (!canSaveFor(t)) return;
    const patch: Partial<Omit<Transaction, "id">> = { amount: parseFloat(eAmount), note: eNote.trim(), date: eDate };
    if (!typeLocked(t)) {
      patch.type = eType;
      patch.category = eType === "income" ? "other" : eCategory;
    } else if (t.type === "expense") {
      patch.category = eCategory; // draws/payments keep their type, not their category
    }
    updateTransaction(t.id, patch);
    closeEdit(t.id);
  };

  const canAdd = Boolean(amount && date); // the button's look; submit() has the real rules
  const submit = () => {
    const a = parseFloat(amount);
    if (!a || a <= 0 || !date) return; // "" date = cleared box: no month to file it in
    addTransaction({ type, amount: a, category: type === "income" ? "other" : category, note: note.trim(), date });
    setAmount(""); setNote("");
    // A phone's keyboard would cover the "added" message, so let it close.
    // With a mouse, leave focus alone: after Enter you're still in the box,
    // ready for the next entry.
    if (coarsePointer) (document.activeElement as HTMLElement | null)?.blur();
  };

  const jf: JournalFilter = {
    text: query,
    ...KIND_FILTER[fType],
    category: fCategory === "all" ? undefined : fCategory,
    from: fFrom || undefined,
    to: fTo || undefined,
  };
  const monthTx = (view ?? d).monthTx;
  // An explicit From/To overrides the month scope: a typed date range is
  // the clearest statement of intent, and intersecting it with the viewed
  // month would silently hide matches from other months — the "invisible
  // mystery" this search was built to never be. With no dates set, the
  // ledger stays month-scoped exactly as before.
  const dateScoped = Boolean(fFrom || fTo);
  const baseTx = dateScoped ? state.transactions : monthTx;
  // The row being edited is pinned into the results even if the filter no
  // longer matches it — typing in search must never swallow an open editor.
  // Sorted for display only: newest date first, so a backdated entry lands
  // among its own day's. Sort before slicing, or "Show more" would page
  // through logging order; group after, so a day cut by a page grows in place.
  const inScope = baseTx.filter((t) => t.id === editingId || matchesFilter(t, jf));
  // It stays even when its month leaves the screen (another month, a closed
  // date search, midnight on the 31st). An untouched one is closed below,
  // at the next change of month or filter.
  const strayEdit = inScope.some((t) => t.id === editingId)
    ? [] : state.transactions.filter((t) => t.id === editingId);
  const filtered = newestDateFirst([...strayEdit, ...inScope]);
  // Paging must not swallow it either: always show at least down to it.
  const editingAt = filtered.findIndex((t) => t.id === editingId); // -1 = none
  const shown = filtered.slice(0, Math.max(visibleCount, editingAt + 1));
  const hidden = filtered.length - shown.length;
  const filterActive = isFilterActive(jf);

  // Today's line, on top of the ledger until today is tended (an entry or a
  // no-spend day; both set streak.lastDate). An entry re-dated to today doesn't
  // tend it, but "nothing logged yet" would be untrue then, hence the last test.
  const todayOpen = !view && !searchOpen && state.streak.lastDate !== today && !monthTx.some((t) => t.date === today);
  // The tapped button leaves with its line, which would drop keyboard focus to
  // the page: move it to the ledger's title. The effect has no dependency list,
  // so it runs after every render: the first one after the tap settles it. If
  // the line is still there (the save was refused), the tap is forgotten, or it
  // would pull focus out of a box you're typing in when the line goes later.
  const noSpendTapped = useRef(false);
  const tapNoSpend = () => {
    noSpendTapped.current = true;
    changedAt.current = performance.now(); // the rows move up under your finger
    markNoSpend();
  };
  useEffect(() => {
    if (!todayOpen && noSpendTapped.current) ledgerCardRef.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    noSpendTapped.current = false;
  });

  /** First tap arms, second deletes; focus moves to the next entry down. */
  const tapDelete = (t: Transaction) => {
    if (confirmDeleteId !== t.id || !canRemoveTransaction(state, t)) return armDelete(t.id);
    const next = shown[shown.findIndex((x) => x.id === t.id) + 1];
    deleteTransaction(t.id);
    closeEdit(next?.id ?? "title");
  };

  // Rewind Show-more whenever the month or the filter changes — the
  // adjust-state-during-render pattern (no effect, no remount, focus kept).
  const listKey = `${view?.ym ?? "now"}|${query}|${fType}|${fCategory}|${fFrom}|${fTo}`;
  const [prevKey, setPrevKey] = useState(listKey);
  if (listKey !== prevKey) {
    setPrevKey(listKey);
    setVisibleCount(PAGE);
    // An untouched form isn't worth carrying to another month.
    if (strayEdit.length > 0 && !unsaved) setEditingId(null);
  }

  return (
    <div style={{ display: "grid", gap: "var(--card-gap)" }}>
      <section className="mg-card" aria-label="Log an entry" style={{ padding: "var(--card-pad)" }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          {([["expense", "🧾 Expense"], ["income", "💵 Income"]] as const).map(([v, l]) => (
            <button key={v} className="mg-btn" onClick={() => setType(v)}
              style={{ padding: "8px 16px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 14, border: `1.5px solid ${type === v ? C.ink : C.border}`, background: type === v ? C.ink : C.card, color: type === v ? C.inkContrast : C.ink }}>
              {l}
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          <Field label="Amount">
            {/* inputMode picks the MOBILE KEYBOARD (type="number" alone
                doesn't): "decimal" = the big numeric pad with a decimal
                point, "numeric" = digits only (day/count/year fields).
                App-wide since v0.17.3; inputs.test.ts guards new fields.
                The iOS decimal pad has no Return key — buttons carry
                submission there. */}
            <input className="mg-num" type="number" inputMode="decimal" min="0" step="0.01" value={amount} placeholder="0.00"
              onChange={(e) => setAmount(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              style={inputStyle} />
          </Field>
          {type === "expense" && (
            <Field label="Category">
              <select value={category} onChange={(e) => setCategory(e.target.value)} style={inputStyle}>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.label}</option>)}
              </select>
            </Field>
          )}
          <Field label="Note (optional)">
            <input value={note} placeholder={type === "expense" ? "Ramen with Sam" : "Paycheck"} maxLength={60}
              onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} style={inputStyle} />
          </Field>
          <Field label="Date">
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
          </Field>
        </div>
        <button className="mg-btn mg-add" onClick={submit} disabled={!canAdd}
          style={{ marginTop: 14, background: canAdd ? C.leafDark : C.mist, color: canAdd ? C.inkContrast : C.inkSoft, border: `1.5px solid ${canAdd ? "transparent" : C.border}`, borderRadius: 12, padding: "10px 22px", fontWeight: 700, fontSize: 15, cursor: canAdd ? "pointer" : "not-allowed" }}>
          {type === "expense" ? "Add expense" : "Add income"}
        </button>
      </section>

      {/* mg-search-hold: while searching, the card never gets shorter than the
          viewport — otherwise each keystroke's re-filter shrinks the page and
          the browser's scroll clamp makes the card jump under the typist. */}
      <section ref={ledgerCardRef} className={"mg-card" + (searchOpen ? " mg-search-hold" : "")} style={{ padding: "var(--card-pad)" }}>
        {/* flexWrap: on narrow screens the open pill drops to its own full-width
            row under the title instead of crushing it — nothing truncates. */}
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
          <CardTitle tabIndex={-1} style={{ margin: 0, flex: "1 1 auto", minWidth: 0 }}>
            {view ? `${monthLabel(view.ym)}'s ledger` : "This month's ledger"}
          </CardTitle>
          {/* Journal-gated, not month-gated: an empty month (say, the 1st of
              a fresh month) must still let a date range reach the history. */}
          {state.transactions.length > 0 && (
            <div className={"mg-search" + (searchOpen ? " open" : "")}>
              <button className="mg-btn" onClick={searchOpen ? () => searchRef.current?.focus() : openSearch}
                aria-label="Search the ledger" title="Search the ledger" tabIndex={searchOpen ? -1 : 0}
                style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: 15, width: 37, height: 37, flex: "0 0 auto", padding: 0, borderRadius: 999 }}>
                🔍
              </button>
              {/* size={1} kills the input's ~20-char intrinsic width so the pill's
                  natural size never exceeds a phone screen; flex grows it back. */}
              <input ref={searchRef} className="mg-search-extra" value={query} aria-label="Search the ledger"
                placeholder={narrowScreen ? "Search…" : "Search the ledger…"} maxLength={60} size={1}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={pinSearchToTop}
                onKeyDown={(e) => e.key === "Escape" && closeSearch()}
                style={{ flex: 1, minWidth: 56, border: "none", background: "transparent", outline: "none", font: "inherit", fontSize: 14, color: C.ink, padding: 0, height: "100%", textOverflow: "ellipsis" }} />
              <button className="mg-btn mg-search-extra" onClick={() => setShowFilters((v) => !v)}
                style={{ padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 12, flex: "0 0 auto", border: `1.5px solid ${showFilters || filterActive ? C.ink : C.border}`, background: showFilters || filterActive ? C.ink : C.card, color: showFilters || filterActive ? C.inkContrast : C.ink }}>
                Filters
              </button>
              {/* A 26px square, not mg-icon-btn's 32: the pill is 38px inside
                  (its 1.5px border renders as 1px) with overflow hidden. 26
                  leaves a whole 6px above and below and the 16px ✕ a whole
                  5px all round — even sizes in an even space, so nothing
                  lands on a half pixel — and its focus ring (3px + 2px
                  offset) fits. The 6px right margin keeps the square clear
                  of the pill's rounded end (which would clip it). */}
              <button className="mg-btn mg-icon-btn mg-search-extra" onClick={closeSearch} aria-label="Close search" title="Close search"
                style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft, fontSize: 15, flex: "0 0 auto", padding: 0, minWidth: 26, minHeight: 26, margin: "0 6px 0 0" }}>
                <XIcon />
              </button>
            </div>
          )}
        </div>
        {shown.length > 0 && (
          <div style={{ fontSize: 12.5, color: C.inkSoft, margin: "-6px 0 0" }}>Tap an entry to edit or delete it.</div>
        )}
        {todayOpen && (
          <div className="mg-today" onClickCapture={ignoreStrayClick}>
            <div>
              <h3 className="mg-day">Today</h3> <span>nothing logged yet</span>
            </div>
            <button className="mg-btn" onClick={tapNoSpend}
              style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 10, padding: "0 10px", height: 36, flex: "0 0 auto", whiteSpace: "nowrap", fontWeight: 700, fontSize: 12.5, color: C.inkSoft, cursor: "pointer" }}>
              🌵 No-spend day
            </button>
          </div>
        )}
        {state.transactions.length === 0 ? (
          <Empty text="Nothing logged yet this month." />
        ) : (
          <>
            <div className={"mg-collapse" + (searchOpen && showFilters ? " open" : "")}>
              {/* overflow:hidden clips at the padding edge — the 6px padding
                  (pulled back by the negative margin so nothing shifts) keeps
                  the edge inputs' focus outlines inside the clip box. */}
              <div style={{ padding: "0 6px", margin: "0 -6px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, padding: "4px 0 12px" }}>
                  <Field label="Type">
                    <select value={fType} style={inputStyle}
                      onChange={(e) => {
                        const v = e.target.value as FilterKind;
                        setFType(v);
                        // income/saving-kind rows all store category "other" — a
                        // leftover category filter would invisibly empty the results.
                        if (!CATEGORY_KINDS.includes(v)) setFCategory("all");
                      }}>
                      {KIND_OPTIONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                    </select>
                  </Field>
                  {CATEGORY_KINDS.includes(fType) && (
                    <Field label="Category">
                      <select value={fCategory} onChange={(e) => setFCategory(e.target.value)} style={inputStyle}>
                        <option value="all">All</option>
                        {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.label}</option>)}
                      </select>
                    </Field>
                  )}
                  <Field label="From">
                    <input type="date" value={fFrom} onChange={(e) => setFFrom(e.target.value)} style={inputStyle} />
                  </Field>
                  <Field label="To">
                    <input type="date" value={fTo} onChange={(e) => setFTo(e.target.value)} style={inputStyle} />
                  </Field>
                </div>
              </div>
            </div>
            {filterActive && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5, color: C.inkSoft, marginBottom: 8 }}>
                <span>
                  {dateScoped
                    // Honest scope: with dates set the search leaves the month
                    // and covers the whole journal — say so, don't imply "of
                    // this month".
                    ? `${inScope.length} ${inScope.length === 1 ? "entry" : "entries"} across all seasons`
                    : `${inScope.length} of ${monthTx.length} entries`}
                </span>
                <button className="mg-btn" onClick={clearFilters}
                  style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 999, padding: "3px 10px", fontWeight: 700, fontSize: 11.5, color: C.inkSoft, cursor: "pointer" }}>
                  Clear
                </button>
              </div>
            )}
            {filterActive && filtered.length === 0 ? (
              <Empty text="No entries match — the ledger's quiet under these filters." cta="Clear filters" onClick={clearFilters} />
            ) : filtered.length === 0 ? (
              // The journal has history but this month has nothing — the
              // search pill above still works (dates reach other months).
              <Empty text={view ? "Nothing was logged that month." : "Nothing logged yet this month."} />
            ) : (
          <div onClickCapture={ignoreStrayClick} onKeyDownCapture={ignoreHeldEnter}>
          {groupByDate(shown).map((day) => (
          <div key={day.date}>
          <h3 className="mg-day">{dayHeading(day.date, today, dateScoped)}</h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {day.txs.map((t) => {
              const cat = CATEGORIES.find((c) => c.id === t.category);
              const sign = t.type === "income" ? "+" : t.type === "saving" ? "→" : "−";
              const color = t.type === "income" ? C.leafDark : t.type === "saving" ? C.marigoldText : C.ink;
              const title = t.note || (t.type === "saving" ? SAVING_LABEL : cat?.label || "Other");
              // The heading shows the date; `when` is for the spoken label
              // below. Journal-wide results can span years — "Jul 15" alone
              // would be ambiguous, so the year rides along.
              const when = new Date(t.date + "T12:00").toLocaleDateString("en-US", dateScoped
                ? { month: "short", day: "numeric", year: "numeric" }
                : { month: "short", day: "numeric" });
              // What a screen reader calls this row and its form ("Edit Rent,
              // −$1,400, Nov 1"). "→" would be read as "right arrow": savings
              // say "saved", and the arrow the app puts before a watering's
              // note ("→ Japan trip", "→ Orchard: index fund") is left out.
              const spokenAmount = t.type === "saving" ? `${fmt(t.amount)} saved` : `${sign}${fmt(t.amount)}`;
              const entry = `${title.replace(/^→\s*/, "")}, ${spokenAmount}, ${when}`;
              if (t.id === editingId) {
                const bounds = linkedAmountBounds(state, t);
                const typed = parseFloat(eAmount);
                const armed = confirmDeleteId === t.id;
                const sure = armed && canRemoveTransaction(state, t); // the next tap deletes
                return (
                  <li key={t.id}>
                  <div ref={formRef} className="mg-entry-form" tabIndex={-1} role="group" aria-label={`Edit ${entry}`}
                    style={{ margin: "4px 0", padding: "12px 10px", borderRadius: 12, background: C.mist, border: `1.5px solid ${C.border}`, display: "grid", gap: 10 }}
                    onKeyDown={(e) => {
                      if (isEnterInBox(e) && !e.repeat) {
                        // Saving moves focus to the entry's row, a button — and
                        // the rest of this same key press would then press it,
                        // reopening the form. preventDefault stops it here.
                        e.preventDefault();
                        saveEdit(t);
                      }
                      if (e.key === "Escape") closeEdit(t.id);
                    }}
                    onChange={() => setNudged(false)}>
                    {!typeLocked(t) && (
                      <div style={{ display: "flex", gap: 8 }}>
                        {([["expense", "🧾 Expense"], ["income", "💵 Income"]] as const).map(([v, l]) => (
                          <button key={v} className="mg-btn" onClick={() => setEType(v)}
                            style={{ padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 12, border: `1.5px solid ${eType === v ? C.ink : C.border}`, background: eType === v ? C.ink : C.card, color: eType === v ? C.inkContrast : C.ink }}>
                            {l}
                          </button>
                        ))}
                      </div>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
                      <Field label="Amount">
                        <input className="mg-num" type="number" inputMode="decimal" min="0" step="0.01" value={eAmount} ref={eAmountRef}
                          onChange={(e) => setEAmount(e.target.value)} style={inputStyle} />
                      </Field>
                      {(typeLocked(t) ? t.type === "expense" : eType === "expense") && (
                        <Field label="Category">
                          <select value={eCategory} onChange={(e) => setECategory(e.target.value)} style={inputStyle}>
                            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.label}</option>)}
                          </select>
                        </Field>
                      )}
                      <Field label="Note">
                        <input value={eNote} maxLength={60} onChange={(e) => setENote(e.target.value)} style={inputStyle} />
                      </Field>
                      <Field label="Date">
                        <input type="date" value={eDate} max={today} onChange={(e) => setEDate(e.target.value)} style={inputStyle} />
                      </Field>
                    </div>
                    {t.goalId && !state.goals.some((g) => g.id === t.goalId) && (
                      <div style={{ fontSize: 12, color: C.inkSoft }}>🥀 The goal this fed has been deleted — editing changes only the ledger.</div>
                    )}
                    {t.goalId && t.type === "saving" && state.goals.some((g) => g.id === t.goalId) && (
                      <div style={{ fontSize: 12, color: typed < bounds.min ? C.tomatoText : C.inkSoft }}>
                        💧 Linked to a goal — changing the amount waters or drains it.
                        {bounds.min > 0 && <> Part of it was already drawn, so it can't go below {fmt(bounds.min)} — undo that draw first to go lower.</>}
                      </div>
                    )}
                    {t.goalId && t.type === "expense" && bounds.max !== Infinity && (
                      <div style={{ fontSize: 12, color: typed > bounds.max ? C.tomatoText : C.inkSoft }}>
                        🪣 Drawn from a goal — changing the amount adjusts it (up to {fmt(bounds.max)}).
                      </div>
                    )}
                    {t.holdingId && state.invest?.holdings.some((h) => h.id === t.holdingId) && (
                      <div style={{ fontSize: 12, color: C.inkSoft }}>💧 Watered into the orchard — changing the amount adjusts the holding.</div>
                    )}
                    {t.holdingId && !state.invest?.holdings.some((h) => h.id === t.holdingId) && (
                      <div style={{ fontSize: 12, color: C.inkSoft }}>🥀 The tree this watered has been felled — editing changes only the ledger.</div>
                    )}
                    {t.commitmentId && (
                      <div style={{ fontSize: 12, color: C.inkSoft }}>💸 A commitment payment — deleting it un-does the payment.</div>
                    )}
                    {nudged && (
                      <div role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: C.tomatoText }}>
                        This entry has unsaved changes. Save or cancel them first.
                      </div>
                    )}
                    {/* The first tap on Delete explains instead of offering
                        "Delete?": this watering's money was partly drawn since, so
                        removing it would leave the goal with a phantom balance. */}
                    {armed && !canRemoveTransaction(state, t) && (
                      <div role="status" style={{ fontSize: 12.5, fontWeight: 700, color: C.tomatoText }}>
                        🪣 Partly drawn — undo the draw first
                      </div>
                    )}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      <button className="mg-btn" onClick={() => saveEdit(t)} disabled={!canSaveFor(t)}
                        style={{ ...formButton, background: canSaveFor(t) ? C.leafDark : "transparent", color: canSaveFor(t) ? C.inkContrast : C.inkSoft, borderColor: canSaveFor(t) ? "transparent" : C.border, cursor: canSaveFor(t) ? "pointer" : "not-allowed" }}>
                        Save
                      </button>
                      <button className="mg-btn" onClick={() => closeEdit(t.id)} style={{ ...formButton, color: C.inkSoft }}>
                        Cancel
                      </button>
                      {/* Delete sits at the far end, away from Save. */}
                      {/* One button for both steps, so keyboard focus stays put.
                          (A double-tap or held Enter isn't a second step:
                          ignoreStrayClick, ignoreHeldEnter.) */}
                      <button className="mg-btn" onClick={() => tapDelete(t)}
                        aria-label={`${sure ? "Really delete" : "Delete"} ${entry}`}
                        style={{ ...formButton, marginLeft: "auto", ...(sure ? { background: C.tomatoText, borderColor: "transparent", color: C.inkContrast } : { color: C.tomatoText }) }}>
                        {sure ? "Delete?" : "Delete"}
                      </button>
                    </div>
                  </div>
                  </li>
                );
              }
              // Draws say where the money came from — a custom note can hide it
              // otherwise. filter(Boolean) drops whichever part is missing.
              const detail = [
                t.type === "expense" && cat?.label,
                isDraw(t) && `🌸 from ${state.goals.find((g) => g.id === t.goalId)?.name ?? "a departed goal"}`,
              ].filter(Boolean).join(" · ");
              return (
                <li key={t.id} className="mg-row" style={{ borderRadius: 10 }}>
                  {/* aria-label replaces everything inside the button for a
                      screen reader, so the detail line is attached separately. */}
                  <button className="mg-entry" data-entry={t.id} onClick={() => openEdit(t)}
                    aria-label={`Edit ${entry}`} aria-describedby={detail ? `entry-detail-${t.id}` : undefined}>
                    <span style={{ fontSize: 20 }}>{t.type === "income" ? "💵" : t.type === "saving" ? "🪴" : cat?.emoji || "🌀"}</span>
                    <span style={{ flex: "1 1 auto", minWidth: 0 }}>
                      {/* Long notes reflow onto a second line; the 2-line clamp is a
                          backstop for pathological cases, not the normal path. */}
                      <span style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", overflowWrap: "anywhere", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2 }}>
                        {title}
                      </span>
                      {detail && <span id={`entry-detail-${t.id}`} style={{ display: "block", fontSize: 11.5, color: C.inkSoft }}>{detail}</span>}
                    </span>
                    <b className="mg-num" style={{ color, fontSize: 15, flex: "0 0 auto", whiteSpace: "nowrap" }}>{sign}{fmt(t.amount)}</b>
                  </button>
                </li>
              );
            })}
          </ul>
          </div>
          ))}
          </div>
            )}
            {hidden > 0 && (
              <button className="mg-btn" onClick={() => setVisibleCount((c) => c + PAGE)}
                style={{ width: "100%", marginTop: 8, background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 12, padding: "10px 0", fontWeight: 700, fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>
                Show {Math.min(PAGE, hidden)} more ({hidden} remaining)
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
