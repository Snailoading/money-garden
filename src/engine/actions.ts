/*
 * The gardener's hands — every user action that changes money, as a pure
 * function. Pure — no React, no DOM; `now` is injected (dates, streak).
 *
 * Before v0.18 these lived inside App.tsx as UI closures, untested, while
 * their exact reverses (removeTransaction / updateTransaction in state.ts)
 * lived here with tests. Now both halves of every linked entry sit in the
 * engine, and actions.test.ts proves each forward action is undone exactly
 * by deleting the entry it created.
 *
 * Shape: (state, args…, now) → { state, events }. Like a Python function
 * returning a (new_state, events) tuple instead of mutating anything. The
 * events are facts ("the streak grew to 5"), never UI copy — the App turns
 * them into toasts. An action that changes nothing returns the SAME state
 * object, so the caller can tell "no-op" by identity (`r.state === state`).
 */

import type { Commitment, Holding, Invest, State, Transaction } from "./types";
import { DEFAULT_INVEST } from "./types";
import { todayISO, uid } from "./format";
import { bumpStreak } from "./state";

/** Something worth telling the user about. A tagged union — like a set of
 * small Python dataclasses sharing a `kind` field. */
export type ActionEvent =
  | { kind: "streakGrew"; count: number }
  /** This watering carried the goal from below its target to at/over it. */
  | { kind: "bloomed"; goalName: string };

export interface ActionResult {
  state: State;
  events: ActionEvent[];
}

/* ---- impossible-number guards (v0.18) ----
 * Typing 1e400 into a number box yields Infinity, which JSON saves as null —
 * the number silently became $0 on the next load. Every action refuses such
 * numbers by handing back the same state ("nothing changed"). */

/** A usable money amount: a real, finite number above zero. Number.isFinite
 * rejects NaN and ±Infinity in one go (≈ Python's math.isfinite). */
const isAmount = (n: number): boolean => Number.isFinite(n) && n > 0;
/** ±Infinity only. NaN is deliberately NOT included: a junk box has always
 * meant 0 for plans and revaluations, and that rule stays. */
const isInfinite = (n: number): boolean => n === Infinity || n === -Infinity;

/** The streak after tending today, plus the growth event if it grew. */
function tend(state: State, now: Date): { streak: State["streak"]; events: ActionEvent[] } {
  const streak = bumpStreak(state.streak, now);
  return {
    streak,
    events: streak.count > state.streak.count ? [{ kind: "streakGrew", count: streak.count }] : [],
  };
}

/**
 * Log an entry from the Log tab: prepend it with a fresh id and tend the
 * streak. Refuses an amount that isn't a finite number above 0 (same state).
 */
export function logEntry(state: State, entry: Omit<Transaction, "id">, now: Date): ActionResult {
  if (!isAmount(entry.amount)) return { state, events: [] };
  const { streak, events } = tend(state, now);
  return {
    state: { ...state, transactions: [{ ...entry, id: uid() }, ...state.transactions], streak },
    events,
  };
}

/**
 * Water a goal: add `amount` to its balance and log a linked saving entry
 * (goalId) so later edits/deletes move the goal too. No target cap (v0.7.0):
 * overflowing is truthful and keeps the entry exactly reversible. Reports
 * "bloomed" when this watering crosses the target — never for the un-set-up
 * barrel, since `saved < target` is 0 < 0 → false there. Same state for an
 * unknown goal (it used to log an entry noted "→ undefined") or an amount
 * that isn't a finite number above 0.
 */
export function waterGoal(state: State, goalId: string, amount: number, now: Date): ActionResult {
  const goal = state.goals.find((g) => g.id === goalId);
  // The sum is checked too: two finite 1e308s overflow to Infinity.
  if (!goal || !isAmount(amount) || !Number.isFinite(goal.saved + amount)) return { state, events: [] };
  const events: ActionEvent[] = [];
  const goals = state.goals.map((g) => {
    if (g.id !== goalId) return g;
    const saved = g.saved + amount;
    if (saved >= g.target && g.saved < g.target) events.push({ kind: "bloomed", goalName: g.name });
    return { ...g, saved };
  });
  const tx: Transaction = {
    id: uid(), type: "saving", amount, category: "other",
    note: `→ ${goal.name}`, date: todayISO(now), goalId,
  };
  const tended = tend(state, now);
  return {
    state: { ...state, goals, transactions: [tx, ...state.transactions], streak: tended.streak },
    events: [...events, ...tended.events],
  };
}

/**
 * Spend from a goal: one journal expense that also drains the goal via its
 * goalId. Draws are budget-basis EXCLUDED (isDraw in stats.ts) — they spend
 * the goal's pool, not the month's income. The amount is capped at the
 * balance (same-reference no-op beyond it), so the entry stays exactly
 * reversible; an empty note becomes `From "<goal>"`.
 */
export function drawFromGoal(state: State, goalId: string, amount: number, category: string, note: string, now: Date): ActionResult {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal || !isAmount(amount) || amount > goal.saved) return { state, events: [] };
  const tx: Transaction = {
    id: uid(), type: "expense", amount, category,
    note: note.trim() || `From "${goal.name}"`, date: todayISO(now), goalId,
  };
  const goals = state.goals.map((g) => (g.id === goalId ? { ...g, saved: g.saved - amount } : g));
  const tended = tend(state, now);
  return {
    state: { ...state, goals, transactions: [tx, ...state.transactions], streak: tended.streak },
    events: tended.events,
  };
}

/* ---- the orchard ---- */

/** The invest block, defaulted — states predating the Orchard may lack it. */
const investOf = (state: State): Invest => state.invest || DEFAULT_INVEST;

/**
 * A one-off orchard watering (bonus, windfall): add `amount` to the holding
 * and log a linked saving entry (holdingId) so later edits/deletes move the
 * holding too. A junk stored value counts as 0 before adding. Same-state
 * no-op for an unknown holding or an amount that isn't finite and above 0.
 */
export function waterHolding(state: State, holdingId: string, amount: number, now: Date): ActionResult {
  const inv = investOf(state);
  const target = inv.holdings.find((h) => h.id === holdingId);
  // The sum is checked too: two finite 1e308s overflow to Infinity.
  if (!target || !isAmount(amount) || !Number.isFinite((Number(target.value) || 0) + amount)) return { state, events: [] };
  const holdings = inv.holdings.map((h) => (h.id === holdingId ? { ...h, value: (Number(h.value) || 0) + amount } : h));
  const tx: Transaction = {
    id: uid(), type: "saving", amount, category: "other",
    note: `→ Orchard: ${target.name}`, date: todayISO(now), holdingId,
  };
  const tended = tend(state, now);
  return {
    state: { ...state, invest: { ...inv, holdings }, transactions: [tx, ...state.transactions], streak: tended.streak },
    events: tended.events,
  };
}

/** Merge a growing-conditions patch (monthly, ret, wr, birthYear, …).
 * Values pass through as given — incl. the Orchard's "" while a box is
 * cleared; the FIRE math coerces on read (deriveFire). A numeric value that
 * isn't finite (NaN, ±Infinity) refuses the whole patch (same state).
 * Holdings are excluded from the patch type on purpose — trees are planted,
 * revalued, and felled only through their own actions below. */
export function updateInvest(state: State, patch: Partial<Omit<Invest, "holdings">>): ActionResult {
  if (Object.values(patch).some((v) => typeof v === "number" && !Number.isFinite(v))) return { state, events: [] };
  return { state: { ...state, invest: { ...investOf(state), ...patch } }, events: [] };
}

/** Plant a holding (appended, fresh id). Not a journal entry and not
 * logging: the value is a starting fact, like a goal's opening balance.
 * `Omit<Holding, "id">` = a Holding minus its id field — like a TypedDict
 * copy without one key; the engine mints the id. Refuses a value that
 * isn't a finite number ≥ 0 ($0 trees are fine). */
export function addHolding(state: State, holding: Omit<Holding, "id">): ActionResult {
  if (!Number.isFinite(holding.value) || holding.value < 0) return { state, events: [] };
  const inv = investOf(state);
  return { state: { ...state, invest: { ...inv, holdings: [...(inv.holdings || []), { ...holding, id: uid() }] } }, events: [] };
}

/**
 * Rename and/or revalue a holding; a part left out of the patch stays as it
 * is. Revaluing is a plain edit that always wins over the journal (markets
 * move; waterings don't explain every dollar). Never below 0, and a
 * non-number (a junk box) becomes 0. Renaming leaves the journal alone: old
 * waterings keep the name they were logged under. Unknown id, an infinite
 * value or a blank name → same state.
 */
export function editHolding(state: State, holdingId: string, patch: { name?: string; value?: number }): ActionResult {
  const inv = investOf(state);
  const name = patch.name?.trim();
  if (name === "" || (patch.value !== undefined && isInfinite(patch.value)) || !inv.holdings.some((h) => h.id === holdingId)) {
    return { state, events: [] };
  }
  const holdings = inv.holdings.map((h) => (h.id !== holdingId ? h : {
    ...h,
    // `...(x && {…})` adds the key only when it's there, like
    // `d | ({"name": n} if n else {})` in Python.
    ...(name !== undefined && { name }),
    // `|| 0` turns NaN (Number("abc") from the box) into 0.
    ...(patch.value !== undefined && { value: Math.max(0, patch.value || 0) }),
  }));
  return { state: { ...state, invest: { ...inv, holdings } }, events: [] };
}

/** Fell a tree. Its journal entries stay; their holdingId links dangle and
 * are silent no-ops on later edits/deletes. Unknown id → same state. */
export function removeHolding(state: State, holdingId: string): ActionResult {
  const inv = investOf(state);
  if (!inv.holdings.some((h) => h.id === holdingId)) return { state, events: [] };
  return { state: { ...state, invest: { ...inv, holdings: inv.holdings.filter((h) => h.id !== holdingId) } }, events: [] };
}

/* ---- vines & trellis (commitments) ---- */

/**
 * "Log payment": a linked expense (commitmentId) — the next-due date is
 * derived from it (commitments.ts), so deleting the entry reverts the date;
 * an installment also counts the payment (paidCount + 1), which deleting
 * un-counts (removeTransaction). Damaged amounts log as 0 and a missing
 * category as "subs", as before. Unknown commitment → same state.
 * A legacy installment with no paidCount comes back as 0 after pay → undo
 * — intended: every reader treats a missing count as 0 (`paidCount || 0`).
 */
export function payCommitment(state: State, commitmentId: string, now: Date): ActionResult {
  const all = state.commitments || [];
  const c = all.find((x) => x.id === commitmentId);
  if (!c) return { state, events: [] };
  const tx: Transaction = {
    id: uid(), type: "expense", amount: Number(c.amount) || 0, category: c.category || "subs",
    note: `${c.kind === "inst" ? "Installment" : "Subscription"}: ${c.name}`, date: todayISO(now), commitmentId: c.id,
  };
  const commitments = all.map((x) => (x.id === commitmentId && x.kind === "inst" ? { ...x, paidCount: (x.paidCount || 0) + 1 } : x));
  const tended = tend(state, now);
  return {
    state: { ...state, commitments, transactions: [tx, ...state.transactions], streak: tended.streak },
    events: tended.events,
  };
}

/** Plant a vine or stake a trellis plan (appended, fresh id). Not logging.
 * Refuses an amount that isn't a finite number above 0, or installment
 * counts (# payments, already paid) that are present but not finite —
 * parseInt of a 309-digit count is Infinity. */
export function addCommitment(state: State, commitment: Omit<Commitment, "id">): ActionResult {
  const badCount = (n: number | undefined) => n !== undefined && !Number.isFinite(n);
  if (!isAmount(commitment.amount) || badCount(commitment.totalPayments) || badCount(commitment.paidCount)) {
    return { state, events: [] };
  }
  return { state: { ...state, commitments: [...(state.commitments || []), { ...commitment, id: uid() }] }, events: [] };
}

/** Cut a vine. Its logged payments stay; their commitmentId links dangle
 * and are silent no-ops on later deletes. Unknown id → same state. */
export function removeCommitment(state: State, commitmentId: string): ActionResult {
  const all = state.commitments || [];
  if (!all.some((c) => c.id === commitmentId)) return { state, events: [] };
  return { state: { ...state, commitments: all.filter((c) => c.id !== commitmentId) }, events: [] };
}

/* ---- plans: plot sizes and stated income ---- */

/** Size one budget plot. Plans, not logging — the streak is untouched.
 * A junk box (NaN) becomes 0, as before; unknown/legacy categories are fine.
 * An infinite value → same state. */
export function setBudget(state: State, categoryId: string, value: number): ActionResult {
  if (isInfinite(value)) return { state, events: [] };
  return { state: { ...state, budgets: { ...state.budgets, [categoryId]: value || 0 } }, events: [] };
}

/** Set the stated monthly income (logged income replaces it — stats.ts).
 * A junk box (NaN) becomes 0, as before. An infinite value → same state. */
export function setIncome(state: State, value: number): ActionResult {
  if (isInfinite(value)) return { state, events: [] };
  return { state: { ...state, income: value || 0 }, events: [] };
}

/**
 * A no-spend day: a tended garden isn't always a watered one, so this keeps
 * the streak alive without inventing a journal entry. Same-reference no-op
 * if today was already tended.
 */
export function markNoSpendDay(state: State, now: Date): ActionResult {
  const { streak, events } = tend(state, now);
  if (streak === state.streak) return { state, events: [] };
  return { state: { ...state, streak }, events };
}
