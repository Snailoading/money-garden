/*
 * SEASONS — the garden's almanac: month-over-month history in a 12-month
 * window, pageable a year at a time once there's more history than fits.
 * Tapping a month in the harvest ledger walks into it (goToMonth).
 */
import { useMemo, useState } from "react";
import type { State } from "../../engine/types";
import { monthRange, monthlyTrends } from "../../engine/trends";
import { MONTH_NAMES } from "../../engine/format";
import { C } from "../theme";
import { CardTitle } from "../bits";
import { SeasonsBars, SeasonsLeftover, SeasonsRate, SeasonsSplit } from "../charts/SvgSeasons";

const WINDOW = 12;

/** "Aug ’25" for a YYYY-MM key. */
const shortYm = (ym: string) => `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} ’${ym.slice(2, 4)}`;

// Named tuple members are documentation only (like Python's NamedTuple);
// kind "emoji" renders the swatch literally (the 🌸 chip) instead of a square.
function Legend({ items }: { items: [label: string, swatch: string, kind?: "emoji"][] }) {
  return (
    <span style={{ display: "inline-flex", gap: 12, flexWrap: "wrap" }}>
      {items.map(([label, swatch, kind]) => (
        <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          {kind === "emoji"
            ? <span style={{ fontSize: 11, lineHeight: 1 }}>{swatch}</span>
            : <span style={{ width: 9, height: 9, borderRadius: 3, background: swatch, display: "inline-block" }} />}
          {label}
        </span>
      ))}
    </span>
  );
}

export function Seasons({ state, today, goToMonth }: {
  state: State;
  /** Today's local date (App's useToday): a memo key, so the window moves with the month. */
  today: string;
  goToMonth: (ym: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  // `today` isn't read inside — it's a cache key (see useToday): a new
  // month must add a bar even when nothing in the garden changed.
  const rangeLen = useMemo(() => monthRange(state).length, [state, today]);
  const trends = useMemo(() => monthlyTrends(state, new Date(), WINDOW, offset), [state, offset, today]);
  const canOlder = offset < rangeLen - WINDOW;
  const canNewer = offset > 0;
  const pagerBtn = (enabled: boolean) => ({
    background: "transparent", border: `1.5px solid ${enabled ? C.border : "transparent"}`,
    borderRadius: 999, padding: "4px 12px", fontWeight: 700, fontSize: 12,
    color: C.inkSoft, cursor: enabled ? "pointer" : "default", opacity: enabled ? 1 : 0.35,
  } as const);

  return (
    <div style={{ display: "grid", gap: "var(--card-gap)" }}>
      {rangeLen > WINDOW && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
          <button className="mg-btn" style={pagerBtn(canOlder)} disabled={!canOlder}
            onClick={() => canOlder && setOffset(Math.min(offset + WINDOW, rangeLen - WINDOW))}>
            ‹ older
          </button>
          <span className="mg-num" style={{ fontSize: 13, fontWeight: 700, color: C.inkSoft }}>
            {shortYm(trends[0].ym)} – {shortYm(trends[trends.length - 1].ym)}
          </span>
          <button className="mg-btn" style={pagerBtn(canNewer)} disabled={!canNewer}
            onClick={() => canNewer && setOffset(Math.max(0, offset - WINDOW))}>
            newer ›
          </button>
        </div>
      )}
      {trends.length < 2 && (
        <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
          <CardTitle>The almanac is young 🌱</CardTitle>
          <p style={{ margin: 0, fontSize: 13.5, color: C.inkSoft }}>
            Trends need a little history to tell a story — these charts fill in as the seasons turn. Keep logging and come back next month.
          </p>
        </section>
      )}

      <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
        <CardTitle>The harvest ledger</CardTitle>
        <p style={{ margin: "0 0 8px", fontSize: 13, color: C.inkSoft, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span>What came in and went out, month by month. Tap a month to wander through it.</span>
          <Legend items={[
            ["earned", C.leafDark], ["spent", C.tomato], ["saved", C.marigold],
            // The harvest chip only appears when the window actually has draws.
            ...(trends.some((p) => p.drawn > 0)
              ? [["spent from goals", "🌸", "emoji"] as [string, string, "emoji"]]
              : []),
          ]} />
        </p>
        <div style={{ height: 220 }}>
          <SeasonsBars trends={trends} onPick={goToMonth} />
        </div>
      </section>

      <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
        <CardTitle>Savings rate</CardTitle>
        <p style={{ margin: "0 0 8px", fontSize: 13, color: C.inkSoft }}>
          The slice of income you kept each month — the dashed line is the classic 20% rule of thumb.
        </p>
        <div style={{ height: 220 }}>
          <SeasonsRate trends={trends} />
        </div>
      </section>

      <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
        <CardTitle>Left unplanted</CardTitle>
        <p style={{ margin: "0 0 8px", fontSize: 13, color: C.inkSoft, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span>What each month left over after spending and saving — dips below the line are months that outgrew their income.</span>
          <Legend items={[["left over", C.leaf], ["overspent", C.tomato]]} />
        </p>
        <div style={{ height: 220 }}>
          <SeasonsLeftover trends={trends} />
        </div>
      </section>

      <section className="mg-card" style={{ padding: "var(--card-pad)" }}>
        <CardTitle>Needs &amp; wants</CardTitle>
        <p style={{ margin: "0 0 8px", fontSize: 13, color: C.inkSoft, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span>Essentials vs fun, month by month — your 50/30/20 shape over time.</span>
          <Legend items={[["needs", C.leafDark], ["wants", C.marigold]]} />
        </p>
        <div style={{ height: 220 }}>
          <SeasonsSplit trends={trends} />
        </div>
      </section>
    </div>
  );
}
