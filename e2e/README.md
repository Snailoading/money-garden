# Browser checks (e2e)

These scripts open the **real built app** in a headless browser and use it
like a person would — tap buttons, type amounts, switch tabs, open two tabs,
download and import backups — checking that the screens are wired to the
logic correctly. The app's own unit tests (`npm test` in the project root)
check the logic itself; these check what the unit tests can't see.

They live in their own folder with their own `package.json` on purpose: the
app's dependencies stay small, and the GitHub deploy never installs or runs
them.

## Running

Needs Node 20+ and `python3` on your PATH (the suites serve the build with
`server.py`).

```sh
cd e2e
npm install          # once — installs Playwright here (e2e/node_modules),
                     # like a virtualenv that only this folder uses
npm test             # builds dist/ + dist-single/, runs every suite
node csp.mjs         # or run one suite directly
```

Playwright's browsers live outside the project (on a Mac, in
`~/Library/Caches/ms-playwright`). If they're missing:
`npx playwright install chromium` (add `webkit firefox` for cross-browser runs).

Options (after `npm test --`; the `--` passes them through to the script):

| Option | Effect |
|---|---|
| `--no-build` | reuse the existing builds |
| `--engines=webkit,firefox` | also run the CSP suite in Safari's and Firefox's engines |
| `multi-tab csp` | run only the named suites |

Screenshots are **off** by default — the checks decide pass or fail, and
the project never stores images. To look at the screens, give a run a
folder: `E2E_SHOTS=/some/folder npm test`.

Every suite prints one `PASS` / `FAIL` / `ERROR` line per check and exits
non-zero if any check failed. `run-all.mjs` sums them up and exits non-zero
if anything failed — a suite that crashes, times out (5 minutes) or reports
no checks at all counts as failed.

## The suites

| Suite | Guards | Since |
|---|---|---|
| `data-safety` | the "never lose your data" screens: unreadable save → Recovery (nothing erased, two-tap start fresh that keeps a copy — or refuses); crash → rescue page (also on the very first render); damaged backups refused; two-tap deletes (entries, vines, holdings); "undo the draw first" and exact reversal; the can't-save banner; sample data never replaces a started garden; Replant / Start fresh two-step | v0.17.4–v0.17.5 |
| `multi-tab` | two open tabs follow each other's saves; never echo; drafts kept; damaged data → Recovery; a tab that can't save keeps its own garden | v0.18.1 |
| `midnight` | "today" turns over at midnight (timer, wake-up, once-a-minute net); the Log's date follows; picked dates stay | v0.18.1 |
| `backup-reminder` | the shed's backup line: dates, the 14-day amber reminder, other tabs, restore, start fresh | v0.18.1 |
| `theme-flash` | no wrong-theme flash at startup, frame by frame; title-bar colour; toggle; dusk | v0.18.1–2 |
| `withdrawal-rate` | the FI tip names the user's own withdrawal rate | v0.18.2 |
| `csp` | the security policy: normal use has zero violations; injected scripts and every way to send data out are blocked — hosted and single-file | v0.18.2 |
| `header-pills` | the header's theme / weather / streak pills share one height, top and corner radius; the toggle is square, the streak centered — desktop, phone, narrow phone, both themes; a fresh garden and sample data. On phones (< 480px) the toggle is a 32px square at the end of the month line, centred on it and lined up with the right edge of the Overview's weather and streak cards | v0.18.4, v0.18.6, v0.18.7 |
| `exact-amounts` | money is rounded only when shown, never before adding up: the donut's centre and legend, the pace and projection tooltips keep their cents ($12.50 + $7.50 + $4.50 reads $24.50, not $26.00) | v0.18.5 |
| `seasons-gridlines` | Seasons gridlines sit on round values and every label states where its line is (one straight scale through $0) — sample data, an all-deficit garden, and a five-line axis whose top reads $1.25k | v0.18.5 |
| `gold-text` | every visible gold text (marigold / amber family) on every tab is ≥ 4.5:1 against its real background, day and night; the night garden keeps its exact old colours | v0.18.5 |
| `tap-targets` | no control under 24px on any tab; icon buttons (‹ › ✏️ ✕) are 32×32 squares (header 24, Close search 26) that show as a tile on hover, with their drawn icons centred in the tile (≤ 0.25px at 2× and 3×); a goal's "Delete?" and "Log payment" are 32px tall — without moving the header; every row you tap to edit (ledger, budgets, subscriptions, holdings) is one button, full width and ≥ 44px tall, and its form's buttons are 40px (760, 414, 390, 375 and 320px); no button's text can be selected by a long press (every button on every tab) | v0.18.5 |
| `input-heights` | every input, select and date field each tab shows is 40px tall — including the Overview's Monthly income field (was 31px; 35 on phones) and the ledger search pill with its filter fields — empty garden and sample data, desktop and a touch phone | v0.18.5 |
| `screen-reader` | what a screen reader hears: the tabs are named by their labels alone (emoji hidden), and exactly one — the selected tab — is marked current, after a tap or an in-app jump ("Log one"); the first-visit install pop-up keeps focus inside — the page behind is inert (Tab never reaches it, Chrome's accessibility tree holds only the pop-up) until Got it / Escape gives it back — also when it first appears behind the Recovery screen (Start fresh); every ledger row, its form and its Delete? are named after their own entry ("Edit Rent, −$1,400, Nov 1"), expenses described by their category, no two alike in the sample garden, never a spoken "→" | v0.18.5 |
| `past-month` | browsing a past month, Overview names that month and never says "this month": the donut's centre ("October"), the "Total money out in October" line; a picked slice still shows its category; back to today says "This month" again | v0.18.5 |
| `fresh-garden` | with nothing logged, the weather pill reads "🌱 New garden — Plant your first entry." with no score and no spending talk — also with an income set (and after a reload); the first expense, a no-spend day or sample data brings the real weather back; Start fresh returns to New garden | v0.18.6 |
| `chart-width` | charts are drawn at their real width: at 320 / 390 / 1280px each chart (spending pace, the long view, the four Seasons charts) fills its box exactly, every label renders ≥ 10px, x labels don't touch, y labels sit on round gridlines on one scale, and a hover tooltip swept across the plot stays inside the chart; a 12-month Seasons window names every month on desktop and thins them on phones (newest named, first shown with its year); resizing redraws at the new width, and the entry wipe doesn't replay; on the 1st of a month, when there is no pace line to draw yet, the card says so | v0.18.8, v0.18.15 |
| `tab-bar` | the phone tab bar: every 2px from 320 to 478 (plus 479, 375 and 349, where the layout changes) it's pinned 10px above the bottom edge with all 7 tabs, grid / tight grid / sideways scroll by width, no label spilling out and no sideways page; from 480px up the usual top row is unchanged; the pill follows `aria-current`; the shed and toasts clear the bar; a press lifts the tab (not under Reduce Motion, not where the row would clip it); typing on a touch screen hides the bar, dropdowns and dates don't; Reduce Transparency makes it solid; the 320px row's fades follow its scroll and the selected tab stays in view; keyboard focus keeps a tab's shape; the install pop-up locks the bar; a tab switch from mid-page or a Seasons month opens the new tab at its top; in a browser tab every layer of the bar's shadow ends 2px inside the gap below it and leaves nothing on the screen's bottom row (where iOS Safari cuts pinned things off), day and night; installed, it keeps the long shadow | v0.18.9 |
| `scroll-landings` | where you land after a jump: Overview's "🌸 Spent from goals" opens the Log filtered to draws with the ledger card at the top of the screen and the drawn entry visible (390 touch, 760, 1280), already there on the first frame; a plain tap on Log still opens at its top, unfiltered; restoring a backup, Replant sample data and Start fresh from the shed show the new garden from its top (390 touch, 1280), on the Overview and on another tab (Replant on Garden stays on Garden); tapping the tab you're already on (Overview, and the Log mid-search; 390 touch, 1280) goes back to its top — gliding, or at once under Reduce Motion — keeping the tab and its search | v0.18.11 |
| `ledger-edit` | editing a ledger entry from the keyboard: Enter saves from Amount, Note and Date; on Cancel it cancels, on Income it switches the type, on the Category dropdown it saves nothing; Escape leaves without saving | v0.18.14 |
| `form-enter` | the same rule in the other forms (edit a subscription, an installment plan or a goal; draw from a goal): Enter on Cancel closes the form and changes nothing, on a dropdown it does nothing to the garden, in the amount or on the form's own button it works (a draw is taken exactly once); Enter still sets up the rain barrel | v0.18.14 |
| `ledger-days` | the ledger is in date order, newest first, under a heading per date (Today, Yesterday, "Sun, Dec 20"; with the year in a search across seasons): same-day entries stay newest-logged first, a backdated or re-dated entry joins its own day, the saved order never changes (also during a search across seasons), an open edit form isn't rebuilt when a new day appears, rows no longer repeat the date but their spoken label keeps it, midnight turns Today into Yesterday, Show more continues a day under one heading | v0.18.14 |
| `ledger-tap` | tapping an entry opens its edit form: clear of the tab bar and with the keyboard down on a phone, Amount focused on a laptop; an untouched form gives way to the next entry, a changed one stays and says so; focus then returns to the entry, its neighbour after a delete, or the ledger's title, with no stray ring after a tap; a double-tap does only what one tap does (never "Income" in the form that just opened, never a delete) and a held Enter neither deletes nor reopens (other held keys work as usual); an open form survives paging, and a changed one comes along to another month; rows and form buttons keep their shape at every width from 320 to 1280 | v0.18.14 |
| `no-spend-day` | today's line on top of the ledger ("Today nothing logged yet" + 🌵 No-spend day): one tap grows the streak, invents no entry and removes the line, a quick second tap opens nothing, a double-tap on Close search or Overview's "Log one" (it can appear right there) marks nothing, focus goes to the ledger's title; never in a past month, while searching, or beside an entry dated today; there in an empty month and back at midnight; the Add button is readable with and without an amount, and full width on a phone | v0.18.14 |
| `added-message` | adding an entry always says what was added, its category and its date (Today, Yesterday, "Fri, Nov 27", with the year when it's another), plus the streak on a second line when it grew; the same entry twice pops up twice; a refused amount never says "added"; a phone's keyboard closes so it can't cover the message; each message lasts its full 3.2s and lands in the same status area, so screen readers announce it; the longest one stays on screen, above the tab bar, and never blocks taps beside it, from 320 to 1280px | v0.18.14 |
| `compact-header` | the phone's header: the weather + streak pill on every tab except the Overview (full cards there) and past months ("↩ today" there), no score in it, level with the theme button; it opens the Overview and hands focus to the cards; the header is the same height on every tab; at every width 320–479px the longest month, weather and streak fit on the line, with the short month below 400 and no word below 350; page margins and card padding on every tab at 430, 479, 480 and 1280px, and one 12px gap between all cards on a phone; laptops keep the full cards in the header | v0.18.15 |
| `row-edit` | tapping a subscription, an installment plan, a budget or a holding opens its form: anywhere in the row, keyboard down on a phone (except a budget's single box), first box focused on a laptop; "Log payment" pays once and opens nothing, also when double-tapped; a changed form stays when another row is tapped and says so; budgets and holdings save on Save only, never an empty box; a rename keeps what was watered meanwhile; Delete takes two separate taps; focus lands on the row, its neighbour or the card's title; rows and forms fit at every other width 320–1280px | v0.18.16 |

Each suite serves `dist/` with `server.py` on its own fixed port. The server
answers `/__pid` with its process id, and the suite refuses to run unless
that matches the server it just started — a crashed earlier run can leave an
old server on the port, which once made results lie. `E2E_DIST` /
`E2E_SINGLE` point a suite at a different build (for control runs).

## Writing a new suite

Copy an existing one. Lessons learned the hard way:

- Close the browser in `finally` — an open browser keeps Node alive forever
  after a failed check.
- Use `exact: true` on button names ("Plant sample data" is inside
  "Replant sample data…"; "Save" is inside "Save backup").
- Wait for things (`waitFor`), never a bare `isVisible()` right after an
  action.
- Prove a check can fail: run it against a build without the feature, or
  with the feature broken. A check that can't fail proves nothing.
- Add the suite to `SUITES` in `run-all.mjs` and to the table above.
