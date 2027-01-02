/*
 * ORCHARD — investments & the long game: the freedom tree, the projection
 * chart, growing conditions, holdings, and one-off watering.
 */
import { useState } from "react";
import type { Holding, Invest, State } from "../../engine/types";
import { DEFAULT_INVEST } from "../../engine/types";
import type { Derived } from "../../engine/stats";
import { fmt, monthKey, monthLabel, shortDate } from "../../engine/format";
import { C, inputStyle } from "../theme";
import { CardTitle, Field, FormButtons, UnsavedNote } from "../bits";
import { useRowEditor } from "../hooks";
import { OrchardTree } from "../art/OrchardTree";
import { SvgProjection } from "../charts/SvgProjection";

/*
 * The reference stores "" in invest fields while a number input is cleared
 * (the engine's Number(x) || default coercion absorbs it). The cast keeps
 * that exact behavior without loosening the Invest type everywhere.
 */
const numField = (v: string): number => (v === "" ? ("" as unknown as number) : Number(v));

export function Orchard({ state, d, setInvest, addHolding, updateHolding, deleteHolding, waterOrchard }: {
  state: State;
  d: Derived;
  /** Growing conditions only — holdings have their own handlers. */
  setInvest: (patch: Partial<Omit<Invest, "holdings">>) => void;
  addHolding: (h: Omit<Holding, "id">) => void;
  updateHolding: (id: string, patch: { name?: string; value?: number }) => void;
  deleteHolding: (id: string) => void;
  waterOrchard: (id: string, amount: number) => void;
}) {
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [waterAmt, setWaterAmt] = useState("");
  const [waterTarget, setWaterTarget] = useState("");
  const inv = state.invest || DEFAULT_INVEST;
  const f = d.fire;

  // Inline holding editing — tap its row (useRowEditor), one at a time.
  const [hName, setHName] = useState("");
  const [hValue, setHValue] = useState("");
  const [opened, setOpened] = useState({ name: "", value: "" }); // the boxes before typing
  const tree = useRowEditor(JSON.stringify([hName, hValue]));
  const openHolding = (h: Holding) => {
    const was = { name: h.name, value: String(h.value) };
    if (!tree.open(h.id, JSON.stringify([was.name, was.value]))) return; // another form has unsaved changes
    setOpened(was); setHName(was.name); setHValue(was.value);
  };
  // An empty value can't be saved: it would wipe the holding down to $0.
  const canSaveHolding = Boolean(hName.trim() && hValue !== "" && Number(hValue) >= 0 && Number.isFinite(Number(hValue)));
  const saveHolding = (id: string) => {
    if (!canSaveHolding) return;
    // Only what was changed: watering this tree (just below) while its form
    // is open raises its value, and a rename mustn't put the old one back.
    const patch: { name?: string; value?: number } = {};
    if (hName !== opened.name) patch.name = hName.trim();
    if (hValue !== opened.value) patch.value = Number(hValue);
    if (Object.keys(patch).length > 0) updateHolding(id, patch);
    tree.close(id);
  };
  /** First tap arms, second deletes — a holding carries its whole value, so
   * one stray tap must not fell a tree. Focus moves to the next row down. */
  const tapDeleteHolding = (id: string) => {
    if (!tree.armed) return tree.arm();
    const next = inv.holdings[inv.holdings.findIndex((h) => h.id === id) + 1];
    deleteHolding(id);
    tree.close(next?.id ?? "title");
  };

  const targetId = waterTarget || (inv.holdings[0] && inv.holdings[0].id) || "";
  const doWater = () => {
    const a = parseFloat(waterAmt);
    if (!a || a <= 0 || !targetId) return;
    waterOrchard(targetId, a);
    setWaterAmt("");
  };

  const earlyAge = f.yearsToFI !== null ? f.age + (f.yearsToFIEarly ?? f.yearsToFI) : null;
  const lateAge = f.yearsToFILate !== null ? f.age + f.yearsToFILate : null;

  const submit = () => {
    const v = parseFloat(value);
    if (!name.trim() || !v || v <= 0) return;
    addHolding({ name: name.trim(), value: v });
    setName(""); setValue("");
  };

  const treeWord =
    f.progress >= 1 ? "In full fruit — work is optional 🍎" :
    f.coastReached ? "Self-sustaining — it ripens on its own 🍒" :
    f.progress >= 0.5 ? "Halfway grown and climbing" :
    f.progress >= 0.15 ? "Taking root nicely" :
    f.portfolio > 0 ? "A young sapling" : "Bare soil — nothing planted yet";

  return (
    <div style={{ display: "grid", gap: "var(--card-gap)" }}>
      {/* ---- the freedom tree ---- */}
      <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
        <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
          <OrchardTree progress={f.progress} coast={f.coastReached} fired={f.progress >= 1} size={140} />
          <div style={{ flex: 1, minWidth: 240 }}>
            <CardTitle>The freedom tree</CardTitle>
            {f.fireNumber > 0 ? (
              <>
                <div className="mg-num" style={{ fontFamily: "'Fraunces', serif", fontWeight: 900, fontSize: "clamp(28px, 4vw, 38px)", lineHeight: 1.1 }}>
                  {fmt(f.fireNumber)}
                </div>
                <p style={{ margin: "4px 0 10px", fontSize: 13.5, color: C.inkSoft, lineHeight: 1.55 }}>
                  Your financial-independence number: {f.spendBasis === "custom" ? "your planned retirement spending" : "your typical monthly spending"} of about <b className="mg-num" style={{ color: C.ink }}>{fmt(f.fiMonthlySpend)}</b>/month, annualized and multiplied by {Math.round(100 / f.wr)} (the {f.wr}% withdrawal rule of thumb). A portfolio this size could sustain that lifestyle indefinitely.
                  {f.spendBasis === "auto" && <> Retirement spending often differs from today's — you can set your own figure under Growing conditions.</>}
                </p>
                <div style={{ width: "100%", height: 10, background: C.mist, border: `1.5px solid ${C.border}`, borderRadius: 999, overflow: "hidden", marginBottom: 8 }}>
                  <div style={{ width: `${f.progress * 100}%`, height: "100%", background: f.progress >= 1 ? C.marigold : C.leaf, transition: "width .5s ease" }} />
                </div>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13, color: C.inkSoft }}>
                  <span className="mg-num"><b style={{ color: C.ink }}>{fmt(f.portfolio)}</b> planted · {Math.round(f.progress * 100)}% grown</span>
                  {f.yearsToFI !== null && (
                    <span>
                      {f.yearsToFI === 0 ? "Ripe now" : (
                        <>Harvest ≈ age <b style={{ color: C.ink }}>{f.age + f.yearsToFI}</b>
                        {earlyAge !== null && (
                          // When slow markets never reach the number within the
                          // 60-year simulation, the window's upper end is open:
                          // "68+" — not the reference's nonsensical "68–68+".
                          <> · window <b style={{ color: C.ink }}>{lateAge !== null ? `${earlyAge}–${lateAge}` : `${earlyAge}+`}</b> in {f.retLo}–{f.retHi}% markets</>
                        )}</>
                      )}
                    </span>
                  )}
                  <span>{f.coastReached ? "🍒 Coast FIRE reached" : f.coastNumber > 0 ? <>Coast FIRE needs <b style={{ color: C.ink }} className="mg-num">{fmt(f.coastNumber)}</b> today</> : null}</span>
                </div>
                <div style={{ fontSize: 12.5, color: C.inkSoft, marginTop: 6, fontStyle: "italic" }}>{treeWord}</div>
              </>
            ) : (
              <p style={{ margin: 0, fontSize: 14, color: C.inkSoft }}>
                Log some expenses (or plant sample data) so the orchard can size your freedom number — it's your yearly spending × {Math.round(100 / f.wr)}.
              </p>
            )}
            {/* The yield line — a hypothetical retirement draw, never income.
                The conditional framing and "rule of thumb" are load-bearing:
                user-approved copy, keep the hedge. Outside the ternary so it
                shows whenever anything is planted, even before the freedom
                number can be sized; hidden for a bare orchard (the empty
                prompt above already carries the encouragement). */}
            {f.portfolio > 0 && (
              <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 8 }}>
                🍎 If you retired today, the {f.wr}% rule of thumb would let you draw about{" "}
                <b className="mg-num" style={{ color: C.ink }}>{fmt(f.monthlyYield, { maximumFractionDigits: 0 })}</b>/month
                from the orchard — in today's dollars. It grows every time you water.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ---- the long view ---- */}
      <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
        <CardTitle>The long view</CardTitle>
        <p style={{ margin: "0 0 8px", fontSize: 13.5, color: C.inkSoft }}>
          Your portfolio compounding at {f.ret}%/year with {fmt(f.monthly)}/month added (your regular DCA). The shaded band is the same plan in slower or kinder markets ({f.retLo}%–{f.retHi}%/year) — so the freedom date reads as a window, not a promise. The dotted line is the freedom number.
        </p>
        <div style={{ height: 230 }}>
          <SvgProjection curve={f.curve} fireNumber={f.fireNumber} retLo={f.retLo} retHi={f.retHi} />
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--card-gap)" }}>
        {/* ---- growing conditions ---- */}
        <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
          <CardTitle>Growing conditions</CardTitle>
          <div style={{ display: "grid", gap: 10 }}>
            <Field label="Birth year (your age keeps itself current from this)">
              {/* 0 is the "not set" sentinel → renders as an empty box; the
                  engine falls back to age 30 until a year is entered. */}
              <input className="mg-num" type="number" inputMode="numeric" min="1920" max={new Date().getFullYear() - 14} placeholder="1995"
                value={inv.birthYear || ""} onChange={(e) => setInvest({ birthYear: numField(e.target.value) })} style={inputStyle} />
            </Field>
            <Field label="Traditional retirement age (anchors Coast FIRE)">
              <input className="mg-num" type="number" inputMode="numeric" min="40" max="100" value={inv.retireAge} onChange={(e) => setInvest({ retireAge: numField(e.target.value) })} style={inputStyle} />
            </Field>
            <Field label="Planned retirement spending per month (0 = use your current spending pace)">
              <input className="mg-num" type="number" inputMode="decimal" min="0" step="50" value={inv.retireSpend ?? 0} onChange={(e) => setInvest({ retireSpend: numField(e.target.value) })} style={inputStyle} />
              <span style={{ fontSize: 11.5, fontWeight: 500, color: C.inkSoft, lineHeight: 1.45 }}>
                Use today's dollars — inflation is already handled if your expected return is a real (after-inflation) figure like 7%. Inflating this number yourself would double-count it.
              </span>
            </Field>
            <Field label="Monthly investing — the watering can">
              <input className="mg-num" type="number" inputMode="decimal" min="0" value={inv.monthly} onChange={(e) => setInvest({ monthly: numField(e.target.value) })} style={inputStyle} />
              {/* Journal-derived status, never a task: no button, nothing to
                  dismiss, no scold — it clears itself when you water or the
                  month rolls. (One-tap logging deliberately rejected: the
                  planned amount often isn't the actual amount.) */}
              {(() => {
                const w = d.watering;
                const planned = Number(inv.monthly) > 0;
                if (!planned && w.lastWateredISO === null) return null;
                const monthName = monthLabel(monthKey());
                // Parse by parts — new Date("YYYY-MM-DD") would read as UTC
                // and shift the day for UTC+ users (the toLocalISO lesson).
                const poured = (() => {
                  if (!w.lastWateredISO) return null;
                  const [y, m, dd] = w.lastWateredISO.split("-").map(Number);
                  return shortDate(new Date(y, m - 1, dd));
                })();
                const clauses = [
                  planned ? `The can plans ${fmt(inv.monthly)}/month` : "No monthly amount set",
                  poured ? `last poured ${poured}` : "nothing poured yet",
                  ...(w.wateredThisMonth ? [`${fmt(w.pouredThisMonth)} this ${monthName}`]
                    : poured ? [`nothing yet this ${monthName}`] : []),
                ];
                return (
                  <span style={{ fontSize: 11.5, fontWeight: 500, color: C.inkSoft, lineHeight: 1.45 }}>
                    💧 {clauses.join(" · ")}
                  </span>
                );
              })()}
            </Field>
            <Field label="Expected annual return % (7% ≈ long-run stock average after inflation)">
              <input className="mg-num" type="number" inputMode="decimal" min="0" max="15" step="0.5" value={inv.ret} onChange={(e) => setInvest({ ret: numField(e.target.value) })} style={inputStyle} />
            </Field>
            <Field label="Withdrawal rate % (4% is the classic rule; 3–3.5% is more cautious)">
              <input className="mg-num" type="number" inputMode="decimal" min="2" max="10" step="0.5" value={inv.wr} onChange={(e) => setInvest({ wr: numField(e.target.value) })} style={inputStyle} />
            </Field>
          </div>
        </section>

        {/* ---- trees in the orchard ---- */}
        <section ref={tree.cardRef} className="mg-card" style={{ padding: "var(--card-pad)" }}>
          <CardTitle tabIndex={-1}>Trees in the orchard <span className="mg-num" style={{ fontWeight: 400, color: C.inkSoft, fontSize: 15 }}>· {fmt(f.portfolio)}</span></CardTitle>
          {(inv.holdings || []).length > 0 && (
            <div style={{ fontSize: 12.5, color: C.inkSoft, margin: "-6px 0 8px" }}>Tap a tree to edit or delete it.</div>
          )}
          <div {...tree.listProps} style={{ display: "grid", gap: 8, marginBottom: 12 }}>
            {(inv.holdings || []).length === 0 && (
              <div style={{ fontSize: 13.5, color: C.inkSoft, padding: "6px 0" }}>
                Nothing planted yet. Anything that compounds counts — index funds, retirement accounts, high-yield savings.
              </div>
            )}
            {(inv.holdings || []).map((h) => h.id === tree.editingId ? (
              <div key={h.id} {...tree.formProps(h.id, () => saveHolding(h.id))} aria-label={`Edit ${h.name}`}
                style={{ padding: "12px 10px", borderRadius: 12, background: C.mist, border: `1.5px solid ${C.border}`, display: "grid", gap: 10 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
                  <Field label="Name">
                    <input value={hName} maxLength={40} ref={tree.boxRef} onChange={(e) => setHName(e.target.value)} style={inputStyle} />
                  </Field>
                  <Field label="Value today">
                    <input className="mg-num" type="number" inputMode="decimal" min="0" value={hValue} onChange={(e) => setHValue(e.target.value)} style={inputStyle} />
                  </Field>
                </div>
                {tree.nudged && <UnsavedNote what="holding" />}
                <FormButtons canSave={canSaveHolding} onSave={() => saveHolding(h.id)} onCancel={() => tree.close(h.id)}
                  onDelete={() => tapDeleteHolding(h.id)} sure={tree.armed} name={h.name} />
              </div>
            ) : (
              <div key={h.id} className="mg-row" style={{ minWidth: 0, borderRadius: 12, border: `1.5px solid ${C.border}` }}>
                <button className="mg-entry" data-entry={h.id} onClick={() => openHolding(h)} aria-label={`Edit ${h.name}`} aria-describedby={`tree-${h.id}`}
                  style={{ gap: 10, padding: "8px 10px" }}>
                  <span style={{ fontSize: 18 }}>🌳</span>
                  {/* A long name takes a second line before it's cut short. */}
                  <span style={{ flex: "1 1 auto", minWidth: 0, fontWeight: 600, fontSize: 14, overflow: "hidden", overflowWrap: "anywhere", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2 }}>{h.name}</span>
                  <b id={`tree-${h.id}`} className="mg-num" style={{ flex: "0 0 auto", fontSize: 15 }}>{fmt(h.value)}</b>
                </button>
              </div>
            ))}
          </div>
          {(inv.holdings || []).length > 0 && (
            <div style={{ borderTop: `1.5px dashed ${C.border}`, paddingTop: 12, marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft, marginBottom: 6 }}>ONE-OFF WATERING · bonus, windfall, extra cash</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <select value={targetId} onChange={(e) => setWaterTarget(e.target.value)} style={{ ...inputStyle, flex: "1 1 150px", width: "auto", minWidth: 0 }} aria-label="Holding to add to">
                  {inv.holdings.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select>
                <input className="mg-num" type="number" inputMode="decimal" min="1" placeholder="500" value={waterAmt}
                  onChange={(e) => setWaterAmt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doWater()}
                  style={{ ...inputStyle, flex: "0 1 110px", width: 110, minWidth: 84 }} aria-label="One-off amount to invest" />
                <button className="mg-btn" onClick={doWater} disabled={!waterAmt}
                  style={{ background: waterAmt ? C.leafDark : C.border, color: C.inkContrast, border: "none", borderRadius: 12, padding: "10px 16px", fontWeight: 700, cursor: waterAmt ? "pointer" : "not-allowed", whiteSpace: "nowrap" }}>
                  💧 Water
                </button>
              </div>
              <p style={{ margin: "6px 0 0", fontSize: 12, color: C.inkSoft, lineHeight: 1.5 }}>
                Logged as a saving in your journal, so it counts toward this month's savings rate and your streak. Your regular monthly DCA lives under Growing conditions.
              </p>
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
            <div style={{ flex: "1 1 150px", minWidth: 0 }}>
              <Field label="Holding name">
                <input value={name} placeholder="Index fund" maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} style={inputStyle} />
              </Field>
            </div>
            <div style={{ flex: "0 1 110px", minWidth: 84 }}>
              <Field label="Value">
                <input className="mg-num" type="number" inputMode="decimal" min="1" value={value} placeholder="5000" onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} style={inputStyle} />
              </Field>
            </div>
            <button className="mg-btn" onClick={submit} disabled={!name.trim() || !value}
              style={{ background: name.trim() && value ? C.leaf : C.border, color: C.inkContrast, border: "none", borderRadius: 12, padding: "10px 16px", fontWeight: 700, cursor: name.trim() && value ? "pointer" : "not-allowed", whiteSpace: "nowrap" }}>
              🌳 Plant
            </button>
          </div>
          <p style={{ margin: "12px 0 0", fontSize: 12.5, color: C.inkSoft, lineHeight: 1.55 }}>
            <b>Coast FIRE</b> is the point where today's portfolio alone would compound to your freedom number by age {f.retireAge}, with no further contributions. Past it, every extra dollar buys an <i>earlier</i> harvest rather than an eventual one.
          </p>
        </section>
      </div>
    </div>
  );
}
