# Changelog

## 0.18.16 — 2027-01-03 · *One gentle tap* 🧺

### Changed

- **Tap a subscription, installment, budget or holding to edit it**, the
  same way as a ledger entry. The ✏️, ✕ and number boxes are gone from the
  rows, so they're easier to read and shorter on a phone. Delete sits at
  the far end of the form and still asks twice.
- **Budgets and holdings now save when you tap Save**, not with every key
  you press. An empty box can't be saved, so clearing one no longer turns
  the amount into $0 on the way to a new one.
- "Log payment" stays one tap on every running subscription and plan.

### Added

- **Holdings can be renamed.** Entries you logged before keep the old name.

### Fixed

- Double-tapping "Log payment" no longer logs the payment twice.

## 0.18.15 — 2027-01-01 · *Clear the path* 🌤️

### Changed

- **A smaller header on phones.** The weather and streak cards took up the
  top of every tab. They now live on the Overview, and the other tabs show
  them as a small pill beside the month: "🌤️ Fair 🔥 3". Tap it to open the
  Overview. Each of those tabs starts 70px higher.
- **Slimmer margins on phones**, around the page and inside the cards, so
  more fits on each line.
- On narrower phones the month is shortened to "DEC 2026", and on the
  narrowest the pill shows only the weather's picture. Laptops look the
  same as before.

### Fixed

- **No more blank chart on the 1st of a month.** Spending pace needs two
  days to draw a line, so on day one it left an empty space. Now it says
  "Your pace line starts tomorrow."

## 0.18.14 — 2026-12-26 · *Tend in place* 🌱

### Changed

- **Tap a ledger entry to edit or delete it.** The ✏️ and ✕ on every row
  are gone, so a row is just the entry: name, category, amount. Tapping it
  opens the form right there. Delete sits at the far end of that form and
  still asks twice.
- **The ledger reads by date.** Entries sit under Today, Yesterday, or
  "Sun, Dec 20", newest first. A receipt you log late joins its own day
  instead of landing on top of today's. Only the view is sorted; your
  saved entries stay as they were.
- **The no-spend day moved into the ledger.** While nothing is logged
  today, its first line says so, with a 🌵 No-spend day button beside it.
- **A shorter form for adding entries.** Its heading is gone, the Add
  button fills the width on a phone, and you can read it before you've
  typed an amount.

### Added

- **Every entry you add is confirmed** with its amount, category and
  date, so you can tell where a late one went. When your streak grows,
  that's in the same message. On a phone, the keyboard closes so it can't
  cover the message.

### Fixed

- **Enter on Cancel no longer saves.** In the edit forms for entries,
  subscriptions, installments and goals, pressing Enter on Cancel saved
  the changes. In "Draw from this goal" it took the money out. Enter now
  counts only in a box you type in, or on the button itself.
- **Half-finished edits are kept.** Tapping another entry's pencil used to
  throw away what you had typed. Now the open form stays and asks you to
  save or cancel first. It also stays when you browse to another month or
  search. Switching to another tab, like Budgets, still discards it.
- **Double-taps in the ledger do what one tap does.** The second tap can't
  land on something that has just appeared under your finger.
- **Pop-up messages appear in the centre.** They slid in from the right
  and jumped, and used only half of a phone's width.

## 0.18.13 — 2026-11-24 · *Plain words* 🏷️

### Changed

- **"Sent to goals" is now "Saved"** on the Overview and in the Seasons
  chart's legend. That figure has always counted everything you put
  aside, Orchard watering included, so an index-fund top-up appeared under
  "Sent to goals". The Overview now reads Earned / Spent / Saved, and the
  chart's legend matches what its tooltip already said. The Log's filter
  keeps "💧 Sent to goals" for the goal-only entries.

## 0.18.12 — 2026-11-23 · *Soft edges* 🌫️

### Fixed

- **No more hard line under the tab bar in Safari.** On a phone, in a
  Safari tab, the bar's shadow ended in a straight grey edge just above
  the address bar, because Safari cuts off anything pinned to the screen
  there. In a browser tab the bar now floats on a shorter, layered shadow
  (a crisp edge, a soft drop and a faint halo) that fades out before that
  point. The installed app keeps the long shadow it had, since nothing
  cuts it there.

## 0.18.11 — 2026-11-23 · *Garden paths* 🪨

### Fixed

- **"Spent from goals" takes you straight to the list.** Tapping it on
  the Overview opened the Log filtered to goal draws, but at the entry
  form, so on a phone the entries themselves were out of sight below.
  It now lands on the ledger, filter and entries in view.
- **A replaced garden shows from the top.** Restoring a backup, Replant
  sample data and Start fresh all live at the bottom of the page, and
  afterwards you stayed down there looking at the footer of a garden you
  couldn't see. Now you're back at the top of it.

### Changed

- **Tap the tab you're on to go back to its top,** the way iPhone apps
  do: handy deep in the Log. It glides up (or jumps, with Reduce Motion
  on) and leaves everything else as it was, your search included.

## 0.18.10 — 2026-11-17 · *Light touch* 🪶

### Fixed

- **Holding a button no longer selects its text.** On an iPhone, a long
  press on a tab, "Plant it", "Add expense" or any other button
  highlighted its label and emoji as if you meant to copy them. Buttons
  now just stay buttons; everything else you might want to copy still
  can be.

## 0.18.9 — 2026-11-10 · *Close at hand* 🪴

### Changed

- **On phones, the tabs now float at the bottom of the screen** in a
  frosted-glass bar, so they stay under your thumb wherever you've
  scrolled. They used to wrap onto three or four rows in the header and
  disappear as soon as you scrolled, so the first card now starts much
  higher up. The selected tab sits in a soft pill, and a pressed tab
  lifts just past the bar. All seven tabs fit on most phones; on the
  smallest, the bar scrolls sideways. Laptops and wider screens keep the
  row of tabs they've always had.
- **The bar steps aside while you type,** so it can't sit over the form
  or the keyboard, and comes back when you're done. Dropdowns and dates
  leave it where it is.
- **It stays readable.** Labels hold up over anything that scrolls
  behind the glass. With Reduce Motion nothing lifts, and where the
  browser honours Reduce Transparency (Chrome does; iPhone Safari
  doesn't yet) the bar turns solid.

### Fixed

- **A new tab opens at its top,** wherever you switched from. Switching
  tabs used to keep your place on the page, so you could land halfway
  down the new one; even "Log one" opened the Log past its form.

## 0.18.8 — 2026-11-08 · *Room to grow* 📏

### Fixed

- **Charts fill their space and are easy to read on phones.** Spending
  pace, the long view and the four Seasons charts were drawn at one
  fixed size and shrunk to fit. On a phone their numbers came out tiny,
  and on a wide screen the long view stopped well short of its card's
  edge. They're now drawn at the size of the card, so every label is
  readable and the chart reaches the edges. Where a phone has no room
  for every day or month, the names thin out: the newest month is
  always named, and the first one shown carries its year. Every month
  is still there when you hover or tap. Tooltips always stay inside
  the chart. Nothing else on the page moved.
- **Spending pace and the long view have round gridlines,** like
  Seasons got in 0.18.5: $500, $1k, $1.5k… and $500k, $1M, $1.5M…
  instead of odd ones like $632k, each labelled with its exact amount.
  The long view's "band" and "Freedom" labels stay readable where a
  line runs behind them.

## 0.18.7 — 2026-11-06 · *A tidier gate* ☀️

### Fixed

- **On phones, the day/night switch has moved to the top line,** next to
  the month. Beside the weather it stretched into a tall pill whenever
  the forecast wrapped onto two lines. Now it's a small square at the end
  of the month line, and the weather and streak share the row below — so
  on narrow phones that row is shorter and the page starts a little
  higher. Laptops and wider screens look exactly as before.

## 0.18.6 — 2026-11-05 · *Fresh soil, fair skies* 🌱

### Fixed

- **A brand-new garden no longer gets a gloomy forecast.** Before
  anything was logged, the weather read "☁️ Overcast · 55/100 —
  Spending is creeping up", though there was no spending to judge — even
  with just your income or budgets set. Until something is logged it now
  reads "🌱 New garden — Plant your first entry." The real weather and
  score arrive with your first entry or no-spend day (or the sample
  data).

## 0.18.5 — 2026-11-04 · *Labelled seed packets* 🏷️

### Fixed

- **Chart amounts add up to the cent.** The donut rounded each category
  to whole dollars before adding them up, so a $12.50 expense read
  "$13.00" in the donut right beside Spent $12.50. The spending-pace and
  Orchard long-view tooltips did the same. These charts now keep the
  exact amounts and round only when they show them.
- **Seasons gridlines sit on round numbers, and say exactly where they
  are.** The lines were drawn at thirds of the tallest bar and labelled
  to the nearest thousand, so a line at $1,630 read "$2k", and $2k, $3k
  and $5k looked evenly spaced. They now step by round amounts ($500,
  $1k, $2.5k…) and each label states its line's exact value.
- **Gold writing is easy to read by day.** "Sent to goals", the savings
  amounts in the Log and the gold labels (like the "↩ today" pill) were
  too faint to read comfortably on white. By day they're now a deeper
  gold; the night garden keeps its exact colours.
- **Small buttons are easier to tap, and their icons sit dead centre.**
  The month arrows, every ✏️ edit and ✕ delete, the search's close and
  the install tip's close were tiny tap targets. They're now comfortable
  squares that show a soft tile when you hover or press them. The pencil
  and cross are now drawn icons, centred in their squares — the old
  emoji sat a little off-centre and varied by phone. Every "Delete?" and "Log
  payment" button is the same height, too. Nothing on the page moved to
  make room.
- **The Monthly income box is the same height as every other box.** It
  stood a little shorter than the rest.
- **Browsing a past month, the Overview names that month.** The donut's
  centre still said "This month" over October's spending, and so did
  "Total money out this month". Both now name the month you're looking
  at ("October", "Total money out in October").

### Added

- **Friendlier for screen readers** (VoiceOver, TalkBack):
  - The tabs say which one you're on ("Overview, current page"), and
    their emoji are no longer read aloud ("sun behind small cloud").
  - The first-visit "Take the garden with you" pop-up keeps your place
    inside it — Tab and screen-reader reading no longer wander to the
    page behind until you close it.
  - Each entry's edit and delete buttons in the Log say which entry
    they're for ("Edit Rent, −$1,400, Nov 1"), not just "Edit entry".

### Changed

- Behind the scenes: new automatic browser checks for each fix above —
  exact amounts, Seasons gridlines, gold contrast in both themes, tap
  sizes and icon centring, every input's height, what a screen reader
  hears, and past-month wording.

## 0.18.4 — 2026-10-29 · *Even fence posts* 🪵

### Fixed

- **The header's three pills — the day/night toggle, the weather, and your
  streak — now stand the same height,** with matching rounded corners.
  Before, each was only as tall as its own contents, so they sat at three
  different heights. On wider screens the day/night toggle is a neat
  square, too.

## 0.18.3 — 2026-10-26 · *Steady shed doors* 🚪

### Fixed

- **"Start fresh…" and "Replant sample data…" always give you their full
  four seconds to confirm.** Tapping quickly between the two could make the
  second tap's confirm button vanish early — sometimes after only a second
  or so. Nothing could be erased by mistake — a confirm tap just armed it
  again — but the window was shorter than it should be.

### Changed

- Behind the scenes: the automatic browser checks — the garden's safety
  screens (recovery, the rescue page, two-tap deletes, refusing damaged
  backups) plus open tabs, midnight and the content policy — now live with
  the project, so they can be rerun before any change.

## 0.18.2 — 2026-10-19 · *A locked garden gate* 🔒

### Added

- **The browser itself now guards your data.** Money Garden has always
  kept your numbers on your device; now the page tells the browser so, in
  a rule it enforces (a "Content Security Policy"): the app may load only
  its own files, may not send anything to any server (not even the one
  it's hosted on), and only its own scripts may run. Even if something
  tried to slip code into the page, the browser would refuse to run it
  (add-ons you install yourself are the one thing no page can police),
  and nothing could be fetched, beaconed or loaded from elsewhere.
  Nothing looks different; checked in Chrome's, Safari's and Firefox's
  engines, in the hosted app and the single-file version.

### Fixed

- **The "tree can feed you now" tip names your own withdrawal rate.** It
  always said "By the 4% rule of thumb", even if you'd chosen 3% or 5%,
  and suggested a more cautious 3–3.5% even to someone already there. It
  now uses your rate (the one that sized your freedom number), and a rate
  already at or below 3.5% is told it's on the cautious side.
- **No flash of the wrong colours at startup, in more cases.** If your
  browser blocks site data, or a saved setting was garbled, the garden
  could open in day colours and flip to night a moment later. And the
  title bar or toolbar colour started day-green even for night gardens.
  All of these now open in the right colours from the first frame.

### Changed

- **Screens draw money amounts faster.** The formatter behind every
  dollar figure is now built once and reused — many times quicker per
  amount (about 55× in our tests), with output identical to the cent.
- **The guide is up to date**, covering everything since v0.15: the
  "Left unplanted" chart, fortnightly vines, date search across seasons,
  and a new "Safety nets" section on how the garden guards against
  accidents.
- Behind the scenes: build tools updated (security fixes; the app
  itself had none to fix), the deploy pipeline's GitHub Actions pinned to
  exact versions, and stricter tests around payment windows,
  freedom-number timing, streaks and advice wording.

## 0.18.1 — 2026-10-17 · *Every tab, every morning* 🌅

### Fixed

- **Two open tabs no longer undo each other.** A garden left open in a
  second tab (or window) kept its own old copy, so its next change saved
  that old copy over everything you'd done elsewhere. Now every open tab
  follows the latest save the moment it happens — a visible tab says
  "Garden updated from another tab" — and anything half-typed in a form
  stays put. If a tab can't save at all (storage full), it keeps its own
  garden rather than swap out changes that exist only on its screen.
- **The garden turns over at midnight.** Left open overnight, it used to
  stay on yesterday — the month in the header, the daily pace, due dates,
  the Seasons charts — until you changed something. Worse, the Log's date
  stayed on yesterday too, so the morning's first coffee was logged on the
  wrong day (and, on the 1st, in the wrong month). Now it all moves to the
  new day at midnight, or the moment the app wakes up. A different date
  you picked yourself (say, backdating a receipt) stays put.
- **No more flash of the wrong garden at startup.** If you'd chosen 🌙
  night and opened the app during the day (or ☀️ day at night), the
  garden blinked to the other colours for an instant before settling.
  It now opens in your colours from the first frame.

### Added

- **The shed keeps track of your backups.** It shows when you last saved
  one — "Last backup: Oct 3." (or, until you do, "No backup saved from
  this browser yet.") — and once a change has gone two weeks without a
  backup, that line turns amber: "Your garden has changes from 16 days ago
  that aren't in a backup yet." Nothing pops up or gets in the way; it
  just makes sure you'd notice. The two weeks count from your first change
  after updating. Restoring a backup counts as covered, starting fresh
  clears it.

## 0.18.0 — 2026-10-17 · *Steady hands* 🤲

### Fixed

- **Impossible numbers can't sneak into your garden anymore.** A number too
  big for the app to hold — typed in a browser that allows it, or two huge
  waterings added together — used to be saved as nothing, so it quietly
  became $0 the next time you opened the app. Now the change is refused on
  the spot with a short note: "That number is out of range — nothing was
  changed." This covers every box that takes money: entries and their
  edits, goals and the rain barrel, the orchard, vines and the trellis,
  plots and income.
- **A refused change never claims success.** Notes like "Entry updated" or
  "Rain barrel set up" now appear only once the change has been accepted.

### Changed

- **Every action that moves money now lives in the garden's tested core**,
  right beside the steps that undo it — so each one is proven to reverse
  exactly when you delete its entry. The app looks and behaves the same;
  this is groundwork that keeps the numbers trustworthy as new features
  arrive.
- **Saves happen one at a time, newest first.** Today's browser storage
  already works this way; the future phone app's storage won't, and this
  makes sure an older garden can never overwrite a newer one there (with
  that slower storage, quick bursts of typing will also skip saving the
  in-between versions).

## 0.17.5 — 2026-10-16 · *Two taps, and honest soil* 🧺

### Fixed

- **Subscriptions, installments, and orchard holdings no longer delete on
  a single tap.** The ✕ now arms a red **Delete?** (it quietly disarms
  after a few seconds), the same two-step the ledger and goal beds already
  had — one stray tap can't fell a $14k tree anymore.
- **"Plant sample data" can no longer wipe a garden you've started
  setting up.** The one-tap button appeared whenever the garden had no
  entries and no goals — even if you'd already set your income, budgets,
  subscriptions, holdings, or growing conditions. It now appears only for
  a truly untouched garden; anyone with anything entered gets the shed's
  two-step **Replant sample data…** instead.
- **The shed now says where your garden is actually saved** — in this
  browser on this device — instead of always claiming it "saves
  automatically". If this browser can't save at all (site data blocked,
  or storage full), a red banner says so right away: your changes last
  only until the tab closes, so save a backup.

### Added

- **The garden asks your browser to keep its data safe** from automatic
  cleanup when space runs low — but only once your garden has something in
  it, sample data included (Firefox shows a permission prompt for this, and
  a first-time visitor shouldn't meet one). If the browser agrees, the shed
  says so; otherwise it reminds you to keep a backup.

## 0.17.4 — 2026-10-15 · *A sturdier gate* 🛡️

### Fixed

- **An unreadable save is never erased anymore.** If the garden saved on
  this device couldn't be read when the app opened, the app used to replace
  it with an empty garden on the spot — destroying the only copy. Now it
  leaves the data exactly as it is and shows a recovery screen that says
  what went wrong, offers a download of the saved data, and only starts
  fresh if you choose to (two taps — and a copy is tucked away first).
- **Damaged backup files are refused before anything is replaced.** Import
  used to check only a file's outline, so an entry with a missing date, an
  empty slot, or an amount written as text could slip through, get saved,
  and leave the app blank on every load. Each entry is now checked first,
  and the message names the problem ("transaction #3 has no date"). Real
  backups — including ones from older versions — import exactly as before.
- **If the page ever does crash while drawing, you get a rescue screen**
  with Reload and "Download your saved data" buttons, instead of a blank
  page.
- **No more phantom goal balances.** Deleting a goal watering whose money
  had since been drawn (or shrinking it below that) silently clamped the
  goal at $0 — and undoing the draw afterwards left money in the goal that
  was never there. The Log now explains "Partly drawn — undo the draw
  first", and the editor won't let a watering shrink below what the goal
  can give back. Undo the draw first and everything reverses to the cent.
- **A cleared date box can't log an undated entry** — Add/Save stay
  disabled until there's a date. And if an undated entry already exists, it
  no longer collapses the month arrows and Seasons to a single blank month.
- Backup downloads keep their temporary link alive a little longer, which
  some Safari versions need to finish saving the file.

## 0.17.3 — 2026-08-22 · *The right keyboard, everywhere* ⌨️

### Fixed

- **Every numeric field in the garden now raises the right phone keyboard.**
  The Log tab's pilot rolls out app-wide: money fields (budgets, commitment
  amounts, goal targets and waterings, holding values, monthly income, the
  growing-conditions numbers) open the decimal keypad; whole-number fields
  (pay day, payment counts, birth year, retirement age) open the digit-only
  keypad. A new test guards that future numeric fields can't ship without
  declaring their keyboard.

## 0.17.2 — 2026-08-22 · *The right keyboard for numbers* ⌨️

### Fixed

- **Tapping the Log tab's Amount fields on a phone now opens the numeric
  keypad** (with a decimal point) instead of the full text keyboard. This
  is a pilot on the Log tab — the same fix will roll out to every numeric
  field once it's proven comfortable. One small trade: the iPhone decimal
  pad has no Return key, so submitting is the Add button there (Android
  keypads keep their enter key). Desktop is unchanged.

## 0.17.1 — 2026-08-09 · *A livelier sample garden* 🌼

### Changed

- **"Plant sample data" now shows off the newer features.** The sample
  garden gains a fortnightly meal-kit vine (with its 14-day cycle mid-count,
  so the due-soon strip has something to say), an orchard watering so the
  watering can reads "poured this month", a car-repair draw from the rain
  barrel (the 🌸 harvest story in Seasons and the Log), goal-linked savings
  entries that edit and delete reversibly, and a third month of history
  where flight tickets outgrew the month's income — so the "Left unplanted"
  chart demonstrates its below-the-line story. Real gardens are untouched;
  this only changes what the demo plants.

## 0.17.0 — 2026-07-28 · *Search across the seasons* 🔍

### Changed

- **Date filters in the ledger search now reach the whole journal.** Setting
  a From or To date used to quietly search only the month you were viewing —
  a range spanning March to July would show just July's matches with no hint
  the rest existed. An explicit date range now searches every entry you've
  ever logged, the result count says "across all seasons" so the wider scope
  is stated, and each row shows its year. Leave both dates empty and the
  search stays month-scoped exactly as before.
- **An empty month no longer hides the search.** On the 1st of a fresh month
  (or browsing a quiet past month) the 🔍 still appears whenever the journal
  has any history, so a date range can reach it.

## 0.16.0 — 2026-07-26 · *Fortnightly vines* 🌿

### Added

- **Subscriptions can now bill fortnightly.** Some services (and plenty of
  pay cycles) run every two weeks — the cadence picker now offers
  Fortnightly alongside Monthly and Yearly. Instead of a day of the month,
  you give it one payment date you know (past or upcoming, either works)
  and the vine counts 14-day cycles from there, keeping the weekday.
  Fortnightly vines count as 26 payments a year in the monthly vines total
  (about 2.17 a month — a flat "twice a month" would undercount them), and
  they join the due-soon strip within a week of billing. Logging a payment
  nudges the next date forward one cycle, exactly like monthly vines.
  Older backups are untouched; on a pre-fortnight build a fortnightly vine
  from a newer backup falls back to monthly on its anchor day.

## 0.15.0 — 2026-07-26 · *Left unplanted* 🌱

### Added

- **A new Seasons chart: "Left unplanted."** Each month's leftover —
  income minus spending minus what you sent to goals — as a bar around a
  zero line: green above when the month ended with money to spare, red
  below when it outgrew its income. Months with nothing on the budget —
  nothing logged at all, or only goal draws — show as gaps rather than
  pretending to be break-even, and months without logged income note
  that the figure rests on your stated monthly income.
  Leftover money isn't counted as savings anywhere else in the garden —
  this chart is where it becomes visible.

## 0.14.5 — 2026-07-22 · *Steady ground under the search* 🔍

### Fixed

- **Searching the ledger no longer makes the page jump while you type.**
  Every keystroke narrows the list, which used to shrink the page and yank
  the scroll position around — up to a few hundred pixels per letter on a
  phone. While the search pill is open, the ledger card now holds at least
  a full screen of height, so the ground can't move under your thumbs.
- **On phones, search results are no longer hidden behind the keyboard.**
  Focusing the search box used to leave it hugging the top of the on-screen
  keyboard with the results buried below it; on touch screens the search now
  pins itself to the top of the screen, putting the results in the visible
  space above the keyboard. Desktop behavior is unchanged.

## 0.14.4 — 2026-07-22 · *A friendlier cold start* 🌻

### Fixed

- **Opening the garden no longer starts with a blank page.** A lightweight
  splash — the sunflower on the garden background with "Watering the
  seedlings…" — paints straight from the HTML, before any script has
  loaded, and hands off to the app the moment React is up. It follows your
  day/night theme and holds still if your device asks for reduced motion.
- **Cold starts on a barely-there connection no longer hang.** Opening the
  app on "lie-fi" (connected but hardly transferring) used to wait on the
  network indefinitely; the service worker now gives the network about two
  seconds, then serves the saved copy of the app instead. Fully offline
  starts were already instant, and on a normal connection nothing changes —
  new versions still arrive on the next visit.

## 0.14.3 — 2026-07-21 · *A sturdier offline cache* 🛡️

### Fixed

- **The offline cache no longer poisons itself on a bad response.** A failed
  asset fetch (a 404/500) is no longer written to the cache, so a hiccup
  during a deploy can't leave a broken file cached and served forever.
- **A new deploy's cleanup no longer touches other apps' caches.** The
  service worker's cache pruning is now scoped to Money Garden's own
  versions — on a shared `github.io` account it leaves your other projects'
  offline caches alone.
- **Icon and manifest changes now actually reach you.** The cache version now
  reflects the *contents* of the fixed-name files (icons, manifest), so a
  regenerated icon or a tweaked theme color updates instead of serving the
  old one indefinitely.
- **The page shell is served from the coherent precache**, not re-written on
  each online load — removing a subtle way the cached HTML could fall out of
  sync with the cached scripts after a deploy.

_All internal service-worker robustness; no visible change to how the app
works, offline or on._

### Fixed

- **Tapping a text field no longer zooms the page in on phones.** iOS Safari
  auto-zooms when you focus an input smaller than 16px (ours were 14px);
  form fields now render at 16px on touch devices, which stops the zoom
  while keeping pinch-zoom available. Desktop is unchanged, and non-text
  controls (checkboxes, file pickers, etc.) are left alone.

## 0.14.1 — 2026-07-21 · *Readable labels on a small screen* 🔎

### Fixed

- **Chart hover/tap tooltips no longer shrink to unreadable on phones.** A
  chart's fixed drawing is squeezed to fit the screen, so on a narrow phone
  the tooltip text was rendering at ~7px. Tooltips now counter-scale to a
  constant, comfortable on-screen size (Spending pace, Seasons, and the
  projection). Full-width charts on desktop are unchanged; tooltips only
  ever grow toward the readable floor, never shrink.
- **Pressing and holding a chart to read a tooltip no longer selects the
  chart's text or pops up the copy/callout menu** on phones (iOS and
  Android). Charts now opt out of text selection and the tap-highlight, so
  inspecting a data point stays clean.

## 0.14.0 — 2026-07-19 · *The tree tells its yield* 🍎

### Added

- **The freedom tree tells its yield.** The Orchard now shows what the
  withdrawal-rate rule of thumb would let you draw if you retired today —
  "If you retired today, the 4% rule of thumb would let you draw about
  $X/month from the orchard — in today's dollars." A planning estimate in
  the same hedged voice as every projection, never a promise of income.
- **The watering can reports its status.** Under the monthly-investing
  field: what the can plans, when the orchard was last poured, and whether
  anything has been poured this month — all read straight from your
  journal. It's a status line, not a task: nothing to tap, nothing to
  dismiss, and the app never logs a contribution for you.

### Changed

- **Your age now keeps itself current.** Growing conditions asks for your
  birth year instead of your age; the age used by Coast FIRE and the
  projections is derived fresh every time. Existing saves and old backups
  convert automatically. Expect harvest ages and Coast numbers to tick
  over each New Year — that's the feature working, not a bug.

## 0.13.1 — 2026-07-19 · *New tools in the shed* 🧰

### Changed

- Build toolchain upgraded: Vite 5 → 8, Vitest 2 → 4 (with matching
  plugin-react 6 and vite-plugin-singlefile 2.3). Clears all five npm-audit
  advisories in the dev chain (dev-server request exposure, path traversal,
  Vitest UI file read) — none of which shipped in the built app. No config
  or app-code changes were needed; the built output has new bundle
  internals (Vite 8's bundler) but identical structure and behavior,
  verified by the full test suite and a headless walkthrough.

## 0.13.0 — 2026-07-18 · *The gardener reads the harvest ledger* 🪣

### Added

- **The advisor now notices when goals drain faster than they fill.** If,
  over the last three completed months, more flowed out of goals than in
  AND the same goal was tapped in two different months, a "Worth doing"
  note appears — planned one-off harvests (saving for a phone, then buying
  it) never trigger it; returning to the same pool does.
- **Repeated emergency draws escalate.** The rain barrel tapped in two
  consecutive months (the current month counts) becomes a "Do first" note —
  back-to-back emergencies usually mean a leak to find, not just a barrel
  to refill.
- **A single emergency draw gets sympathy, not scolding.** After one recent
  draw, the coverage tip opens with "The barrel did its job — that's
  exactly what it's for" and pivots to refilling.

## 0.12.2 — 2026-07-18 · *The seed count matches the packet* 🌰

### Fixed

- The import preview now counts the goals **in the backup file** rather than
  the goals you'd have after importing — previously a barrel-less backup
  previewed with one extra goal (the permanent rain barrel that migration
  adds on import). "This backup contains" now means exactly that; the
  barrel is still added on import as always.
- Same honesty for the warning beneath it: "replaces your current garden
  (X goals)" no longer counts a rain barrel you haven't touched — a fresh
  garden reads "0 goals". A set-up or funded barrel still counts, because
  replacing it would lose real money records.

## 0.12.1 — 2026-07-18 · *Sturdier hoops, honest signage* 🪣

### Fixed

- **"Replant sample data" now asks twice**, like Start fresh — it replaces
  your whole garden, so it gets the same tomato "Really?" second step.
- **The setup card and advisor no longer overstate their sources.** When
  nothing has been logged yet, the suggested emergency-fund range comes from
  your budgets, and the copy now says "based on your budgets" instead of
  claiming a pace it hasn't seen. Once real spending exists, it says
  "based on your pace" as before.
- The rain barrel injected into a pre-0.12 save now keeps a stable identity
  across app loads even before anything is saved (fixed id instead of a
  fresh random one per load).

## 0.12.0 — 2026-07-18 · *The rain barrel is part of the garden* 🛟

### Changed

- **The emergency fund is now a permanent fixture.** Every garden has exactly
  one rain barrel: it's there from the first visit, always sits first in the
  bed, and can't be deleted. Old saves and imported backups gain it
  automatically. Until you give it a target it shows a one-time setup card
  with a hedged suggestion (3× your typical monthly spending, with the 3–6
  month range many planners mention) — a rule of thumb, not personalized
  financial advice.
- The "this is my emergency fund" checkbox is gone from planting and editing,
  and with it the lifebuoy-moving dance — the barrel is the barrel.
- The advisor's first tip now says "Set up your rain barrel" while the
  target is unset, instead of asking you to plant a fund that already exists.

### Added

- **Opening balances.** Setting up the barrel (and planting any goal) can
  record money you'd already set aside — it fills the goal immediately
  without touching this month's budget, journal, Left, or savings rate.
  A starting fact, not a monthly flow; after that, balances stay
  journal-driven as always.

## 0.11.0 — 2026-07-18 · *The almanac remembers the harvest* 🌸

### Added

- **Harvest months now bloom in the Seasons ledger.** Months where you spent
  from a goal wear a 🌸 at their foot in "The harvest ledger" chart, the
  tooltip gains a "🌸 Drawn" row, and a "spent from goals" chip joins the
  legend (only when the window actually has draws). Same promise as the
  Overview pace chart: the harvest is an annotation beside the budget bars,
  never a bar of its own — a big harvest month can't rescale everyone
  else's season. Screen readers hear the harvest months too.

## 0.10.2 — 2026-07-18 · *Night colors and fresh signage* 🎨

### Fixed

- **The "Where it went" donut now dresses for the night garden.** Its ten
  slice colors were the last hardcoded hexes in the app; they now live as
  theme variables with a brightened night set, so the donut and its legend
  match the midnight card instead of glowing in daylight colors.

### Changed

- The deploy workflow's actions were bumped to their latest Node 24 majors
  (checkout v7, setup-node v7, upload-pages-artifact v5, deploy-pages v5) —
  clearing the runtime deprecation warnings.
- GUIDE.md caught up with the garden: ledger search and story filters,
  the harvest story, and a plain-words section on the budget-basis promise
  ("money is only ever charged to Left to spend once").

## 0.10.1 — 2026-07-17 · *Rows that reach the fence* 📏

### Fixed

- On narrow screens the Overview's stat rows now stretch the full card width
  once they wrap below the big number — no more empty right half.
- The "🌸 Spent from goals" line dropped its minus sign, matching how the
  Spent row reads (the label and the red already say "money out").

## 0.10.0 — 2026-07-17 · *The harvest keeps its own books* 🌸

### Fixed

- **"Left to spend this month" no longer double-counts goal draws.** Money
  you draw from a goal was subtracted twice — once when you saved it, again
  when you spent it. Now every budget number (the Spending headline, category
  plots, the donut, the pace line, the weather, and the typical-monthly-
  spending that sizes your Freedom Tree and rain barrel) is on a strict
  budget basis: goal-funded spending is excluded, and everything reconciles —
  the Spending headline always equals the plots and the donut. Save $2,000,
  buy the $2,000 laptop from the goal, and Left to spend is only ever charged
  once, in the month(s) you saved.

### Added

- **The harvest story.** Goal-funded spending is still spending, so it gets
  its own telling instead of blending into the budget: a summed
  "🌸 Spent from goals −$X" line in the Overview's goal cluster — tap it to
  open the Log pre-filtered to those entries — plus a muted "Total money out
  this month" footer, a 🌸 day-marker on the pace chart with its own tooltip
  row, a "🌸 + $X spent from goals" note beside the donut, and
  "· 🌸 from {goal}" on draw rows in the ledger. Months without draws look
  exactly as before.
- **Story filters in the ledger search.** The Type filter grew from four
  options to seven: All, 🧾 Expenses, 🌸 Spent from goals, 💵 Income,
  🪴 Savings, 💧 Sent to goals, and 🌳 Orchard investments — the new three
  slice by what an entry is linked to, not its category.
- The rule, for the record: charts inherit the basis of the number they sit
  beside; cross-basis information is annotation, never merged data.

## 0.9.3 — 2026-07-17 · *A bloom for every shape of pot* 🌻

### Fixed

- **Android home-screen icons no longer cut off the flower.** The app icon
  was redesigned (v3): the sunflower bloom is centered with its coin seed
  head, sized to sit inside the "safe zone" that circular and squircle
  launcher masks preserve. The manifest now ships a dedicated full-bleed
  maskable icon alongside the regular one, the iOS home-screen icon is
  full-bleed so iOS's own corner rounding does the shaping (no more black
  corner slivers), and every size — favicon included — is generated from the
  one SVG source (`icons/money-garden-icon.svg`). Existing installs may keep
  the old icon until removed and re-added; Android refreshes manifest icons
  on its own schedule.

## 0.9.2 — 2026-07-15 · *The garden fits every pot* 📱

### Fixed

- **The Log tab no longer zooms the whole page out on phones.** The v0.9.0
  search pill and filter panel could demand more width than a phone screen —
  the search box's built-in default width, cards refusing to shrink below
  their content, and date fields' browser-enforced minimum width — and
  mobile Safari's answer was to shrink the entire page to fit, so tabs
  rendered at visibly different sizes. Cards now shrink with the window
  (contents wrap or truncate instead), the search box always fits, and
  every input respects its cell. Verified with zero horizontal overflow on
  all seven tabs across window widths from 320px to 1440px.
- On narrow screens the open search pill now takes a full-width row of its
  own beneath the ledger title instead of squeezing in beside it — the title
  stays whole and the search box keeps a usable typing area. Also fixed the
  🔍 disappearing from the collapsed button: focusing the search box
  mid-animation made the browser scroll the pill's clipped contents sideways
  and they stayed shifted.
- Ledger rows reflow the same way: when a note can't fit beside its amount
  (~365px and below), the amount and buttons drop to a right-aligned second
  line, receipt-style — notes like "Ramen with Sam" stay whole instead of
  ellipsizing. Very long notes wrap to two lines.
- The search placeholder adapts to the space: "Search the ledger…" normally,
  "Search…" on very narrow screens — always fully visible.

### Changed

- Search copy says **ledger**, matching the card it sits under ("This
  month's ledger"): placeholder, accessible labels, and the no-match line.
  "Journal" is reserved for a possible future all-months search.

## 0.9.1 — 2026-07-15 · *Every watering leaves a trace* 💧

### Fixed

- **Orchard waterings are now fully reversible from the journal.** Watering a
  tree always logged an entry, but deleting or editing that entry left the
  holding's value untouched — the one linkage the garden was missing. New
  waterings now carry a link to their holding, so deleting the entry drains
  the tree by the same amount (floored at zero), editing the amount adjusts
  it by the difference, and the Freedom Tree's numbers follow along. Manual
  holding edits are revaluations and still always win. Entries logged before
  this release stay unlinked (the journal never guesses), and the edit panel
  says which kind you're touching. Backups carry the new link automatically,
  and old backups import unchanged.

## 0.9.0 — 2026-07-12 · *Leafing through the journal* 🔍

### Added

- **Journal search & filters on the Log tab.** The ledger's title row grew a
  🔍 button that stretches into a search pill (and shrinks back on ✕ — the
  morph goes instant under reduced motion). Type to search notes and category
  names — including what empty-note rows display ("Goal contribution",
  "Groceries") — and a Filters toggle slides open type / category / date-range
  controls. Everything applies to the month you're viewing; flip ‹ › and the
  filter follows. Closing the search clears it all, so a narrowed list can
  never linger invisibly. An active filter shows "N of M entries" with a
  Clear pill, and a row you're mid-editing stays visible even if the filter
  stops matching it.
- The filtering itself is a new pure engine module, `src/engine/journal.ts`
  (`filterTransactions`, `matchesFilter`, `isFilterActive`), with tests.

### Changed

- **The ledger no longer silently stops at 40 rows.** Busy months (and long
  filter results) now end in a "Show 40 more (N remaining)" button instead of
  quietly hiding everything past the cap.

## 0.8.3 — 2026-07-12 · *The advisor mentions it too* 🪴

### Added

- **A standing install note on the Advice tab** ("Pot the garden — install
  it as an app"), for anyone who closed the one-time overlay without
  reading it. Same per-platform instructions, styled like a "Worth doing"
  note but clearly app-housekeeping, always the last card. Its ✕ mutes it
  (and the overlay) for good, and installing removes it on its own. It
  lives in the UI layer, not the advice engine — the engine's promise of
  "computed only from your real data" stays intact.

## 0.8.2 — 2026-07-12 · *Take the garden with you* 📲

Now that the garden lives at a link, it can live on your home screen.

### Added

- **A one-time install invitation** when the app opens in a browser tab: a
  small overlay explaining how to install — tailored per platform (iPhone:
  Share → Add to Home Screen, plus the real reason: it protects your data
  from Safari's periodic storage cleanup; Android: browser menu; desktop:
  the address-bar install icon or Safari's Add to Dock). Any dismissal —
  the button, tapping outside, or Escape — is permanent, and anyone already
  running the installed app never sees it at all.
- GitHub Pages deployment: every push to main tests, builds, and publishes
  the hosted PWA automatically.

All notable changes to Money Garden. Dates are release dates.

## 0.8.1 — 2026-07-08 · *Rain barrel, read clearly* 🪣

- The emergency-fund card now shows its **coverage in months** — "≈ 1.0
  months of expenses · aim for 3–6" — tinted by zone (red under 3 months,
  green within 3–6), so the standard the 🛟 fund is measured against is
  visible right where you tend it, not only in the Advice tab.
- Editing an old entry whose goal was since deleted now says so plainly
  ("🥀 The goal this fed has been deleted — editing changes only the
  journal") instead of promising to water a goal that's gone.

## 0.8.0 — 2026-07-08 · *The rain barrel* 🪣

The emergency fund finally works like one — and goals grew the same care
tools everything else has.

### Added

- **Draw from a goal:** every goal with a balance has "🪣 Draw from this
  goal" — rent due before payday, or spending the laptop fund on the
  laptop. It logs an honest expense (it counts in your budgets and monthly
  spend) and drains the goal, the advisor's coverage reading drops
  accordingly, and deleting the entry puts the money back exactly. Draws
  are capped at the goal's balance — you can't pour out more than the
  barrel holds; log any remainder as a regular expense.
- **Edit goals in place:** name, target, flower, and the emergency flag get
  the same ✏️ treatment as everything else. The balance itself stays
  journal-driven — you change it by watering, drawing, or tending entries,
  so every dollar remains traceable.
- **One lifebuoy, visibly moved:** marking a goal as your emergency fund
  unflags the previous one (the advisor only ever tracks one), with an
  inline notice before you save and a toast naming the new holder. The
  demoted goal keeps every dollar — it just hands over the 🛟.
- **Two-step goal deletion**, closing the last one-tap-destruction hole.

### Notes

- Editing a linked draw entry is capped the same way (the form shows the
  ceiling), and linked entries keep their type — converting a draw into
  income would orphan what it means.

## 0.7.0 — 2026-07-07 · *Garden care* 🧤

Fixes and kindnesses, most of them from actually living with the app.

### Added

- **🌵 No-spend days count as tending.** A one-tap "Mark a no-spend day" in
  the Log tab keeps your streak alive without inventing a journal entry —
  the streak now rewards *showing up*, not spending. (Spotted by its
  gardener: the old rule quietly encouraged logging a purchase just to keep
  the flame.)
- **Edit commitments in place:** vines and trellis rows now have a ✏️ like
  the ledger — for price increases, changed billing days, renamed plans,
  or correcting an installment's counts.
- **"Log payment" now actually moves the date.** Payments are linked to
  their commitment, so logging one advances the next-due date a cycle (and
  quiets the due-soon strip and renewal advice); deleting the payment
  reverts the date — and un-counts an installment payment, fixing the
  stuck "5 of 6 paid". Payments logged before v0.7.0 aren't linked.

### Fixed

- **Goals overflow honestly.** Watering more than a goal needs used to cap
  the flower but journal the full amount — so deleting that entry drained
  money you'd genuinely saved. Goals can now overflow ("$1,775 of $1,500 ·
  Overflowing 🌊"): every number is real and every entry reverses exactly.
- Night mode: the Monthly income box typed in black-on-dark; it now uses
  the theme's ink like every other field.

## 0.6.0 — 2026-07-07 · *The night garden* 🌙

The same garden, asleep — deep greens, moonlit marigold, and every chart
still readable by starlight.

### Added

- **Night mode**, designed as a nighttime palette of the same garden rather
  than a generic dark theme. The ☀️/🌙/🌗 button in the header cycles three
  modes: fixed day, fixed night, and **auto** — which follows the clock
  (day 7am–7pm, night otherwise). Auto re-checks as dusk crosses while the
  app is open. Your choice is remembered on this device (it deliberately
  rides outside backups) and is applied *before first paint*, so the app
  never flashes the wrong sky. The PWA's chrome color follows along.
- New users start in auto — the garden greets you in whatever light the
  hour calls for.

### Notes

- Auto follows the clock, not the operating system's dark-mode setting —
  a deliberate choice so the garden gets its nights even on systems locked
  to light mode.
- Under the hood, the palette moved from per-component constants to CSS
  variables (day values byte-identical — verified by pixel-diffing every
  tab), which is what makes theme switching a single attribute flip.

## 0.5.0 — 2026-07-07 · *Tending notes* ✏️

Typos happen. Now they're a tap to fix, not a delete-and-retype.

### Added

- **Edit entries in place:** every ledger row has a ✏️ beside its ✕. The row
  unfolds into a small form — amount, category, note, date, and (for
  expenses/income) the type — with Enter to save and Escape to cancel.
  Editing a date across a month boundary simply re-files the entry.
- **Two-step delete:** the row's ✕ now asks — first tap arms it ("Delete?",
  reverting on its own after a few seconds), second tap deletes. Brings the
  ledger in line with the app's never-destroy-in-one-tap rule, which matters
  more now that deleting can drain a linked goal.
- **Goal linkage:** new goal-watering entries remember which flower they
  watered. Edit the amount and the goal's balance moves by the difference;
  delete the entry and the goal drains — both clamped to the goal's range,
  and the toast tells you when a goal was adjusted. This also makes deletion
  honest for new waterings (it never used to un-water the goal).

### Notes

- Entries logged before v0.5.0 aren't linked to goals (they carry no goal
  reference, and guessing from note text would be worse than not guessing);
  editing them changes only the journal.
- Editing never counts toward your logging streak — corrections aren't
  logging.

## 0.4.0 — 2026-07-06 · *The turning of the seasons* 🍂

Your garden finally remembers. Past months were always stored — now you
can visit them.

### Added

- **Month navigation:** little ‹ › arrows beside the date in the header walk
  you through every month since your first entry. Overview, Log, and the
  budget plots follow along (Garden, Orchard, and Advice always reflect
  today); a **↩ today** button brings you home, and browsing is clearly
  marked so you never mistake June for now. Past months read as closed books:
  "Left over in June", the full month's pace curve, that month's donut.
- **🍂 Seasons tab** — the almanac, up to the latest 12 months side by side:
  - **The harvest ledger:** earned vs spent bars with your goal contributions
    traced over the top. Tap a month to step into it.
  - **Savings rate** against the dashed 20% benchmark.
  - **Needs & wants** stacked month by month — the 50/30/20 shape over time.
  The still-unfolding current month is sketched lightly ("so far"); months
  with nothing logged stay in the row at zero, honest as bare soil.

  Once your history outgrows twelve months, an **‹ older · newer ›** pager
  appears above the charts to slide the window back a year at a time.
- **Richer sample data:** "Plant sample data" now seeds two completed months
  of history alongside the current one, so Seasons, month navigation, and
  the trailing-average spending estimate all have something to show.
- Chart tooltips now track the pointer exactly on wide screens (the old
  pointer math ignored SVG letterboxing — an inherited quirk).
- The freedom tree's harvest window now reads "71+" when slower markets
  wouldn't reach your number within the 60-year simulation — the reference
  rendered a nonsensical "71–71+" in that case. (The math was always right:
  the upper end of the window is genuinely open, not equal to the lower.)

### Notes

- Budgets aren't stored per month, so past spending is shown against your
  current plot sizes (the app says so when you're browsing).
- The 12-month window is a chart-legibility cap, not a data limit — month
  navigation reaches all the way back, and the whole history is one small
  JSON blob (a full sample garden is ~5 kB).

## 0.3.0 — 2026-07-06 · *The seed vault* 🏦

Your garden, backed up. The safety feature the roadmap wanted before
anything else touches the data.

### Added

- **⬇️ Save backup** (in the footer shed): downloads your entire garden as
  one human-readable JSON file — `money-garden-backup-YYYY-MM-DD.json` — in
  a versioned envelope so future versions can always read old backups.
- **⬆️ Import backup:** pick a backup file and Money Garden shows you what's
  inside ("10 transactions · 3 goals · 4 commitments · exported …") and
  exactly what it would replace, then asks for an explicit confirm. Cancel
  any time; a damaged or foreign file is refused with a plain-words message
  and your current data is never touched.
- Imports are forgiving by design: backups from older versions are migrated
  on the way in, unknown fields from newer versions survive the round trip,
  and even a bare data dump (a hand-copied localStorage value) imports fine.
- GUIDE: a "Backing up your garden" section.

## 0.2.0 — 2026-07-06 · *The weeding* 🌿✂️

The first pass after the port: every known bug in the inherited math, fixed
deliberately — each behind its own test.

### Fixed

- **Dates now follow your local calendar.** Previously every date stamp used
  UTC, so (in UTC+8) anything logged before ~8am was dated *yesterday* — and
  on the 1st of the month, dated *last month*, silently shifting monthly
  totals and miscounting streaks. An expense logged at 7am now belongs to
  today, the way a paper journal would have it. Existing entries keep their
  original dates.
- **The FIRE number no longer panics at the start of the month.** Typical
  monthly spending (which sizes the FIRE number and emergency-fund coverage)
  used to be "this month's pace, extrapolated" — so rent logged on day 1
  projected to a ~$42,000/month lifestyle and a multi-million freedom number.
  It's now learned from the **average of your last three completed months**,
  with sensible fallbacks for brand-new gardens (actuals-so-far + budget for
  the remaining days, then a floored projection).
- **Rent on the 1st no longer makes it Stormy.** The health score's
  budget-adherence points scale in as the month unfolds — early-month pace
  wobbles carry little weight, and the comparison reaches full strength from
  mid-month. Day-1 rent now scores ~51/55 adherence instead of 0.
- **Emergency-fund advice tells the truth.** The "you're $X away from the
  3-month mark" amount was computed only from the current month's spend, so
  in a spend-free month it read **$0.00** no matter what you'd saved. Both
  emergency messages now share the same spending estimate as the coverage
  figure, so the months shown and the dollar amounts always agree.
- **Coast FIRE agrees with the chart.** The coast threshold compounded
  annually while the projection chart compounded monthly, so the 🍒 badge and
  the curve could disagree near the boundary. Both now use the same monthly
  model.
- **Annual installments count as a monthly drain.** An annual-cadence
  installment was summed at full face value per month (subscriptions already
  divided by 12). Unreachable through the form, but future imports made the
  guard worth having.

### Added

- **Emergency-fund prefill:** ticking "This is my emergency fund" on an empty
  goal form fills the name in for you (and untick undoes only its own work —
  a name you typed is never touched).
- **README** (the full tour) and **GUIDE** (a friendly one-pager for people
  you share the app with).

### Changed

- Orchard copy: the freedom number's basis now reads "your typical monthly
  spending" rather than "your current spending pace", matching the new
  trailing-average estimate.
- Internal: the rate assumptions in the FIRE engine (clamps, ±2% band width,
  annual→monthly conversion) are named constants in one place.

## 0.1.0 — 2026-07-05 · *Transplanting* 🪴

The original single-file app, re-potted — same garden, sturdier roots.

- **Restructured** into Vite + React + TypeScript (strict), with all
  financial logic extracted into a pure, dependency-free engine
  (`src/engine/`) behind 100+ unit tests. Behavior matches the original
  file exactly, quirks included (fixed separately in 0.2.0).
- **Installable PWA:** web manifest, offline support via a hand-rolled
  service worker, self-hosted fonts, zero CDNs, zero network calls.
- **Single-file build:** `npm run build:single` produces one self-contained
  `money-garden.html` that runs from a double-click.
- **Your data carries over:** same storage key, same format — existing
  gardens load unchanged.
