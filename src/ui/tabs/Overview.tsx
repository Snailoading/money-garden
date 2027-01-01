/*
 * OVERVIEW — the month at a glance: left-to-spend hero, horizon strip with
 * mini goal plants, spending-pace chart, category donut.
 */
import type { State } from "../../engine/types";
import { CATEGORIES, PLANT_KINDS } from "../../engine/types";
import type { Derived, MonthView } from "../../engine/stats";
import { fmt, monthLabel } from "../../engine/format";
import { C, CHART_PALETTE, inputStyle } from "../theme";
import { CardTitle, Empty, PlantMini, Stat } from "../bits";
import { SvgPace } from "../charts/SvgPace";
import { SvgDonut } from "../charts/SvgDonut";

export function Overview({ state, d, view, setIncome, goTo, goToDraws }: {
  state: State;
  d: Derived;
  /** A browsed past month; null/undefined = today. */
  view?: MonthView | null;
  setIncome: (v: string) => void;
  goTo: (tab: string) => void;
  /** Jump to the Log pre-filtered to 🌸 spent-from-goals entries. */
  goToDraws: () => void;
}) {
  const src = view ?? d; // MonthView's fields deliberately mirror Derived's
  const isPast = Boolean(view);
  // Exact amounts — fmt rounds only for display. Rounding each slice first
  // made the centre total drift from "Spent" ($12.50 showed as $13.00).
  const donut = CATEGORIES.map((c) => ({ name: c.label, emoji: c.emoji, value: src.byCat[c.id] }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
  const leftPerDay = src.left / Math.max(1, src.daysInMonth - new Date().getDate() + 1);

  return (
    <div style={{ display: "grid", gap: "var(--card-gap)" }}>
      {/* hero */}
      <section className="mg-card" style={{ padding: "var(--hero-pad) var(--hero-pad) 0", overflow: "hidden", position: "relative" }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 18 }}>
          {/* flex-grow 999 vs 1: while the stats share this row, the headline
              absorbs all free space so they keep their compact width on the
              right (the wrap point itself is untouched — grow doesn't affect
              it). The moment they wrap onto their own row, they're that row's
              only grower and stretch edge to edge — receipt-style. */}
          <div style={{ flex: "999 1 auto", minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.inkSoft, textTransform: "uppercase", letterSpacing: ".1em" }}>
              {isPast ? `Left over in ${monthLabel(view!.ym)}` : "Left to spend this month"}
            </div>
            <div className="mg-num" style={{ fontFamily: "'Fraunces', serif", fontWeight: 900, fontSize: "clamp(44px, 8vw, 72px)", lineHeight: 1, color: src.left >= 0 ? C.ink : C.tomato, margin: "6px 0 4px" }}>
              {fmt(src.left)}
            </div>
            <div style={{ color: C.inkSoft, fontSize: 14 }}>
              {isPast
                ? (src.left >= 0
                  ? <>The month closed with this much unspent — well tended. 🌱</>
                  : <>Spending outgrew income that month. 🌧️</>)
                : (src.left >= 0
                  ? <>≈ <b className="mg-num">{fmt(Math.max(0, leftPerDay))}</b> a day through {new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</>
                  : <>You're past this month's income — time to prune. 🌧️</>)}
            </div>
          </div>
          <div style={{ display: "grid", gap: 8, alignContent: "start", minWidth: 220, flex: "1 1 auto" }}>
            <Stat label="Earned" value={fmt(src.income)} color={C.leafDark} />
            <Stat label="Spent" value={fmt(src.spent)} color={C.tomato} />
            <Stat label="Saved" value={fmt(src.savedThisMonth)} color={C.marigoldText} sub={src.income > 0 ? `${Math.round(src.savingsRate * 100)}% savings rate` : null} />
            {src.drawn > 0 && (
              // The harvest story, summed — tap to see the individual draws in
              // the Log, pre-filtered. A button styled as a Stat row.
              <button className="mg-btn" onClick={goToDraws} title="See these entries in the Log"
                style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 14, background: "transparent", border: "none", padding: 0, borderBottom: `1px dashed ${C.border}`, paddingBottom: 6, borderRadius: 0, cursor: "pointer", font: "inherit", textAlign: "left", width: "100%" }}>
                <span style={{ fontSize: 13, color: C.inkSoft }}>🌸 Spent from goals</span>
                <b className="mg-num" style={{ color: C.tomato, fontSize: 16 }}>{fmt(src.drawn)} ›</b>
              </button>
            )}
            {src.drawn > 0 && (
              <div style={{ fontSize: 12, color: C.inkSoft }}>
                Total money out {isPast ? `in ${monthLabel(view!.ym)}` : "this month"}: <span className="mg-num">{fmt(src.spent + src.drawn)}</span>
              </div>
            )}
            {!isPast && (
              <label style={{ fontSize: 12, color: C.inkSoft, display: "flex", alignItems: "center", gap: 8 }}>
                Monthly income
                <input className="mg-num" type="number" inputMode="decimal" min="0" value={state.income || ""} placeholder="4200"
                  onChange={(e) => setIncome(e.target.value)}
                  style={{ ...inputStyle, width: 100 }} />
              </label>
            )}
          </div>
        </div>
        {/* horizon strip */}
        <svg viewBox="0 0 980 70" preserveAspectRatio="none" style={{ display: "block", width: "calc(100% + 2 * var(--hero-pad))", margin: "14px calc(-1 * var(--hero-pad)) 0", height: 58 }}>
          <path d="M0 45 Q 160 20 320 40 T 640 38 T 980 42 L 980 70 L 0 70 Z" opacity="0.22" style={{ fill: C.leaf }} />
          <path d="M0 55 Q 200 35 420 52 T 980 50 L 980 70 L 0 70 Z" opacity="0.3" style={{ fill: C.leafDark }} />
          {/* target > 0 skips the un-set-up barrel (it isn't a plant yet) and
              keeps the saved/target division finite. */}
          {state.goals.filter((g) => g.target > 0).slice(0, 5).map((g, i) => (
            <g key={g.id} transform={`translate(${90 + i * 190}, 8) scale(0.55)`}>
              <PlantMini progress={g.saved / g.target} bloom={PLANT_KINDS.find((p) => p.id === g.plant)?.bloom || C.marigold} />
            </g>
          ))}
        </svg>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--card-gap)" }}>
        {/* spending pace */}
        <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
          <CardTitle>Spending pace</CardTitle>
          <p style={{ margin: "0 0 8px", fontSize: 13, color: C.inkSoft }}>
            {isPast ? "That month's" : "Your"} cumulative spend vs. an even-pace line for a <b className="mg-num">{fmt(src.totalBudget)}</b> monthly budget.
          </p>
          {src.daily.length < 2 ? (
            // The 1st of the month: one day is a dot, not a line, and SvgPace
            // draws nothing — say so instead of leaving a blank space.
            <Empty text="Your pace line starts tomorrow. 🌱" />
          ) : (
            <div style={{ height: 190 }}>
              <SvgPace data={src.daily} />
            </div>
          )}
        </section>

        {/* category donut */}
        <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
          <CardTitle>Where it went</CardTitle>
          {donut.length === 0 ? (
            // In a draws-only month, "no expenses" would contradict the 🌸 note below.
            src.drawn > 0
              ? <Empty text={isPast ? "No budget spending that month — the harvest told the story." : "No budget spending yet this month — the harvest below tells the story."} />
              : isPast
                ? <Empty text="No expenses were logged that month." />
                : <Empty text="No expenses yet this month — the pie is unbaked. 🥧" cta="Log one" onClick={() => goTo("log")} />
          ) : (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ width: 170, height: 170 }}>
                <SvgDonut data={donut} palette={CHART_PALETTE} label={isPast ? monthLabel(view!.ym) : undefined} />
              </div>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: 13, display: "grid", gap: 5, flex: 1, minWidth: 150 }}>
                {donut.slice(0, 5).map((x, i) => (
                  <li key={x.name} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                    <span><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 3, background: CHART_PALETTE[i % CHART_PALETTE.length], marginRight: 7 }} />{x.emoji} {x.name}</span>
                    <b className="mg-num">{fmt(x.value)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* Cross-basis annotation, never a slice: the donut must always total
              the Spending headline, so goal-funded spending sits beside it. */}
          {src.drawn > 0 && (
            <div style={{ marginTop: 10, fontSize: 12.5, color: C.inkSoft }}>
              🌸 + <span className="mg-num">{fmt(src.drawn)}</span> spent from goals (shown in the garden cluster above)
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
