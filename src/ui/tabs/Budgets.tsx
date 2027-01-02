/*
 * BUDGETS — monthly plots with color-coded progress, plus Vines & Trellis
 * (recurring commitments) with a due-soon strip and one-tap payment logging.
 * Rows are for reading; tap one to edit it.
 */
import { useState } from "react";
import type { Cadence, Commitment, State } from "../../engine/types";
import { CATEGORIES } from "../../engine/types";
import type { Derived, MonthView } from "../../engine/stats";
import { fmt, MONTH_NAMES, monthLabel, shortDate, todayISO } from "../../engine/format";
import { commitmentEnded, daysUntil, nextDueWithPayments } from "../../engine/commitments";
import { C, inputStyle } from "../theme";
import { CardTitle, Field, FormButtons, UnsavedNote } from "../bits";
import { useDateDefault, useRowEditor } from "../hooks";

export function Budgets({ state, d, view, today, setBudget, addCommitment, deleteCommitment, logCommitmentPayment, updateCommitment }: {
  state: State;
  d: Derived;
  /** A browsed past month; null/undefined = today. Affects the plots only. */
  view?: MonthView | null;
  /** Today's local date (App's useToday) — a new fortnightly vine's anchor follows it. */
  today: string;
  setBudget: (catId: string, v: number) => void;
  addCommitment: (c: Omit<Commitment, "id">) => void;
  deleteCommitment: (id: string) => void;
  logCommitmentPayment: (id: string) => void;
  updateCommitment: (id: string, patch: Partial<Omit<Commitment, "id">>) => void;
}) {
  const cm = d.commit;
  const [cKind, setCKind] = useState<"sub" | "inst">("sub");
  const [cName, setCName] = useState("");
  const [cAmount, setCAmount] = useState("");
  const [cCadence, setCCadence] = useState<Cadence>("monthly");
  const [cDay, setCDay] = useState<number | string>(1);
  const [cMonth, setCMonth] = useState<number | string>(1);
  // Fortnightly cycles count from a real payment date, not a day-of-month;
  // today is a sensible seed (any known payment date works, past or future).
  const [cAnchor, setCAnchor] = useDateDefault(today);
  const [cEnd, setCEnd] = useState("");
  const [cTotal, setCTotal] = useState("");
  const [cPaid, setCPaid] = useState("");
  const [cCategory, setCCategory] = useState("subs");

  const isFortnight = cKind === "sub" && cCadence === "fortnight";
  const canAdd = Boolean(
    cName.trim() && parseFloat(cAmount) > 0 &&
    (cKind === "sub" || parseInt(cTotal) > 0) &&
    (!isFortnight || cAnchor),
  );
  const submitCommitment = () => {
    if (!canAdd) return;
    addCommitment({
      kind: cKind, name: cName.trim(), amount: parseFloat(cAmount),
      // Installments are always monthly — the cadence picker only shows for subs.
      cadence: cKind === "inst" ? "monthly" : cCadence,
      // Fortnightly: payDay mirrors the anchor's day-of-month so a
      // pre-fortnight build importing this backup degrades to "monthly on
      // that day" instead of garbage (forward-only compat, types.ts).
      payDay: isFortnight
        ? Math.min(31, Math.max(1, parseInt(cAnchor.slice(8, 10)) || 1))
        : Math.min(31, Math.max(1, parseInt(String(cDay)) || 1)),
      anchorDate: isFortnight ? cAnchor : undefined,
      payMonth: Math.min(12, Math.max(1, parseInt(String(cMonth)) || 1)),
      endDate: cKind === "sub" ? cEnd : "",
      totalPayments: cKind === "inst" ? Math.max(1, parseInt(cTotal) || 1) : undefined,
      paidCount: cKind === "inst" ? Math.max(0, parseInt(cPaid) || 0) : undefined,
      category: cCategory,
    });
    setCName(""); setCAmount(""); setCEnd(""); setCTotal(""); setCPaid("");
  };

  const subs = cm.all.filter((c) => c.kind === "sub");
  const insts = cm.all.filter((c) => c.kind === "inst");
  const rows = [...subs, ...insts]; // as listed on screen

  // Inline commitment editing — one at a time, same idiom as the ledger.
  const [edit, setEdit] = useState({
    name: "", amount: "", cadence: "monthly" as Cadence, day: "1", month: "1",
    anchor: "", end: "", total: "", paid: "", category: "subs",
  });
  /** Change one box, keep the rest: like `{**edit, "name": "Gym"}` in Python. */
  const change = (patch: Partial<typeof edit>) => setEdit({ ...edit, ...patch });
  const vine = useRowEditor(JSON.stringify(edit));

  /** The boxes' text for a commitment. An object keyed by box, like a dict. */
  const boxesOf = (c: Commitment) => ({
    name: c.name, amount: String(c.amount), cadence: c.cadence,
    day: String(c.payDay), month: String(c.payMonth || 1),
    // Legacy fortnightly rows always have an anchor; seed today defensively.
    anchor: c.anchorDate || todayISO(), end: c.endDate || "",
    total: c.totalPayments != null ? String(c.totalPayments) : "",
    paid: c.paidCount != null ? String(c.paidCount) : "",
    category: c.category,
  });
  const openEditC = (c: Commitment) => {
    const b = boxesOf(c);
    if (!vine.open(c.id, JSON.stringify(b))) return; // another form has unsaved changes
    setEdit(b);
  };
  const eFortnight = edit.cadence === "fortnight";
  const canSaveC = Boolean(edit.name.trim() && parseFloat(edit.amount) > 0 && (!eFortnight || edit.anchor));
  const saveEditC = (c: Commitment) => {
    if (!canSaveC) return;
    const patch: Partial<Omit<Commitment, "id">> = {
      name: edit.name.trim(),
      amount: parseFloat(edit.amount),
      // Fortnightly: payDay mirrors the anchor's day (forward compat, as on create).
      payDay: c.kind === "sub" && eFortnight
        ? Math.min(31, Math.max(1, parseInt(edit.anchor.slice(8, 10)) || 1))
        : Math.min(31, Math.max(1, parseInt(edit.day) || 1)),
      category: edit.category,
    };
    if (c.kind === "sub") {
      patch.cadence = edit.cadence;
      // Leaving fortnight clears the anchor — a stale one would silently
      // win if the vine ever switched back (undefined drops out of JSON).
      patch.anchorDate = eFortnight ? edit.anchor : undefined;
      patch.payMonth = Math.min(12, Math.max(1, parseInt(edit.month) || 1));
      patch.endDate = edit.end;
    } else {
      patch.totalPayments = Math.max(1, parseInt(edit.total) || 1);
      patch.paidCount = Math.max(0, parseInt(edit.paid) || 0);
    }
    updateCommitment(c.id, patch);
    vine.close(c.id);
  };
  /** First tap arms, second deletes; focus moves to the next row down. */
  const tapDeleteC = (c: Commitment) => {
    if (!vine.armed) return vine.arm();
    const next = rows[rows.findIndex((x) => x.id === c.id) + 1];
    deleteCommitment(c.id);
    vine.close(next?.id ?? "title");
  };

  // A render function, NOT a component: it closes over the edit state, and a
  // component identity would change on each keystroke, remounting the form
  // and dropping input focus.
  const commitmentEditPanel = (c: Commitment) => (
    <div key={c.id} {...vine.formProps(c.id, () => saveEditC(c))} aria-label={`Edit ${c.name}`}
      style={{ padding: "12px 10px", borderRadius: 12, background: C.mist, border: `1.5px solid ${C.border}`, display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
        <Field label="Name">
          <input value={edit.name} maxLength={40} onChange={(e) => change({ name: e.target.value })} ref={vine.boxRef} style={inputStyle} />
        </Field>
        <Field label={c.kind === "inst" ? "Per payment" : "Amount"}>
          <input className="mg-num" type="number" inputMode="decimal" min="0.01" step="0.01" value={edit.amount} onChange={(e) => change({ amount: e.target.value })} style={inputStyle} />
        </Field>
        {c.kind === "sub" && (
          <Field label="Cadence">
            <select value={edit.cadence} onChange={(e) => change({ cadence: e.target.value as Cadence })} style={inputStyle}>
              <option value="monthly">Monthly</option>
              <option value="fortnight">Fortnightly</option>
              <option value="annual">Yearly</option>
            </select>
          </Field>
        )}
        {c.kind === "sub" && edit.cadence === "annual" && (
          <Field label="Month">
            <select value={edit.month} onChange={(e) => change({ month: e.target.value })} style={inputStyle}>
              {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </Field>
        )}
        {c.kind === "sub" && eFortnight ? (
          // Fortnights count from a known payment date, not a day-of-month.
          <Field label="A payment date">
            <input type="date" value={edit.anchor} onChange={(e) => change({ anchor: e.target.value })} style={inputStyle} />
          </Field>
        ) : (
          <Field label="Day">
            <input className="mg-num" type="number" inputMode="numeric" min="1" max="31" value={edit.day} onChange={(e) => change({ day: e.target.value })} style={inputStyle} />
          </Field>
        )}
        {c.kind === "sub" ? (
          <Field label="End date (optional)">
            <input type="date" value={edit.end} onChange={(e) => change({ end: e.target.value })} style={inputStyle} />
          </Field>
        ) : (
          <>
            <Field label="# payments">
              <input className="mg-num" type="number" inputMode="numeric" min="1" value={edit.total} onChange={(e) => change({ total: e.target.value })} style={inputStyle} />
            </Field>
            <Field label="Already paid">
              <input className="mg-num" type="number" inputMode="numeric" min="0" value={edit.paid} onChange={(e) => change({ paid: e.target.value })} style={inputStyle} />
            </Field>
          </>
        )}
        <Field label="Category">
          <select value={edit.category} onChange={(e) => change({ category: e.target.value })} style={inputStyle}>
            {CATEGORIES.map((cat) => <option key={cat.id} value={cat.id}>{cat.emoji} {cat.label}</option>)}
          </select>
        </Field>
      </div>
      {vine.nudged && <UnsavedNote what="commitment" />}
      <FormButtons canSave={canSaveC} onSave={() => saveEditC(c)} onCancel={() => vine.close(c.id)}
        onDelete={() => tapDeleteC(c)} sure={vine.armed} name={c.name} />
    </div>
  );

  // A render function, not a nested component (CLAUDE.md): a component
  // defined in here gets a new identity every render and remounts — which
  // would drop keyboard focus.
  const commitmentRow = (c: Commitment) => {
    const ended = commitmentEnded(c, new Date(), state.transactions);
    // Payments-aware: logging a payment advances the date; deleting reverts it.
    const due = nextDueWithPayments(c, state.transactions);
    const days = daysUntil(due);
    const cat = CATEGORIES.find((x) => x.id === c.category);
    return (
      <div key={c.id} className={"mg-row mg-vine" + (c.kind === "inst" ? " inst" : "") + (ended ? " ended" : "")}>
        {/* The row's own button lies under everything in it and fills it, so a
            tap anywhere opens the form — except on Log payment, which sits on
            top. (One button can't hold another.) */}
        <button className="mg-vine-open" data-entry={c.id} onClick={() => openEditC(c)} aria-label={`Edit ${c.name}`} />
        <span className="v-icon">{c.kind === "inst" ? "🪜" : "🌿"}</span>
        <span className="v-top">
          <span className="v-name">{c.name} {cat && <span style={{ fontSize: 12 }}>{cat.emoji}</span>}</span>
          <span className="v-amount mg-num">
            {fmt(c.amount)}<span style={{ fontWeight: 500, fontSize: 12, color: C.inkSoft }}>{c.kind === "inst" ? "/pmt" : c.cadence === "annual" ? "/yr" : c.cadence === "fortnight" ? "/fortnight" : "/mo"}</span>
          </span>
        </span>
        <span className="v-detail">
          {c.kind === "inst" ? (
            ended ? "All payments made 🎉" : <>{c.paidCount || 0} of {c.totalPayments} paid · {fmt(((c.totalPayments ?? 0) - (c.paidCount || 0)) * c.amount)} to go</>
          ) : (
            <>{c.cadence === "annual" ? "yearly" : c.cadence === "fortnight" ? "fortnightly" : "monthly"}{c.endDate && <> · <span style={{ whiteSpace: "nowrap" }}>ends {c.endDate}</span></>}</>
          )}
          {/* No line break inside "ends …", "next Jan 12" or "(in 5d)", only between. */}
          {!ended && <> · <span style={{ whiteSpace: "nowrap" }}>next {shortDate(due)}</span>{days <= 7 && <> <span style={{ whiteSpace: "nowrap" }}>(in {days}d)</span></>}</>}
        </span>
        {!ended && (
          <button className="v-pay mg-btn mg-compact" onClick={() => { vine.moved(); logCommitmentPayment(c.id); }}
            style={{ background: "transparent", border: `1.5px solid ${C.leafDark}`, color: C.leafDark, borderRadius: 10, padding: "0 10px", fontWeight: 700, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap" }}>
            💸 Log payment
          </button>
        )}
        {c.kind === "inst" && !ended && (
          <span className="v-bar" style={{ height: 6, background: C.mist, border: `1px solid ${C.border}`, borderRadius: 999, overflow: "hidden" }}>
            <span style={{ display: "block", width: `${Math.min(100, ((c.paidCount || 0) / (c.totalPayments ?? 1)) * 100)}%`, height: "100%", background: C.leaf }} />
          </span>
        )}
      </div>
    );
  };

  const renderCommitment = (c: Commitment) =>
    c.id === vine.editingId ? commitmentEditPanel(c) : commitmentRow(c);

  // A plot's budget: one box, saved on Save. An empty box can't be saved —
  // it may be a typo the browser refused ("4,5"), not a wish for 0.
  const [budgetBox, setBudgetBox] = useState("");
  const plot = useRowEditor(budgetBox, { typeAtOnce: true });
  const openBudget = (catId: string) => {
    const now = String(state.budgets[catId] || ""); // 0 opens as an empty box
    if (plot.open(catId, now)) setBudgetBox(now);
  };
  const canSaveBudget = budgetBox !== "" && Number(budgetBox) >= 0 && Number.isFinite(Number(budgetBox));
  const saveBudget = (catId: string) => {
    if (!canSaveBudget) return;
    // Untouched: just close. The budget may have changed since in another tab
    // of the app, and this box would put the old one back.
    if (plot.unsaved) setBudget(catId, Number(budgetBox));
    plot.close(catId);
  };

  return (
    <div style={{ display: "grid", gap: "var(--card-gap)" }}>
      <section ref={plot.cardRef} className="mg-card" style={{ padding: "var(--card-pad)" }}>
        <CardTitle tabIndex={-1}>Monthly plots</CardTitle>
        <p style={{ margin: "0 0 10px", fontSize: 13.5, color: C.inkSoft }}>
          Each category is a plot of soil with a budget. Green means room to grow, amber means nearly full, red means it's overgrown. Total planned: <b className="mg-num">{fmt(d.totalBudget)}</b>.
          {view && <> <b style={{ color: C.amber }}>Viewing {monthLabel(view.ym)}'s spending against your current plot sizes</b> — budgets aren't stored per month.</>}
        </p>
        <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 4 }}>Tap a plot to change its budget.</div>
        <div {...plot.listProps} style={{ display: "grid", gap: 4 }}>
          {CATEGORIES.map((c) => {
            const spent = (view ?? d).byCat[c.id] || 0;
            const budget = state.budgets[c.id] || 0;
            const pct = budget > 0 ? spent / budget : 0;
            const barColor = pct > 1 ? C.tomato : pct > 0.8 ? C.marigold : C.leaf;
            if (c.id === plot.editingId) {
              return (
                <div key={c.id} {...plot.formProps(c.id, () => saveBudget(c.id))} aria-label={`Edit ${c.label} budget`}
                  style={{ margin: "2px 0", padding: "12px 10px", borderRadius: 12, background: C.mist, border: `1.5px solid ${C.border}`, display: "grid", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{c.emoji} {c.label}</span>
                    <span className="mg-num" style={{ fontSize: 13, color: C.inkSoft }}>{fmt(spent)} spent</span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 8 }}>
                    <div style={{ flex: "1 1 110px", maxWidth: 240 }}>
                      <Field label="Monthly budget">
                        <input className="mg-num" type="number" inputMode="decimal" min="0" placeholder="0" value={budgetBox} ref={plot.boxRef}
                          onChange={(e) => setBudgetBox(e.target.value)} style={inputStyle} />
                      </Field>
                    </div>
                    <FormButtons canSave={canSaveBudget} onSave={() => saveBudget(c.id)} onCancel={() => plot.close(c.id)} />
                  </div>
                  {plot.nudged && <UnsavedNote what="budget" />}
                </div>
              );
            }
            // aria-label replaces everything inside the button for a screen
            // reader, so the amounts are attached separately. Inside a button
            // only <span>s are valid HTML, hence no <div>s here.
            return (
              <button key={c.id} className="mg-row mg-plot" data-entry={c.id} onClick={() => openBudget(c.id)}
                aria-label={`Edit ${c.label} budget`} aria-describedby={`plot-${c.id}`}>
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "2px 10px", flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 600, fontSize: 14, whiteSpace: "nowrap" }}>
                    {c.emoji} {c.label}
                    <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: c.kind === "need" ? C.leafDark : C.soil, background: c.kind === "need" ? C.chipNeed : C.chipWant, padding: "2px 8px", borderRadius: 999 }}>{c.kind}</span>
                  </span>
                  <span id={`plot-${c.id}`} className="mg-num" style={{ marginLeft: "auto", whiteSpace: "nowrap", fontSize: 13, color: C.inkSoft }}>
                    <b style={{ fontSize: 14, color: pct > 1 ? C.tomatoText : C.ink }}>{fmt(spent)}</b> of {fmt(budget)}
                  </span>
                </span>
                <span style={{ display: "block", height: 12, background: C.mist, border: `1.5px solid ${C.border}`, borderRadius: 999, overflow: "hidden" }}>
                  <span style={{ display: "block", width: `${Math.min(100, pct * 100)}%`, height: "100%", background: barColor, borderRadius: 999, transition: "width .4s ease" }} />
                </span>
                {pct > 1 && <span style={{ fontSize: 12, color: C.tomatoText, fontWeight: 600 }}>Overgrown by {fmt(spent - budget)} — worth pruning next month.</span>}
              </button>
            );
          })}
        </div>
      </section>

      {/* ===== vines & trellis: recurring commitments ===== */}
      <section ref={vine.cardRef} className="mg-card" style={{ padding: "var(--card-pad)" }}>
        <CardTitle tabIndex={-1}>Vines &amp; trellis <span style={{ fontWeight: 400, color: C.inkSoft, fontSize: 15 }}>· recurring commitments</span></CardTitle>
        <p style={{ margin: "0 0 12px", fontSize: 13.5, color: C.inkSoft }}>
          🌿 <b>Vines</b> are subscriptions — they keep drinking until you cut them. 🪜 <b>The trellis</b> holds installment plans (tax bills, big purchases paid in steps) that end on their own.
          Together they draw <b className="mg-num">{fmt(cm.subsMonthly + cm.instMonthly)}</b>/month ({fmt(cm.subsMonthly)} vines ≈ <span className="mg-num">{fmt(cm.subsMonthly * 12)}</span>/yr, {fmt(cm.instMonthly)} trellis).
          "Log payment" adds the expense to your journal on the spot.
        </p>

        {cm.dueSoon.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
            {cm.dueSoon.map(({ c, due, days }) => (
              <span key={c.id} style={{ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 999, border: `1.5px solid ${days <= 3 ? C.tomato : C.border}`, color: days <= 3 ? C.tomato : C.inkSoft, background: days <= 3 ? C.tintTomato : C.mist }}>
                {c.kind === "inst" ? "🪜" : "🌿"} {c.name} · {fmt(c.amount)} {days === 0 ? "today" : `in ${days}d`} ({shortDate(due)})
              </span>
            ))}
          </div>
        )}

        {rows.length > 0 && (
          <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 8 }}>Tap one to edit or delete it.</div>
        )}
        <div {...vine.listProps} style={{ display: "grid", gap: 8, marginBottom: 4 }}>
          {rows.length === 0 && (
            <div style={{ fontSize: 13.5, color: C.inkSoft, padding: "4px 0 8px" }}>Nothing recurring tracked yet — add your first vine or installment below.</div>
          )}
          {rows.map(renderCommitment)}
        </div>

        {/* add form */}
        <div style={{ borderTop: `1.5px dashed ${C.border}`, paddingTop: 12, marginTop: 10 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            {([{ id: "sub", label: "🌿 Subscription" }, { id: "inst", label: "🪜 Installment" }] as const).map((k) => (
              <button key={k.id} className="mg-btn" onClick={() => setCKind(k.id)}
                style={{ background: cKind === k.id ? C.leaf : "transparent", color: cKind === k.id ? C.inkContrast : C.inkSoft, border: `1.5px solid ${cKind === k.id ? C.leaf : C.border}`, borderRadius: 999, padding: "6px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                {k.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
            <div style={{ flex: "1 1 150px", minWidth: 0 }}>
              <Field label="Name">
                <input value={cName} placeholder={cKind === "inst" ? "Tax bill" : "Streaming"} maxLength={40} onChange={(e) => setCName(e.target.value)} style={inputStyle} />
              </Field>
            </div>
            <div style={{ flex: "0 1 104px", minWidth: 84 }}>
              <Field label={cKind === "inst" ? "Per payment" : "Amount"}>
                <input className="mg-num" type="number" inputMode="decimal" min="0.01" step="0.01" value={cAmount} placeholder="15.99" onChange={(e) => setCAmount(e.target.value)} style={inputStyle} />
              </Field>
            </div>
            {cKind === "sub" && (
              <div style={{ flex: "0 1 110px" }}>
                <Field label="Cadence">
                  <select value={cCadence} onChange={(e) => setCCadence(e.target.value as Cadence)} style={inputStyle}>
                    <option value="monthly">Monthly</option>
                    <option value="fortnight">Fortnightly</option>
                    <option value="annual">Yearly</option>
                  </select>
                </Field>
              </div>
            )}
            {(cKind === "sub" && cCadence === "annual") && (
              <div style={{ flex: "0 1 100px" }}>
                <Field label="Month">
                  <select value={cMonth} onChange={(e) => setCMonth(e.target.value)} style={inputStyle}>
                    {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </Field>
              </div>
            )}
            {isFortnight ? (
              // Any payment date you know anchors the 14-day cycle — past or
              // upcoming both work (the engine steps forward from either).
              <div style={{ flex: "0 1 150px", minWidth: 130 }}>
                <Field label="A payment date">
                  <input type="date" value={cAnchor} onChange={(e) => setCAnchor(e.target.value)} style={inputStyle} />
                </Field>
              </div>
            ) : (
              <div style={{ flex: "0 1 84px", minWidth: 70 }}>
                <Field label="Day">
                  <input className="mg-num" type="number" inputMode="numeric" min="1" max="31" value={cDay} onChange={(e) => setCDay(e.target.value)} style={inputStyle} />
                </Field>
              </div>
            )}
            {cKind === "inst" ? (
              <>
                <div style={{ flex: "0 1 100px", minWidth: 84 }}>
                  <Field label="# payments">
                    <input className="mg-num" type="number" inputMode="numeric" min="1" value={cTotal} placeholder="6" onChange={(e) => setCTotal(e.target.value)} style={inputStyle} />
                  </Field>
                </div>
                <div style={{ flex: "0 1 100px", minWidth: 84 }}>
                  <Field label="Already paid">
                    <input className="mg-num" type="number" inputMode="numeric" min="0" value={cPaid} placeholder="0" onChange={(e) => setCPaid(e.target.value)} style={inputStyle} />
                  </Field>
                </div>
              </>
            ) : (
              <div style={{ flex: "0 1 150px" }}>
                <Field label="End date (optional)">
                  <input type="date" value={cEnd} min={today} onChange={(e) => setCEnd(e.target.value)} style={inputStyle} />
                </Field>
              </div>
            )}
            <div style={{ flex: "0 1 140px" }}>
              <Field label="Category">
                <select value={cCategory} onChange={(e) => setCCategory(e.target.value)} style={inputStyle}>
                  {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.label}</option>)}
                </select>
              </Field>
            </div>
            <button className="mg-btn" onClick={submitCommitment} disabled={!canAdd}
              style={{ background: canAdd ? C.leaf : C.border, color: C.inkContrast, border: "none", borderRadius: 12, padding: "10px 16px", fontWeight: 700, cursor: canAdd ? "pointer" : "not-allowed", whiteSpace: "nowrap" }}>
              {cKind === "inst" ? "🪜 Stake it" : "🌿 Plant vine"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
