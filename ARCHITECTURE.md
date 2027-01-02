# Money Garden — Architecture

*As of v0.4.0. One rule explains most of this document: **all financial logic
lives in `src/engine/` and imports nothing from React or the DOM.** The UI is
leaves on that trunk; the engine could be transplanted into another frontend
(the possible future "Meridian") without change.*

## The layers

```
┌────────────────────────────────────────────────────────────────────────┐
│  UI  (src/ui/ — React, all styling inline off theme.ts + global.css)   │
│                                                                        │
│  main.tsx ─ mounts <ErrorBoundary><MoneyGarden/>, registers the SW     │
│      │     (ErrorBoundary: a render crash shows a rescue screen with a │
│      │     raw-data download instead of a blank page; never writes)    │
│      │                                                                 │
│  App.tsx ─ owns ALL state; every money change is an engine call        │
│      │     (actions.ts, or state.ts for the rest), saved through ONE   │
│      │     path: setStateSafe = save gate + save queue. Also: header   │
│      │     (weather, streak, month ‹ ›), tab router, footer "shed"     │
│      │     (backup, import + confirm card, sample data, 2-step reset), │
│      │     toast                                                       │
│      ▼                                                                 │
│  tabs/       Overview  Log  Budgets  Garden  Orchard  Seasons  Advice  │
│  charts/     SvgPace  SvgDonut  SvgProjection  SvgSeasons (×4)         │
│              ticks.ts (round gridlines + exact labels)                 │
│              layout.ts (label thinning + tooltip placement at real     │
│              px width)  RevealClip (entry wipe that plays once)        │
│  art/        Plant (5 stages)  OrchardTree (freedom tree)              │
│  Recovery.tsx  shown INSTEAD of the garden when the save is unreadable │
│  bits.tsx    Stat  CardTitle  Empty  Field  PlantMini                  │
│              PencilIcon  XIcon (drawn edit/delete icons, centred)      │
│              FormButtons  UnsavedNote (the row edit forms)             │
│  hooks.ts    useReveal (entry anims)  useNearest/svgX (tooltips)       │
│              useChartSize (charts drawn at their real px size)         │
│              useArmed (two-step confirm: arm → Delete? → auto-disarm)  │
│              useRowEditor (tap a row to edit it: focus, guards)        │
│  store.ts    the one shared storage-adapter instance                   │
│  storageNote.ts  the shed's "where your garden lives" line + the       │
│              navigator.storage.persist() request (UI side, not engine) │
│  download.ts downloadText() — backups and rescued raw data             │
└───────────────┬────────────────────────────────────────────────────────┘
                │  plain function calls, plain data back
┌───────────────▼────────────────────────────────────────────────────────┐
│  ENGINE  (src/engine/ — pure TypeScript, no React/DOM, unit-tested)    │
│                                                                        │
│   types.ts ◄──────────── everyone (State shape, CATEGORIES, defaults)  │
│   format.ts ◄─────────── everyone (fmt, dates — LOCAL calendar)        │
│                                                                        │
│   stats.ts    derive(state, now)          → Derived   (the big one)    │
│               deriveMonthView(state, ym)  → MonthView (browse history) │
│               monthAggregates(state, ym)  → shared month core          │
│               (budget basis: goal draws — isDraw — excluded from every │
│               budget number; surfaced separately as `drawn`)           │
│      ├── fire.ts         deriveFire(inv, exp, now) → FIRE/Coast/proj.  │
│      │                    (age derives from birthYear at compute time) │
│      │                    deriveWatering() → the can's journal status  │
│      └── commitments.ts  deriveCommitments(), nextDueDate(), …         │
│   trends.ts   monthRange(), monthlyTrends() → Seasons + nav bounds     │
│   advice.ts   buildAdvice(state, derived) → prioritized Tip[]          │
│   journal.ts  filterTransactions(), matchesFilter(), isFilterActive(), │
│               newestDateFirst(), groupByDate() (the Log's search and   │
│               date headings; sorting is for display, never saved)      │
│   actions.ts  the forward money actions, pure: (state, args, now) →    │
│               { state, events } — logEntry, waterGoal,                 │
│               drawFromGoal, waterHolding, payCommitment, plans…;       │
│               same state back = refused/no-op; impossible numbers      │
│               refused (v0.18.0). The forward half of every linked      │
│               entry; removeTransaction/updateTransaction the reverse   │
│   state.ts    emptyState, sampleState, migrate, serialize, bumpStreak  │
│               (update/removeTransaction exactly reverse the goalId,    │
│               holdingId, and commitmentId linkage side-effects)        │
│               ensureEmergencyGoal enforces the rain-barrel invariant   │
│               in migrate(): one isEmergency goal always exists, first  │
│               in goals[], target 0 = "not set up yet"; deleteGoal      │
│               refuses it, setupEmergencyFund gives it target+opening   │
│               balance once (no transaction — not a monthly flow)       │
│               loadSaved(raw) → fresh | ok | unreadable (never throws;  │
│               only "fresh" may be overwritten)                         │
│               linkedAmountBounds()/canRemoveTransaction(): how far a   │
│               goal-linked entry may move and stay exactly reversible   │
│               isFreshGarden(): nothing entered at all — the only state │
│               one-tap "Plant sample data" may replace (v0.17.5)        │
│   validate.ts findStateProblems() — reports (never repairs) damage     │
│               that would crash the app or corrupt its sums; gates both │
│               loadSaved and parseBackup (depends on types.ts only)     │
│   backup.ts   buildBackup(), parseBackup() → seed-vault envelope       │
│               (imports run through migrate, so barrel-less backups     │
│               gain the barrel on import too; damaged files refused);   │
│               BackupMeta + backupStatus() → the shed's backup line     │
│   storage.ts  createStore() → three-tier adapter (below);              │
│               createSaveQueue() → one write in flight, newest wins;    │
│               store.subscribe() → hear other tabs' saves (read-only)   │
└───────────────┬────────────────────────────────────────────────────────┘
                │  one JSON string, key "money-garden:state-v1"
┌───────────────▼────────────────────────────────────────────────────────┐
│  STORAGE  (per-call fallback; every get/set result reports its tier)   │
│     platform storage (injected host iface, e.g. future native shell)   │
│       → browser localStorage                                           │
│         → in-memory (session only — banner + shed warning + a toast)   │
│  The shed names the tier the garden's OWN last load/save used (since   │
│  v0.17.5); persist() is requested once the garden holds real data.     │
└────────────────────────────────────────────────────────────────────────┘
```

## The two data flows

**Write path** (every user action, since v0.18.0): tab component calls a
handler in `App.tsx` → the handler calls an engine action in `actions.ts`
(`actions.waterGoal(state, id, amount, now)` …), which builds the next
`State` immutably — ids, dates, streak, linked balances — and returns
`{ state, events }` (events are facts like "bloomed", turned into toasts by
the App; the same state back means refused or no-op) → `commit` →
`setStateSafe(next)`, the ONE save path, which:

1. **gates** the change: `findStateProblems(next)` — the same inspector as
   load and import — refuses damage (in practice an impossible number like
   Infinity, which JSON would write as null = $0) before it touches
   anything, and reports acceptance so success toasts wait;
2. sets React state;
3. hands the garden to the **save queue** (`createSaveQueue`): one write in
   flight, the newest pending garden wins, a failed write never wedges it —
   so with an async store an older garden can't overwrite a newer one;
4. notes the change for the backup reminder (`noteGardenChange`, written
   to its own key only when the clock actually starts or stops).

There is exactly one writer; components never touch storage. The rest of the
changes call `state.ts` engine functions directly (they predate `actions.ts`
and were already tested there): entry edits and deletes (`updateTransaction`,
`removeTransaction`), planting/editing/deleting goals and barrel setup
(`insertGoal`, `updateGoal`, `deleteGoal`, `setupEmergencyFund`), commitment
edits (`updateCommitment`), and whole-garden replacements (sample data,
start fresh, the initial empty garden — or a backup already checked by
`parseBackup`). All of them go through the same gate and queue.

**Read path** (every render): `App.tsx` derives everything from `state` in
`useMemo`s — `derive(state)` for "today" (monthly stats, health, FIRE,
commitments), `deriveMonthView(state, viewYm)` when browsing a past month,
`monthRange`/`monthlyTrends` for navigation bounds and Seasons. Tabs receive
plain data (`d`, `view`, callbacks) and render it; `MonthView`'s field names
mirror `Derived`'s so tabs read `view ?? d`.

Those memos also key on **today's date** (since v0.18.1): `useToday()` in
`src/ui/hooks.ts` holds the local `YYYY-MM-DD`, re-checked by a timer at the
next local midnight (`msUntilNextDay` in engine `format.ts`, DST-exact),
whenever the tab is shown or focused (a sleeping phone misses timers), and
once a minute as a safety net. The engine still reads the clock itself; the
date is only a cache key, so a garden left open overnight turns over to the
new day/month without waiting for a save. The header's current month reads
the same `today`, so it never disagrees with the numbers. Form dates that
default to today (the Log's new entry, a new fortnightly vine's anchor) use
`useDateDefault(today)`: they follow the day while still showing the old
default; a different date the user picked is never moved.

On load (since v0.17.4): `store.get(key)` → `loadSaved(raw)` = `JSON.parse`
→ fill missing top-level fields from a fresh state → `migrate()` (fills
missing fields from defaults, **never drops unknown fields**) →
`findStateProblems()`. The verdict decides everything: **fresh** (nothing
saved) initializes an empty garden; **ok** adopts it; **unreadable** shows
`Recovery.tsx` and writes *nothing* — the save stays byte-for-byte intact
until the user downloads it and/or chooses a two-step "Start fresh", which
first copies the raw string to its own timestamped key,
`money-garden:unreadable-save:<ISO time>` (never overwriting an earlier copy). (Before
v0.17.4 a parse failure fell through to "fresh" and overwrote the only copy.)
Backup import runs the same fill → `migrate()` → `findStateProblems()`
sequence and refuses damaged files before the confirm card — one gate for
both doors. The gate's bar is "would crash or corrupt the sums", never
"looks unusual": every shape the app has ever written must pass.

**Other tabs** (since v0.18.1): a second tab of the app holds its own copy
of the garden in memory, so before this a stale background tab's next edit
saved its old garden over everything done elsewhere. Now `App.tsx`
subscribes (`store.subscribe(STORAGE_KEY, …)`, wrapping the browser's
`storage` event, which fires only in the OTHER tabs) and runs each incoming
save through the same `loadSaved` verdict as startup: **ok** → adopt it
with a plain `setState` — a read, never a write, so tabs can't echo saves
at each other (a visible tab also toasts "updated from another tab");
**unreadable** → `Recovery.tsx`, writing nothing; **fresh** (the key was
removed, e.g. from devtools) → keep the garden on screen, and the tab's
next change saves it again. One exception comes first: while this tab's
OWN latest save fell through to memory (quota, privacy mode), its screen
holds the only copy of its recent changes, so nothing is adopted — a toast
says another tab saved and suggests a backup. Half-typed forms keep their
drafts — only the garden they're handed changes. It is last-writer-wins
(no merging); a single person editing one tab at a time never notices.
`subscribe` only hears localStorage: with platform storage present it
ignores local events, and a host without them (no `addEventListener`) gets
a no-op.

**Backup reminder** (since v0.18.1): a second key,
`money-garden:backup-reminder`, holds `BackupMeta` (engine `backup.ts`) —
`lastAt` (last Save backup) and `unsavedSince` (the oldest change no backup
covers). It lives outside the garden on purpose: no schema change, and a
backup file never carries "when was I backed up". `setStateSafe` notes each
accepted change (`noteGardenChange` — starts the clock once; an emptied
garden stops it), Save backup calls `noteBackupSaved`, a confirmed import
`noteBackupRestored` (covered, but not a new backup). Each update is written
only when it changed something, through its own save queue; other tabs adopt
it via `subscribe` (except while that tab's own saves are failing — its
changes exist nowhere else). A start time in the future (device clock was
ahead) restarts the clock. The shed renders `backupStatus` as a passive line
— "No backup saved from this browser yet." / "Last backup: Oct 3." / amber
once the oldest uncovered change is 14 calendar days old. A damaged record
reads as "nothing known".

## Engine module dependencies (arrows = imports)

```
types ◄── format ◄── commitments ◄── stats ◄── trends
  ▲          ▲            ▲            ▲
  │          │            │            └── advice   (also ← commitments, format)
  │          │            └── fire ◄── stats
  │          └── state ◄── backup, actions (also ← format, types)
  ├── validate ◄── state, backup
  └── storage (standalone; host access via globalThis only)
```

No cycles; `types` and `format` are the shared floor. `stats.ts` is the
composition point: it owns the month core and pulls in `fire` + `commitments`
to assemble `Derived`.

## Conventions the code enforces (see CLAUDE.md for the full list)

- **Dates** are `YYYY-MM-DD` strings on the **local** calendar; month
  membership is a string-prefix match. Date-dependent functions take an
  injected `now` (tests pin the calendar; UI passes the real clock).
- **Money math ships with tests** — every engine module has a colocated
  `*.test.ts` (Vitest, plain Node, no jsdom).
- **Every money change is an engine function** — the forward actions in
  `actions.ts` (since v0.18.0) and the rest in `state.ts`. Each action that
  creates a journal entry has a reversibility test: deleting that entry
  restores every balance exactly (only the streak stays — it records that you
  tended the garden). The App calls them and turns their results into
  toasts; it never builds a garden itself.
- **Persistence compatibility**: the key `money-garden:state-v1` and
  `migrate()` are load-bearing; schema changes must keep old localStorage
  data *and* old backup files importable.
- **Charts are hand-rolled SVG** (no libraries): `useReveal` drives CSS-only
  entry animations, `svgX`/`useNearest` map pointers through the SVG's own
  CTM for tooltips, and a global `prefers-reduced-motion` rule stops all
  motion.

## Theming (since v0.6.0)

The palette is CSS variables in `global.css` (`:root` = day,
`[data-theme="night"]` = night); the typed `C` object in `theme.ts` serves
them to components as `var(--x)` strings, so a theme switch is one attribute
flip on `<html>`. A boot script in `index.html` stamps the theme *before
first paint* (direct localStorage read — the documented exception to the
adapter rule); `App.tsx` owns the ☀️/🌙/🌗 mode (persisted under
`money-garden:theme` via the adapter) and re-resolves auto mode (clock-based,
day 7am–7pm) on a timer. App leaves the boot script's stamp alone until the
saved mode has loaded (since v0.18.1) — applying its "auto" placeholder
first briefly flipped a 🌙 night user to day (or a ☀️ day user to night)
on every launch. SVG colors go through `style=`, never presentation
attributes, because the latter don't resolve `var()`.

Cold starts paint a static splash (since v0.14.4): inline `<style>` + inlined
icon SVG in `index.html`, so it renders from raw HTML before the bundle
arrives, themed by the same boot script. An `App.tsx` mount effect removes it;
the in-app "Preparing your garden…" state covers the storage load after that.

## Tab bar (since v0.18.9)

One `<nav>` inside `<header>`, restyled by width in `global.css`: from 480px
up it's the row under the header; below that, a frosted bar fixed to the
bottom of the screen (grid of 7, a tighter grid under 375px, a sideways
scroller under 350px). It stays inside `<header>` so the install pop-up's
`inert` covers it. Selection is read from `aria-current`, so the pill can't
disagree with what a screen reader announces. `--tabbar-space` (set only
below 480px) is the bar's footprint; `App.tsx` adds it to main's bottom
padding and the toast's offset. Its drop shadow is `--tabbar-float`: short
layers that fade out inside the 10px gap in a browser tab (iOS Safari cuts
pinned things off at the page area's bottom edge, which turned a longer
shadow into a hard line), the long original shadow when installed
(`display-mode: standalone`). Hiding the bar while typing is pure CSS
(`body:has(...)`, touch screens only). `App.tsx` has two tab-change layout
effects: every switch scrolls the page to the top, and where the row
overflows the selected tab is centred in it. Tapping the tab you're already
on scrolls to the top too (`tapTab`; it glides, or jumps under Reduce
Motion). Two landings aim elsewhere (since v0.18.11): the Log, opened with
the draws preset, scrolls its ledger card into view in a *passive* effect —
a parent's layout effects run after its children's, so a layout effect in
the Log would be undone by App's scroll to the top; and the shed's
garden-replacing buttons call `showFromTop`, because the tab often doesn't
change. `e2e/scroll-landings.mjs` covers all three. Readability of the labels over
anything behind the glass is proven in `theme.test.ts` (worst case black or
white), and `e2e/tab-bar.mjs` checks the paint really uses those variables.

## Phone header and spacing (since v0.18.15)

`App.tsx` builds the weather and streak cards once (`weatherCards`) and places
them by width: in the header from 480px up, at the top of the Overview's page
below that. On phones every other tab shows `weatherPill` at the end of the
month line instead, a button to the Overview. It isn't rendered on a past
month, where "↩ today" needs the room. Two more breakpoints keep the line from
wrapping: a short month below 400px, no weather word below 350px. The pill
disappears when it's tapped, so an effect moves keyboard focus to the cards.

Page margins, card padding and the gaps between cards are CSS variables in
`global.css` (`--page-x`, `--card-pad`, `--card-gap`, `--hero-pad`), smaller
below 480px. Use them for a new card instead of a number. `e2e/compact-header.mjs`
checks both.

## Tap a row to edit it (ledger since v0.18.14, the rest since v0.18.16)

Ledger entries, subscriptions and installments, budget plots and holdings are
all rows you tap; the row is then swapped for its edit form, inside the same
list. `useRowEditor` (hooks.ts) holds what that swap needs, one per list, so
two lists on a tab (Budgets) can each have a form open. The boxes themselves
stay in the tab component, which hands the hook their text as one string:

- **Focus.** Swapping a row for a form drops keyboard focus to the page, so
  an effect (code React runs after `editingId` changes) puts it back: into the form when it opens (the
  form itself on touch, so no keyboard; its first box with a mouse, or
  always for a budget, which has just one), and to `focusNext` when it closes
  (the same row, its neighbour after a delete, or the card's title).
- **Unsaved changes.** `draft` is compared with `openedWith`. A changed form
  isn't replaced when another row is tapped. In the ledger it also stays when
  its month or search leaves the screen (`strayEdit`, Log.tsx). Switching to another tab
  still discards it.
- **Double-taps.** Everything here moves things under your finger, so
  `changedAt` notes when that happened, and `ignoreStrayClick` drops clicks
  within 0.4s of it, plus any click the browser itself counts as a repeat.
  "Log payment" counts as such a change, so a double-tap pays once. e2e
  scripts must pause about as long between taps.

A subscription's row holds a second button, Log payment, and a button can't
hold another. So its row button is an empty one that fills the row underneath
(`.mg-vine-open`), and the text on top lets taps through.

A holding's form saves only what was changed: watering that tree while its
form is open raises its value, and a rename mustn't put the old one back.

`e2e/ledger-tap.mjs`, `ledger-edit`, `ledger-days`, `no-spend-day` and
`row-edit` cover this; `isEnterInBox` (bits.tsx) is the "Enter saves" rule that every edit
form shares.

Messages (toasts) are a new box each time inside one lasting
`role="status"` div in `App.tsx`, so screen readers can announce every one. The
"added" message carries the streak too, because a second toast would replace
the first.

## Build targets (both from the same source)

| Target | Command | Output |
|---|---|---|
| Hosted PWA | `npm run build` | `dist/` — hashed assets + `manifest.webmanifest` + `sw.js` (generated at build time by an inline Vite plugin with the precache list baked in; cache-first assets, network-first navigations with a ~2s timeout falling back to the precached shell) |
| Single file | `npm run build:single` | `dist-single/money-garden.html` — everything inlined (JS, CSS, fonts as data URIs), PWA tags stripped, `__SINGLE_FILE__` define skips SW registration; runs from `file://` |

Fonts (Fraunces + DM Sans, variable woff2) are self-hosted in
`src/assets/fonts/` — the app makes **zero** network requests at runtime.

**Content Security Policy** (since v0.18.2, `tooling/csp.ts`): both builds
ship a `<meta http-equiv="Content-Security-Policy">`, injected into the
FINAL html by `cspPlugin` (last plugin, `generateBundle`, build only — the
dev server's live reload needs what the policy forbids). It closes
everything (`default-src 'none'`) and reopens only what the app uses;
`connect-src 'none'` makes "zero network requests" browser-enforced:
nothing can be fetched, beaconed or loaded from elsewhere, and no injected
script can run. (No CSP can stop navigating the page itself away — only
code already allowed to run could try.) Inline
scripts are allowed by sha256 hash, computed from the exact final text —
the boot script (both builds) and the inlined bundle (single file) — so
editing the boot script never needs a hand-pasted hash (line endings are
normalized first, as the browser does, so a CRLF checkout hashes the same).
Styles allow `'unsafe-inline'` for the inline `<style>` blocks (the splash;
the single file's stylesheet) — React's `style={…}` props go through the
DOM style API, which CSP doesn't govern; scripts never get
`'unsafe-inline'`, and there is no `'unsafe-eval'`. The hosted policy adds
`'self'` for the bundle, fonts, manifest and service worker; the single
file (no real origin on `file://`) uses only hashes and `data:`. The
service-worker cache version folds in `tooling/csp.ts` so a policy-only
change still reaches installed copies. Adding a network call, an external
font, or an inline `onclick=` means changing this policy on purpose.

## Hosting

`base: "./"` (vite.config.ts) emits relative asset paths, so the hosted
build works from any subpath — verified serving `dist/` under `/money-garden/`.
Never hand-write a root-absolute asset path (`src="/x.png"`); use relative or
`import`, or it breaks off-root.

- **Current: GitHub Pages** via `.github/workflows/deploy.yml` — tests, builds
  `dist/`, deploys on push to `main`. Free for the public repo; served at
  `https://snailoading.github.io/money-garden/`. (One-time: Settings → Pages →
  Source → GitHub Actions.)
- **Alternative: Cloudflare Pages** — point it at the repo (build `npm run
  build`, output `dist`); no workflow needed. Root URL, unlimited bandwidth,
  per-branch previews, and custom response headers via a `_headers` file,
  which GitHub Pages can't do. The CSP itself already ships as a meta tag
  (above); headers would add only what a meta tag can't express. Starter
  `_headers`:

  ```
  /*
    Content-Security-Policy: frame-ancestors 'none'
    Referrer-Policy: no-referrer
    X-Content-Type-Options: nosniff
  ```

  `frame-ancestors` (no embedding in other sites' frames) is ignored in a
  meta tag. Every policy a page receives is enforced, so this header adds
  to the meta policy rather than loosening it — keep it to directives the
  meta can't carry. The `_headers` file is inert on GitHub Pages, so it can
  be added any time.

## Where things would grow next

- **Meridian** (second frontend): consume `src/engine/` as-is; nothing in it
  knows about the garden metaphor except advice copy.
- **Debt tracking / net worth** (roadmap 6, 9): new engine modules beside
  `fire.ts`; `advice.ts` gains rules; schema change → extend `migrate()` and
  bump the backup `SCHEMA_VERSION` only if the envelope itself changes.
- **Native (Expo)**: implement the `PlatformStorage` interface in
  `storage.ts` — the adapter's first tier exists exactly for this. Its async
  writes are already sequenced by `createSaveQueue` (v0.18.0), so an older
  garden can never land after a newer one.
