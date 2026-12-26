/*
 * LOG — the daily driver: add expenses/income, browse and delete this
 * month's ledger.
 */
import { useEffect, useRef, useState } from "react";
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
import { CardTitle, Empty, Field, isEnterInBox, PencilIcon, XIcon } from "../bits";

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

  // Inline editing — one row at a time; opening another pencil swaps rows.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eType, setEType] = useState<"expense" | "income">("expense");
  const [eAmount, setEAmount] = useState("");
  const [eCategory, setECategory] = useState("groceries");
  const [eNote, setENote] = useState("");
  const [eDate, setEDate] = useState("");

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
    clearFilters();
    setShowFilters(false);
    setSearchOpen(false);
  };

  // Two-step delete, same idiom as the footer's reset: first tap arms the
  // row ("Delete?"), auto-reverting after 4s; second tap deletes.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const armDelete = (id: string) => {
    setConfirmDeleteId(id);
    clearTimeout(confirmTimer.current);
    confirmTimer.current = setTimeout(() => setConfirmDeleteId(null), 4000);
  };

  const openEdit = (t: Transaction) => {
    setConfirmDeleteId(null);
    setEditingId(t.id);
    setEType(t.type === "income" ? "income" : "expense");
    setEAmount(String(t.amount));
    setECategory(t.category);
    setENote(t.note);
    setEDate(t.date);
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
    setEditingId(null);
  };

  const submit = () => {
    const a = parseFloat(amount);
    if (!a || a <= 0 || !date) return; // "" date = cleared box: no month to file it in
    addTransaction({ type, amount: a, category: type === "income" ? "other" : category, note: note.trim(), date });
    setAmount(""); setNote("");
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
  const filtered = newestDateFirst(baseTx.filter((t) => t.id === editingId || matchesFilter(t, jf)));
  const shown = filtered.slice(0, visibleCount);
  const hidden = filtered.length - shown.length;
  const filterActive = isFilterActive(jf);

  // Rewind Show-more whenever the month or the filter changes — the
  // adjust-state-during-render pattern (no effect, no remount, focus kept).
  const listKey = `${view?.ym ?? "now"}|${query}|${fType}|${fCategory}|${fFrom}|${fTo}`;
  const [prevKey, setPrevKey] = useState(listKey);
  if (listKey !== prevKey) {
    setPrevKey(listKey);
    setVisibleCount(PAGE);
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="mg-card" style={{ padding: 20 }}>
        <CardTitle>Log something</CardTitle>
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
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 14 }}>
          <button className="mg-btn" onClick={submit} disabled={!amount || !date}
            style={{ background: amount && date ? C.leaf : C.border, color: C.inkContrast, border: "none", borderRadius: 12, padding: "11px 22px", fontWeight: 700, fontSize: 15, cursor: amount && date ? "pointer" : "not-allowed" }}>
            {type === "expense" ? "Add expense" : "Add income"}
          </button>
          <span style={{ fontSize: 13, color: C.inkSoft }}>
            Nothing to log?{" "}
            <button className="mg-btn" onClick={markNoSpend}
              style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 999, padding: "6px 12px", fontWeight: 700, fontSize: 12.5, color: C.inkSoft, cursor: "pointer" }}>
              🌵 Mark a no-spend day
            </button>
          </span>
        </div>
      </section>

      {/* mg-search-hold: while searching, the card never gets shorter than the
          viewport — otherwise each keystroke's re-filter shrinks the page and
          the browser's scroll clamp makes the card jump under the typist. */}
      <section ref={ledgerCardRef} className={"mg-card" + (searchOpen ? " mg-search-hold" : "")} style={{ padding: 20 }}>
        {/* flexWrap: on narrow screens the open pill drops to its own full-width
            row under the title instead of crushing it — nothing truncates. */}
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
          <CardTitle style={{ margin: 0, flex: "1 1 auto", minWidth: 0 }}>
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
                    ? `${filtered.length} ${filtered.length === 1 ? "entry" : "entries"} across all seasons`
                    : `${filtered.length} of ${monthTx.length} entries`}
                </span>
                <button className="mg-btn" onClick={clearFilters}
                  style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 999, padding: "3px 10px", fontWeight: 700, fontSize: 11.5, color: C.inkSoft, cursor: "pointer" }}>
                  Clear
                </button>
              </div>
            )}
            {filterActive && filtered.length === 0 ? (
              <Empty text="No entries match — the ledger's quiet under these filters." cta="Clear filters" onClick={clearFilters} />
            ) : !filterActive && monthTx.length === 0 ? (
              // The journal has history but this month has nothing — the
              // search pill above still works (dates reach other months).
              <Empty text={view ? "Nothing was logged that month." : "Nothing logged yet this month."} />
            ) : (
          groupByDate(shown).map((day) => (
          <div key={day.date}>
          <h3 className="mg-day">{dayHeading(day.date, today, dateScoped)}</h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {day.txs.map((t) => {
              const cat = CATEGORIES.find((c) => c.id === t.category);
              const sign = t.type === "income" ? "+" : t.type === "saving" ? "→" : "−";
              const color = t.type === "income" ? C.leafDark : t.type === "saving" ? C.marigoldText : C.ink;
              if (t.id === editingId) {
                const bounds = linkedAmountBounds(state, t);
                const typed = parseFloat(eAmount);
                return (
                  <li key={t.id} style={{ margin: "4px 0", padding: "12px 10px", borderRadius: 12, background: C.mist, border: `1.5px solid ${C.border}`, display: "grid", gap: 10 }}
                    onKeyDown={(e) => { if (isEnterInBox(e)) saveEdit(t); if (e.key === "Escape") setEditingId(null); }}>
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
                        <input className="mg-num" type="number" inputMode="decimal" min="0" step="0.01" value={eAmount} autoFocus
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
                      <div style={{ fontSize: 12, color: typed < bounds.min ? C.tomato : C.inkSoft }}>
                        💧 Linked to a goal — changing the amount waters or drains it.
                        {bounds.min > 0 && <> Part of it was already drawn, so it can't go below {fmt(bounds.min)} — undo that draw first to go lower.</>}
                      </div>
                    )}
                    {t.goalId && t.type === "expense" && bounds.max !== Infinity && (
                      <div style={{ fontSize: 12, color: typed > bounds.max ? C.tomato : C.inkSoft }}>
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
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="mg-btn" onClick={() => saveEdit(t)} disabled={!canSaveFor(t)}
                        style={{ background: canSaveFor(t) ? C.leaf : C.border, color: C.inkContrast, border: "none", borderRadius: 10, padding: "8px 18px", fontWeight: 700, fontSize: 13, cursor: canSaveFor(t) ? "pointer" : "not-allowed" }}>
                        Save
                      </button>
                      <button className="mg-btn" onClick={() => setEditingId(null)}
                        style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 10, padding: "8px 14px", fontWeight: 600, fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>
                        Cancel
                      </button>
                    </div>
                  </li>
                );
              }
              // The row wraps like the header does: when the note block can't
              // get ~105px beside the amount/actions, those drop to a second
              // line, right-aligned — nothing truncates on narrow screens.
              // (105px keeps iPhone-width rows on one line; ~365px and below wrap.)
              const title = t.note || (t.type === "saving" ? SAVING_LABEL : cat?.label || "Other");
              // The heading shows the date; `when` is for the spoken label
              // below. Journal-wide results can span years — "Jul 15" alone
              // would be ambiguous, so the year rides along.
              const when = new Date(t.date + "T12:00").toLocaleDateString("en-US", dateScoped
                ? { month: "short", day: "numeric", year: "numeric" }
                : { month: "short", day: "numeric" });
              // What a screen reader calls this row's buttons — every row has
              // the same ✏️ ✕, so they're named after their entry ("Edit Rent,
              // −$1,400, Nov 1"). The hover tooltips stay short, like the
              // vines'. "→" would be read as "right arrow": savings say "saved",
              // and the arrow the app puts before a watering's note ("→ Japan
              // trip", "→ Orchard: index fund") is left out.
              const spokenAmount = t.type === "saving" ? `${fmt(t.amount)} saved` : `${sign}${fmt(t.amount)}`;
              const entry = `${title.replace(/^→\s*/, "")}, ${spokenAmount}, ${when}`;
              return (
                <li key={t.id} className="mg-row" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2px 12px", padding: "9px 8px", borderRadius: 10 }}>
                  <span style={{ fontSize: 20 }}>{t.type === "income" ? "💵" : t.type === "saving" ? "🪴" : cat?.emoji || "🌀"}</span>
                  <span style={{ flex: "1 1 105px", minWidth: 0 }}>
                    {/* Long notes reflow onto a second line; the 2-line clamp is a
                        backstop for pathological cases, not the normal path. */}
                    <div style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2 }}>
                      {title}
                    </div>
                    <div style={{ fontSize: 11.5, color: C.inkSoft }}>
                      {/* Draws say where the money came from — a custom note can hide it
                          otherwise. filter(Boolean) drops whichever part is missing. */}
                      {[
                        t.type === "expense" && cat?.label,
                        isDraw(t) && `🌸 from ${state.goals.find((g) => g.id === t.goalId)?.name ?? "a departed goal"}`,
                      ].filter(Boolean).join(" · ")}
                    </div>
                  </span>
                  {/* No gap: the 32px icon buttons carry their own spacing
                      around the glyph. Amount margin 1 + 32 + 32 = 65px of
                      actions, within the 65.4 they took before — any wider
                      and the 105px note threshold moves, wrapping most rows
                      at 375px (iPhone SE / mini width). tap-targets guards it. */}
                  <span style={{ display: "flex", alignItems: "center", flex: "0 0 auto", marginLeft: "auto" }}>
                    <b className="mg-num" style={{ color, fontSize: 15, marginRight: 1 }}>{sign}{fmt(t.amount)}</b>
                    <button className="mg-btn mg-icon-btn" onClick={() => openEdit(t)} title="Edit entry" aria-label={`Edit ${entry}`}
                      style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft, fontSize: 14, padding: 4 }}><PencilIcon /></button>
                    {confirmDeleteId === t.id && !canRemoveTransaction(state, t) ? (
                      // The armed ✕ explains instead of offering Delete?: this
                      // watering's money was partly drawn since, so removing it
                      // would leave the goal with a phantom balance later.
                      // maxWidth lets it wrap to two lines on phones instead
                      // of running past the card's right edge.
                      <span role="status" style={{ fontSize: 12, fontWeight: 700, color: C.tomato, maxWidth: 150, textAlign: "right", lineHeight: 1.3 }}>
                        🪣 Partly drawn — undo the draw first
                      </span>
                    ) : confirmDeleteId === t.id ? (
                      <button className="mg-btn mg-compact" onClick={() => { deleteTransaction(t.id); setConfirmDeleteId(null); }}
                        title="Really delete this entry" aria-label={`Really delete ${entry}`}
                        style={{ background: C.tomato, border: "none", borderRadius: 999, padding: "0 10px", fontWeight: 700, fontSize: 12, color: C.inkContrast, cursor: "pointer", whiteSpace: "nowrap" }}>
                        Delete?
                      </button>
                    ) : (
                      <button className="mg-btn mg-icon-btn" onClick={() => armDelete(t.id)} title="Delete entry" aria-label={`Delete ${entry}`}
                        style={{ border: "none", background: "transparent", cursor: "pointer", color: C.inkSoft, fontSize: 15, padding: 4 }}><XIcon /></button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          </div>
          ))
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
