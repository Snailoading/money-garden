/*
 * Small shared UI pieces: Stat, CardTitle, Empty, Field, PlantMini, PencilIcon, XIcon,
 * UnsavedNote and FormButtons — and isEnterInBox, the edit forms' "Enter saves" rule.
 */
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { C } from "./theme";
import { Plant } from "./art/Plant";

/**
 * The edit pencil on ✏️ buttons — a drawn icon, not the emoji: emoji art
 * differs per device, and Apple's sits ~2px left and low in its box, which a
 * visible hover tile exposes. Strokes in the button's own text colour
 * (`currentColor`), like the ✕ beside it, and matches it (measured): a 16px
 * box like XIcon (even, so it lands on whole pixels in a 32px square), a
 * 27-unit viewBox so its ink is ~11.5px like the ✕'s 11 (a diagonal reads
 * smaller than a cross of the same box), stroke scaled ×27/24 to the ✕'s
 * thickness, and the origin at (−1.5, −2.5) to centre the rendered ink
 * (within 0.15px). Hidden from screen readers: the button's own label says
 * "Edit …".
 */
export function PencilIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-1.5 -2.5 27 27" aria-hidden
      style={{ display: "block", fill: "none", stroke: "currentColor", strokeWidth: 2.475, strokeLinecap: "round", strokeLinejoin: "round" }}>
      <path d="M16.5 3.5a2.4 2.4 0 0 1 3.4 3.4L8 18.8l-4.5 1.2 1.2-4.5z" />
      <path d="M14.5 5.5l3.4 3.4" />
    </svg>
  );
}

/**
 * The ✕ on remove/close buttons — drawn for the same reason as the pencil:
 * the ✕ character isn't in DM Sans, so each device substitutes its own font's
 * (Apple's sat ~0.9px high). Same stroke as PencilIcon so the pair matches;
 * 16px (even) so it lands on whole pixels in a 32px square, and ~11px of ink
 * like the old character.
 */
export function XIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden
      style={{ display: "block", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" }}>
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  );
}

export function Stat({ label, value, color, sub }: { label: string; value: string; color: string; sub?: string | null }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 14, borderBottom: `1px dashed ${C.border}`, paddingBottom: 6 }}>
      <span style={{ fontSize: 13, color: C.inkSoft }}>{label}</span>
      <span style={{ textAlign: "right" }}>
        <b className="mg-num" style={{ color, fontSize: 16 }}>{value}</b>
        {sub && <div style={{ fontSize: 11, color: C.inkSoft }}>{sub}</div>}
      </span>
    </div>
  );
}

/** `tabIndex={-1}` lets code move keyboard focus to the title (Tab still skips it). */
export function CardTitle({ children, style, tabIndex }: { children: ReactNode; style?: CSSProperties; tabIndex?: number }) {
  return <h2 tabIndex={tabIndex} style={{ fontFamily: "'Fraunces', serif", fontWeight: 700, fontSize: 20, margin: "0 0 10px", ...style }}>{children}</h2>;
}

export function Empty({ text, cta, onClick }: { text: string; cta?: string; onClick?: () => void }) {
  return (
    <div style={{ padding: "26px 10px", textAlign: "center", color: C.inkSoft, fontSize: 14 }}>
      <div style={{ marginBottom: 10 }}>{text}</div>
      {cta && (
        <button className="mg-btn" onClick={onClick} style={{ background: C.ink, color: C.inkContrast, border: "none", borderRadius: 10, padding: "8px 16px", fontWeight: 700, cursor: "pointer" }}>
          {cta}
        </button>
      )}
    </div>
  );
}

export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <label style={{ display: "grid", gap: 5, fontSize: 12, fontWeight: 700, color: C.inkSoft }}>
      {label}
      {children}
    </label>
  );
}

/** Shown in an open edit form when another row was tapped over its unsaved changes. */
export function UnsavedNote({ what }: { what: string }) {
  return (
    <div role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: C.tomatoText }}>
      This {what} has unsaved changes. Save or cancel them first.
    </div>
  );
}

/** Save / Cancel / Delete in an edit form: as tall as its boxes (40px). */
const formButton: CSSProperties = {
  height: 40, padding: "0 11px", borderRadius: 10, fontWeight: 700, fontSize: 13, cursor: "pointer",
  // Three parts, not `border: …`: callers override just the colour, and React
  // warns when a shorthand and one of its parts are mixed.
  borderWidth: 1.5, borderStyle: "solid", borderColor: C.border, background: "transparent",
};

/**
 * The bottom row of a row's edit form (useRowEditor). Leave out `onDelete`
 * for something that can't be deleted, like a budget. `sure` = Delete was
 * tapped once, so the next tap deletes; `name` is what a screen reader hears
 * after "Delete".
 */
export function FormButtons({ canSave, onSave, onCancel, onDelete, sure = false, name }: {
  canSave: boolean; onSave: () => void; onCancel: () => void; onDelete?: () => void; sure?: boolean; name?: string;
}) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      <button className="mg-btn" onClick={onSave} disabled={!canSave}
        style={{ ...formButton, background: canSave ? C.leafDark : "transparent", color: canSave ? C.inkContrast : C.inkSoft, borderColor: canSave ? "transparent" : C.border, cursor: canSave ? "pointer" : "not-allowed" }}>
        Save
      </button>
      <button className="mg-btn" onClick={onCancel} style={{ ...formButton, color: C.inkSoft }}>
        Cancel
      </button>
      {/* Delete sits at the far end, away from Save. One button for both
          steps, so keyboard focus stays put. (A double-tap or held Enter
          isn't a second step: useRowEditor's listProps.) */}
      {onDelete && (
        <button className="mg-btn" onClick={onDelete} aria-label={`${sure ? "Really delete" : "Delete"} ${name}`}
          style={{ ...formButton, marginLeft: "auto", ...(sure ? { background: C.tomatoText, borderColor: "transparent", color: C.inkContrast } : { color: C.tomatoText }) }}>
          {sure ? "Delete?" : "Delete"}
        </button>
      )}
    </div>
  );
}

export function PlantMini({ progress, bloom }: { progress: number; bloom: string }) {
  return <Plant progress={progress} bloom={bloom} size={100} celebrate={progress >= 1} />;
}

/**
 * Was this key press Enter in a box you type in? The edit forms save on
 * exactly that. They listen on the whole form, and key presses bubble up to
 * it from everything inside, buttons too — so a plain "Enter saves" also
 * saved when you pressed Enter on Cancel. On a button Enter should press the
 * button; on a dropdown it's the dropdown's own. (`instanceof` = Python's
 * isinstance; a <select> or <button> isn't an HTMLInputElement.)
 */
export function isEnterInBox(e: KeyboardEvent): boolean {
  return e.key === "Enter" && e.target instanceof HTMLInputElement;
}
