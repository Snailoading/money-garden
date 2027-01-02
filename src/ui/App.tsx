/*
 * MONEY GARDEN — root component: owns all state, storage load/persist,
 * every action handler, the header (weather + streak), tab nav, footer
 * ("the shed") with storage disclosure and two-step reset, and the toast.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Commitment, Goal, Invest, State, Transaction } from "../engine/types";
import { BACKUP_META_KEY, CATEGORIES, DEFAULT_INVEST, STORAGE_KEY, UNREADABLE_KEY_PREFIX } from "../engine/types";
import { dayHeading, fmt, monthLabel, shortMonthLabel, shortDate, uid } from "../engine/format";
import { derive, deriveMonthView, nothingLoggedYet, weatherFor } from "../engine/stats";
import { monthRange } from "../engine/trends";
import { canRemoveTransaction, deleteGoal as engineDeleteGoal, emptyState, insertGoal, isFreshGarden, linkedAmountBounds, loadSaved, removeTransaction, sampleState, serialize, setupEmergencyFund, updateCommitment, updateGoal, updateTransaction } from "../engine/state";
import { backupStatus, buildBackup, NO_BACKUP_META, noteBackupRestored, noteBackupSaved, noteGardenChange, parseBackup, parseBackupMeta, serializeBackupMeta, type BackupMeta, type ImportPreview } from "../engine/backup";
import { findStateProblems } from "../engine/validate";
// A namespace import — like `import actions` in Python, then actions.x():
// keeps engine actions distinct from the App handlers that share their names.
import * as actions from "../engine/actions";
import type { ActionEvent, ActionResult } from "../engine/actions";
import { store } from "./store";
import { downloadText } from "./download";
import { Recovery } from "./Recovery";
import { createSaveQueue, type SaveQueue, type SetResult, type StorageMode } from "../engine/storage";
import { useArmed, useMediaQuery, useToday } from "./hooks";
import { checkPersistentStorage, requestPersistentStorage, storageNote } from "./storageNote";
import { C, INSTALL_HINT_KEY, isIOS, isStandalone, isTouchDevice, parseThemeMode, resolveTheme, THEME_COLOR, THEME_KEY, type ThemeMode } from "./theme";
import { Overview } from "./tabs/Overview";
import { Log } from "./tabs/Log";
import { Budgets } from "./tabs/Budgets";
import { Garden } from "./tabs/Garden";
import { Orchard } from "./tabs/Orchard";
import { Seasons } from "./tabs/Seasons";
import { Advice } from "./tabs/Advice";

/** The one message for a refused impossible number (engine or save gate). */
const OUT_OF_RANGE = "🚫 That number is out of range — nothing was changed.";

const TABS = [
  { id: "overview", label: "Overview", icon: "🌤️" },
  { id: "log",      label: "Log",      icon: "✏️" },
  { id: "budgets",  label: "Budgets",  icon: "🧺" },
  { id: "garden",   label: "Garden",   icon: "🌷" },
  { id: "orchard",  label: "Orchard",  icon: "🌳" },
  { id: "seasons",  label: "Seasons",  icon: "🍂" },
  { id: "advice",   label: "Advice",   icon: "🪴" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function MoneyGarden() {
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  // One-shot Log filter preset: the Overview's "Spent from goals" line jumps
  // to the Log pre-filtered to draws. Cleared on any ordinary tab switch so a
  // later manual visit to the Log starts unfiltered.
  const [logPreset, setLogPreset] = useState<"draw" | null>(null);
  const switchTab = (t: TabId) => { setLogPreset(null); setTab(t); };
  /** A tap on the tab bar. Tapping the tab you're already on takes you back
   * to its top (the iOS habit — handy deep in the Log), gliding there, or
   * jumping under Reduce Motion. Nothing else changes: same tab, and its
   * search, filters and half-typed entries stay as they were. Only the tab
   * bar does this; the in-page jumps ("Log one", "Spent from goals", a
   * Seasons month) never point at the tab you're already on. */
  const tapTab = (t: TabId) => {
    if (t !== tab) return switchTab(t); // just an early exit, like `return` in Python
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
  };
  /** Tapping the phone header's weather pill opens the Overview, where the
   * pill isn't shown: hand its focus to the full weather card, or a keyboard
   * or screen reader would be left nowhere. */
  const pillTapped = useRef(false);
  const weatherCardsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pillTapped.current) return;
    pillTapped.current = false;
    weatherCardsRef.current?.focus({ preventScroll: true });
  }, [tab]);
  const goToDraws = () => { setLogPreset("draw"); setTab("log"); };
  // `id` is new for every message, so the same words twice in a row (two equal
  // coffees) still pop up twice.
  const [toast, setToast] = useState<{ msg: string; id: number } | null>(null);
  /** The shed's two-step buttons (Start fresh / Replant sample data): one
   * armed at a time, "reset" or "replant". useArmed cancels the pending
   * disarm on every new arm — the old per-button setTimeouts never did, so
   * an earlier tap's timer could cut a later re-arm's 4s window short. */
  const shed = useArmed();
  const [pendingImport, setPendingImport] = useState<ImportPreview | null>(null);
  /** YYYY-MM being browsed; null = today. Affects Overview, Log, Budget plots. */
  const [viewYm, setViewYm] = useState<string | null>(null);
  /** ☀️ day / 🌙 night / 🌗 auto (follows the clock, day 7am–7pm). */
  const [themeMode, setThemeMode] = useState<ThemeMode>("auto");
  /** The saved mode has been read. Until then the index.html boot script's
   * pre-paint stamp stands — applying the "auto" placeholder above would
   * flash a 🌙 night user's garden to day (or a ☀️ day user's to night). */
  const [themeLoaded, setThemeLoaded] = useState(false);
  /**
   * Install-hint preference: "show" → overlay + Advice-tab tip · "dismissed"
   * (overlay closed) → Advice tip only, in case it was closed hastily ·
   * "muted" (tip's ✕) → neither, ever. Defaults muted until storage is
   * checked, and stays muted for installed (standalone) launches.
   */
  const [installPref, setInstallPref] = useState<"show" | "dismissed" | "muted">("muted");
  // The page behind the install overlay (made inert while it shows) and the
  // overlay itself (focused when it opens).
  const headerRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  /** The row of tab buttons — scrolls sideways on the narrowest phones. */
  const tabRowRef = useRef<HTMLDivElement>(null);
  /** False until the first tab-change effect has run (see below). A ref is a
   * mutable box that keeps its value across renders without causing one —
   * like an instance attribute, where useState would be a watched field. */
  const tabEffectRan = useRef(false);
  const installRef = useRef<HTMLDivElement>(null);
  const memoryFallback = useRef(false);
  /** This tab's latest own save fell through to memory (quota, privacy
   * mode) — while true, saves from other tabs are NOT adopted. A ref, not
   * state, so the cross-tab listener (made once) always reads it fresh. */
  const ownWritesFailing = useRef(false);
  /** The initial write of a fresh garden skips the memory toast (the banner covers it). */
  const quietNextWrite = useRef(false);
  /** The garden's save queue — created once per mount, on first use (a lazy
   * useRef: like caching an attribute the first time it's read in Python). */
  const saveQueueRef = useRef<SaveQueue<State> | null>(null);
  const saveQueue = (): SaveQueue<State> =>
    (saveQueueRef.current ??= createSaveQueue(store, STORAGE_KEY, serialize, (r) => onWritten(r)));
  /**
   * The backup reminder's bookkeeping (engine backup.ts): when a backup was
   * last saved, and since when the garden has held a change no backup
   * covers. The ref is the source of truth for updates made back to back
   * (a restore right after its own save); the state copy is for rendering.
   */
  const backupMetaRef = useRef<BackupMeta>(NO_BACKUP_META);
  const [backupMeta, setBackupMeta] = useState<BackupMeta>(NO_BACKUP_META);
  const backupQueueRef = useRef<SaveQueue<BackupMeta> | null>(null);
  /** Take a value read from storage (load, another tab) — shown, not written. */
  const adoptBackupMeta = (m: BackupMeta) => {
    backupMetaRef.current = m;
    setBackupMeta(m);
  };
  /** Apply an engine update; written only if it actually changed something. */
  const updateBackupMeta = (fn: (m: BackupMeta) => BackupMeta) => {
    const next = fn(backupMetaRef.current);
    if (next === backupMetaRef.current) return; // same object back = nothing to write
    adoptBackupMeta(next);
    (backupQueueRef.current ??= createSaveQueue(store, BACKUP_META_KEY, serializeBackupMeta, () => {})).save(next);
  };
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const importInput = useRef<HTMLInputElement>(null);

  // Take down the static index.html splash — React is painting now, and the
  // "Preparing your garden…" state below covers the brief storage load.
  useEffect(() => {
    document.getElementById("splash")?.remove();
  }, []);

  /**
   * Set when something IS saved but can't be read safely: the garden is
   * replaced by the Recovery screen and NOTHING is written to the save
   * until the user chooses (see onStartFreshOverUnreadable).
   */
  const [unreadable, setUnreadable] = useState<{ raw: string; reason: string } | null>(null);

  /* ---------- load & persist ---------- */
  useEffect(() => {
    (async () => {
      // The reminder's bookkeeping first, so a change saved during this
      // load (a fresh garden's first write) is noted against the real record.
      adoptBackupMeta(parseBackupMeta((await store.get(BACKUP_META_KEY))?.value));
      // store.get never throws (each tier swallows its own errors) and
      // loadSaved never throws (it returns a verdict instead).
      const res = await store.get(STORAGE_KEY);
      const loaded = loadSaved(res?.value);
      if (loaded.kind === "ok") { setState(loaded.state); setStorageMode(res!.mode); }
      else if (loaded.kind === "unreadable") setUnreadable({ raw: res?.value ?? "", reason: loaded.reason });
      // Only a genuinely empty save may be initialized — the old code also
      // landed here when the save failed to parse, erasing the only copy.
      else setStateSafe(emptyState(), true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Another tab saved the garden: show that one instead. Without this, a
   * tab left open in the background keeps its OLD garden in memory, and its
   * next edit saves the old garden over everything done in the other tab.
   * Adopting is a read, never a write (plain setState, not setStateSafe) —
   * writing back would make the tabs echo saves at each other. Editors keep
   * their typed drafts: only the garden they're handed changes.
   */
  // (The arrow's return value — subscribe's unsubscribe function — is the
  // effect's cleanup, run on unmount: like a context manager's __exit__.)
  useEffect(() => store.subscribe(STORAGE_KEY, (raw) => {
    // This tab's own saves are failing (quota → memory): its garden on
    // screen is the ONLY copy of its recent changes. Never swap it out
    // unasked — keep it, and say so.
    if (ownWritesFailing.current) {
      showToast("⚠️ Another tab saved changes — this tab's unsaved garden is kept. Save a backup before reloading.");
      return;
    }
    const loaded = loadSaved(raw);
    if (loaded.kind === "ok") {
      setUnreadable(null); // the other tab settled a damaged save (e.g. started fresh)
      setState(loaded.state);
      // The setter's function form reads the CURRENT value — this handler
      // was created on the first render, so a plain `storageMode` here
      // would be that render's stale value. Only fill in a missing tier
      // (this tab was on Recovery or still loading).
      setStorageMode((m) => m ?? "local");
      // Browsing a month the new garden doesn't reach (it was replaced or
      // cleared over there)? Come back to today, as a same-tab replace does.
      setViewYm((v) => (v && !monthRange(loaded.state).includes(v) ? null : v));
      // A background tab adopts quietly; a visible one (side-by-side
      // windows) says why the screen just changed under the user.
      if (document.visibilityState === "visible") showToast("🔄 Garden updated from another tab");
    } else if (loaded.kind === "unreadable") {
      // Same rule as on startup: show Recovery and write nothing over it.
      setUnreadable({ raw: raw ?? "", reason: loaded.reason });
    }
    // "fresh" — the save was removed (devtools, cleared site data): keep
    // the garden on screen; this tab's next change saves it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  // A backup saved (or a change noted) in another tab: show it here too, so
  // this tab's shed doesn't keep nagging about changes that are covered.
  // Read only, like the garden above (removed or junk → "nothing known").
  // Not while this tab's own saves are failing: its on-screen changes exist
  // nowhere else, so another tab's backup doesn't cover them (same rule as
  // the garden above).
  useEffect(() => store.subscribe(BACKUP_META_KEY, (raw) => {
    if (!ownWritesFailing.current) adoptBackupMeta(parseBackupMeta(raw));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  /**
   * Where the garden actually lives — the tier that handled the latest
   * load/save of the garden itself (not store.mode(), which other keys like
   * the theme also move). null until storage first answers. Drives the
   * shed's disclosure and, in "memory", the warning banner.
   */
  const [storageMode, setStorageMode] = useState<StorageMode | null>(null);
  /** The browser's answer to "don't evict this site": true/false, null = unknown. */
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const persistStage = useRef<"none" | "checked" | "asked">("none");
  useEffect(() => {
    if (!state || storageMode !== "local") return;
    // A brand-new garden only READS the current answer — Firefox shows a
    // permission prompt for persist(), and a first-time visitor with
    // nothing saved shouldn't meet one. Ask once the garden holds real data.
    if (isFreshGarden(state)) {
      if (persistStage.current !== "none") return;
      persistStage.current = "checked";
      void checkPersistentStorage().then(setPersisted);
      return;
    }
    if (persistStage.current === "asked") return;
    persistStage.current = "asked";
    void requestPersistentStorage().then(setPersisted);
  }, [state, storageMode]);

  // The user chose to start fresh over an unreadable save. Tuck the raw
  // string away under its own key first; overwrite only if that copy
  // persisted or the user already downloaded one — never with neither.
  const onStartFreshOverUnreadable = async (downloaded: boolean): Promise<boolean> => {
    if (!unreadable) return false;
    const kept = await store.set(`${UNREADABLE_KEY_PREFIX}:${new Date().toISOString()}`, unreadable.raw);
    if (!kept.persisted && !downloaded) return false;
    if (!setStateSafe(emptyState())) return false; // can't happen — a fresh garden passes the gate
    setUnreadable(null);
    showToast(kept.persisted
      ? "🌱 Fresh soil — the unreadable data was set aside, not erased."
      : "🌱 Fresh soil — your downloaded file is the copy of the old data.");
    return true;
  };

  /**
   * The ONE way a garden gets saved. Since v0.18 it is also a gate: the
   * same inspector that checks a save on load and a backup on import
   * (findStateProblems) checks every change on the way OUT, so damage —
   * in practice an impossible number like Infinity, which JSON would turn
   * into null = $0 — is refused before it touches state or storage.
   * Returns whether the change was accepted, so success toasts can wait.
   */
  const setStateSafe = (next: State, skipToastOnFail = false): boolean => {
    const problems = findStateProblems(next);
    if (problems.length > 0) {
      // Local console only — no analytics (CLAUDE.md). Helps diagnose a bug.
      console.warn("Money Garden refused to save a damaged change:", problems);
      showToast(OUT_OF_RANGE);
      return false;
    }
    setState(next);
    if (skipToastOnFail) quietNextWrite.current = true;
    // Through the save queue (engine storage.ts): one write at a time,
    // newest wins — an older garden can never overwrite a newer one.
    saveQueue().save(next);
    // The backup reminder's clock: starts at the first change no backup
    // covers (a no-op for every later one); an emptied garden stops it.
    updateBackupMeta((m) => noteGardenChange(m, isFreshGarden(next), new Date()));
    return true;
  };
  /** Runs after each real write: track the tier, disclose a memory fallback. */
  function onWritten(r: SetResult) {
    // Follows every save: a mid-session quota failure drops to memory
    // (banner appears), and a later successful write brings it back.
    setStorageMode(r.mode);
    ownWritesFailing.current = !r.persisted;
    const quiet = quietNextWrite.current;
    quietNextWrite.current = false;
    // The memory tier reports persisted: false — also toast it once, like
    // the reference's one-time "session only" toast.
    if (!r.persisted && !memoryFallback.current && !quiet) {
      memoryFallback.current = true;
      showToast("Saving is unavailable here — changes live in this session only.");
    }
  }

  const showToast = (msg: string) => {
    setToast((last) => ({ msg, id: (last?.id ?? 0) + 1 }));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };

  /* ---------- theme: day / night / auto ---------- */
  useEffect(() => {
    (async () => {
      const res = await store.get(THEME_KEY);
      setThemeMode(parseThemeMode(res?.value));
      // Both updates land in ONE render: React 18 batches state updates
      // made in the same tick (collect the changes, redraw once). And the
      // order is safe even without that — mode first, then "loaded" — so
      // the first apply always uses the saved mode. (No tap can come first
      // with localStorage/memory: the toggle appears only once the garden
      // has loaded, after this read. An async platform store could
      // reorder that — revisit with the Expo shell.)
      setThemeLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!themeLoaded) return; // the boot script's stamp is already right
    const apply = () => {
      const t = resolveTheme(themeMode);
      document.documentElement.dataset.theme = t;
      // Keep the PWA chrome (address bar / title bar) in the same weather.
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[t]);
    };
    apply();
    if (themeMode !== "auto") return;
    // In auto, the garden crosses dusk/dawn while open — re-check each
    // minute and whenever the tab wakes up.
    const iv = setInterval(apply, 60_000);
    document.addEventListener("visibilitychange", apply);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", apply);
    };
  }, [themeMode, themeLoaded]);

  const cycleTheme = () => {
    const next: ThemeMode = themeMode === "day" ? "night" : themeMode === "night" ? "auto" : "day";
    setThemeMode(next);
    void store.set(THEME_KEY, next);
    showToast(next === "day" ? "☀️ Day garden" : next === "night" ? "🌙 Night garden" : "🌗 Following the clock — day 7am–7pm");
  };

  /* ---------- install hint (browser-tab users only) ---------- */
  useEffect(() => {
    // Installed users never see either surface; others get their saved level.
    if (isStandalone()) return;
    (async () => {
      const res = await store.get(INSTALL_HINT_KEY);
      const v = res?.value;
      setInstallPref(v === "muted" ? "muted" : v === "dismissed" ? "dismissed" : "show");
    })();
  }, []);

  const dismissInstall = () => {
    setInstallPref("dismissed");
    void store.set(INSTALL_HINT_KEY, "dismissed");
  };
  const muteInstallTip = () => {
    setInstallPref("muted");
    void store.set(INSTALL_HINT_KEY, "muted");
  };

  // Escape dismisses via a document listener, so the button needs no
  // autofocus — which would paint the focus ring the moment the dialog opens.
  useEffect(() => {
    if (installPref !== "show") return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") dismissInstall(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installPref]);

  // Phones: the theme toggle moves from the pill row to the end of the month
  // line (beside the weather it stretched into a tall pill whenever the
  // weather's blurb wrapped onto two lines).
  const phoneHeader = useMediaQuery("(max-width: 479px)");
  // The phone's month line also holds the weather pill. Narrower phones get
  // the short month ("SEP 2026"), and the narrowest drop the weather's word.
  const shortMonth = useMediaQuery("(max-width: 399px)");
  const wordlessPill = useMediaQuery("(max-width: 349px)");

  /* ---------- derived numbers (engine) ---------- */
  const today = useToday();
  // A month picked a moment before `today` caught up with midnight (e.g.
  // tapping the brand-new month's Seasons bar at 00:00:00.5) would become
  // "browsing the current month" — stuck in history mode. Once the day
  // turns over, that month IS today: drop back to the live view.
  useEffect(() => {
    setViewYm((v) => (v === today.slice(0, 7) ? null : v));
  }, [today]);
  // `today` is a cache key, not an input: derive() reads the clock itself,
  // and keying on the date makes it re-read it when the day turns over —
  // before, these only refreshed on the next save, so a garden left open
  // overnight kept yesterday's pace, due dates and month.
  const derived = useMemo(() => (state ? derive(state) : null), [state, today]);
  const monthView = useMemo(() => (state && viewYm ? deriveMonthView(state, viewYm) : null), [state, viewYm]);
  const months = useMemo(() => (state ? monthRange(state) : []), [state, today]);

  // Keep focus inside the install overlay: `inert` takes the header and main
  // out of reach — no focus, no clicks, hidden from screen readers — the way
  // a native modal dialog does. Browsers without `inert` (Safari < 15.5) just
  // ignore the property. Focus goes to the overlay box itself, not its
  // button, so a screen reader announces the dialog and no ring is painted.
  // The overlay, header and main only exist once the garden screen shows
  // (not Recovery, not "Preparing…"), so that's a dependency too: "show" can
  // arrive first, and the trap must still switch on when the garden appears.
  const gardenShown = !unreadable && !!derived;
  useEffect(() => {
    const open = installPref === "show" && gardenShown;
    for (const el of [headerRef.current, mainRef.current]) if (el) el.inert = open;
    if (open) installRef.current?.focus();
  }, [installPref, gardenShown]);

  // A new tab opens at its top. The page is one long scroll shared by every
  // tab, so without this you'd land wherever the last tab left you — on a
  // phone, where the bar is always in reach, often halfway down the new one
  // (and the browser's scroll anchoring can shift it further). A layout
  // effect, so it happens before paint: the new tab never flashes at the old
  // position. Skipped on the first render, so opening the app moves nothing.
  useLayoutEffect(() => {
    if (!tabEffectRan.current) {
      tabEffectRan.current = true;
      return;
    }
    window.scrollTo(0, 0);
  }, [tab]);

  // Under 350px the tab bar scrolls sideways. A tab chosen without a tap on
  // the bar — a Seasons month jumping to Overview — could be scrolled out of
  // sight, so centre the selected tab. Only the row's own scroll moves
  // (scrollIntoView would scroll the page too), and only when the row really
  // overflows: everywhere else this does nothing. It glides there (a tab
  // tapped near the edge would otherwise jump under your finger) — or moves
  // at once under Reduce Motion. A layout effect runs after React updates the
  // DOM but before the screen is painted, so the move starts on the same
  // frame as the new tab. (The row renders only once the garden shows.)
  useLayoutEffect(() => {
    const row = tabRowRef.current;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const selected = row.querySelector<HTMLElement>('[aria-current="page"]');
    if (!selected) return;
    const leftInRow = selected.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({ left: leftInRow - (row.clientWidth - selected.offsetWidth) / 2, behavior: still ? "auto" : "smooth" });
  }, [tab, gardenShown]);

  if (unreadable) {
    return <Recovery raw={unreadable.raw} reason={unreadable.reason} onStartFresh={onStartFreshOverUnreadable} />;
  }

  if (!state || !derived) {
    return (
      <div style={{ minHeight: "100vh", background: C.bg, display: "grid", placeItems: "center", fontFamily: "'DM Sans', sans-serif", color: C.ink }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 40 }}>🌱</div>
          <div>Preparing your garden…</div>
        </div>
      </div>
    );
  }

  /* ---------- actions ---------- */
  // Engine actions (src/engine/actions.ts) return { state, events }; commit
  // saves the new state if anything changed and hands back the events for
  // the handler's toast. An unchanged state (same object) is a no-op; null
  // means the save gate refused the change (it has already said why).
  const commit = (r: ActionResult): ActionEvent[] | null => {
    if (r.state === state) return r.events;
    return setStateSafe(r.state) ? r.events : null;
  };
  /**
   * For actions that ALWAYS change the garden when their input is valid
   * (log, water, plant, set a plot…): the same state back means the engine
   * refused the input — an impossible number like 1e400 — so say so instead
   * of letting the tap vanish. Returns null when refused.
   * Callers write `if (commitOrRefuse(r)) …` — careful, Python reader: in
   * JS an EMPTY array is truthy (unlike Python's []), so an accepted action
   * with no events still passes; only the null refusal is falsy.
   */
  const commitOrRefuse = (r: ActionResult): ActionEvent[] | null => {
    if (r.state === state) {
      showToast(OUT_OF_RANGE);
      return null;
    }
    return commit(r);
  };

  const addTransaction = (tx: Omit<Transaction, "id">) => {
    const events = commitOrRefuse(actions.logEntry(state, tx, new Date()));
    if (!events) return; // refused; that has its own message
    // Always say what was added and under which date: the ledger is in date
    // order, so a backdated entry can land out of sight.
    const cat = tx.type === "income" ? { emoji: "💵", label: "Income" } : CATEGORIES.find((c) => c.id === tx.category);
    const otherYear = tx.date.slice(0, 4) !== today.slice(0, 4);
    const lines = [`${cat?.emoji ?? "🌀"} ${fmt(tx.amount)} added · ${cat?.label ?? "Other"} · ${dayHeading(tx.date, today, otherYear)}`];
    // The streak shares the message: a second toast would replace the first.
    for (const e of events) {
      if (e.kind === "streakGrew" && e.count > 1) lines.push(`🔥 ${e.count}-day logging streak — keep it growing!`);
    }
    showToast(lines.join("\n"));
  };

  // removeTransaction/updateTransaction also water/drain a linked goal when
  // the entry carries a goalId (see engine/state.ts).
  const deleteTransaction = (id: string) => {
    const existing = state.transactions.find((t) => t.id === id);
    if (!existing) return;
    // Backstop for the Log's own guard: a watering whose money was since
    // drawn can't be taken back without leaving a phantom balance.
    if (!canRemoveTransaction(state, existing)) {
      showToast("🪣 Part of that was already drawn — undo the draw first.");
      return;
    }
    const drainedGoal = existing.goalId ? state.goals.find((g) => g.id === existing.goalId) : undefined;
    if (!setStateSafe(removeTransaction(state, id))) return;
    showToast(drainedGoal ? `🍂 Entry deleted — "${drainedGoal.name}" adjusted too` : "🍂 Entry deleted");
  };

  const editTransaction = (id: string, patch: Partial<Omit<Transaction, "id">>) => {
    const existing = state.transactions.find((t) => t.id === id);
    if (!existing) return;
    if (patch.amount !== undefined && patch.amount !== existing.amount) {
      // Same backstop for edits: stay inside what the linked goal can give back.
      // Only when the amount actually changes — cent-rounded bounds can sit a
      // hair below a sub-cent amount, and that must not block a note/date edit.
      const { min, max } = linkedAmountBounds(state, existing);
      // !(x > 0) also catches NaN, which slips past both < and > comparisons.
      if (!(patch.amount > 0) || patch.amount < min || patch.amount > max) {
        showToast("🪣 That amount would break the link to its goal — see the note in the editor.");
        return;
      }
    }
    const adjustedGoal =
      existing.goalId && patch.amount !== undefined && patch.amount !== existing.amount
        ? state.goals.find((g) => g.id === existing.goalId)
        : undefined;
    if (!setStateSafe(updateTransaction(state, id, patch))) return;
    showToast(adjustedGoal ? `✏️ Entry updated — "${adjustedGoal.name}" adjusted too` : "✏️ Entry updated");
  };

  // Plantings are always regular goals (the barrel is permanent and minted
  // by the engine); a provided `saved` is an opening balance, no journal entry.
  const addGoal = (g: Omit<Goal, "id" | "isEmergency">) => {
    setStateSafe(insertGoal(state, { ...g, id: uid(), isEmergency: false }));
  };

  const editGoal = (id: string, patch: Partial<Omit<Goal, "id" | "saved" | "isEmergency">>) => {
    if (!state.goals.some((x) => x.id === id)) return;
    if (setStateSafe(updateGoal(state, id, patch))) showToast("✏️ Goal updated");
  };

  // One-time barrel setup — target plus the money already set aside for it.
  // Deliberately no transaction: an opening balance is a starting fact, not
  // one of this month's flows (see setupEmergencyFund in the engine).
  const setupBarrel = (target: number, openingBalance: number) => {
    if (setStateSafe(setupEmergencyFund(state, target, openingBalance))) showToast("🛟 Rain barrel set up — water it whenever you can");
  };

  // Spend from a goal (engine drawFromGoal): a linked expense that drains the
  // goal, budget-basis excluded — the 🌸 harvest story. The engine refuses
  // invalid draws (beyond the balance, non-positive/NaN, unknown goal) by
  // handing the same state back, so no toast then.
  const drawFromGoal = (id: string, amount: number, category: string, note: string) => {
    const r = actions.drawFromGoal(state, id, amount, category, note, new Date());
    if (r.state === state || !commit(r)) return;
    showToast(`🪣 ${fmt(amount)} drawn from "${state.goals.find((g) => g.id === id)?.name}"`);
  };

  // Water a goal (engine waterGoal): linked saving entry, no target cap.
  const waterGoal = (id: string, amount: number) => {
    for (const e of commitOrRefuse(actions.waterGoal(state, id, amount, new Date())) ?? []) {
      if (e.kind === "bloomed") showToast(`🌸 "${e.goalName}" is in full bloom — goal reached!`);
    }
  };

  // Engine-guarded: deleting the permanent barrel is a silent no-op there.
  const deleteGoal = (id: string) => setStateSafe(engineDeleteGoal(state, id));
  const setBudget = (catId: string, v: number) => {
    const label = CATEGORIES.find((c) => c.id === catId)?.label;
    if (commitOrRefuse(actions.setBudget(state, catId, v))) showToast(`✏️ ${label} budget updated`);
  };
  // The income box hands us text; the engine takes a number (NaN → 0 there).
  const setIncome = (v: string) => commitOrRefuse(actions.setIncome(state, Number(v)));

  // The orchard (engine actions: updateInvest, addHolding, revalueHolding,
  // removeHolding, waterHolding).
  const setInvest = (patch: Partial<Omit<Invest, "holdings">>) => commitOrRefuse(actions.updateInvest(state, patch));
  const addHolding = (h: { name: string; value: number }) => {
    if (commitOrRefuse(actions.addHolding(state, h))) showToast(`🌳 "${h.name}" planted in the orchard`);
  };
  // The value box hands us text; the engine takes a number (junk → 0 there).
  const updateHolding = (id: string, value: string) => commitOrRefuse(actions.revalueHolding(state, id, Number(value)));
  const deleteHolding = (id: string) => commit(actions.removeHolding(state, id));

  const waterOrchard = (id: string, amount: number) => {
    const target = (state.invest || DEFAULT_INVEST).holdings.find((h) => h.id === id);
    if (!target) return;
    if (commitOrRefuse(actions.waterHolding(state, id, amount, new Date()))) showToast(`💧 ${fmt(amount)} watered into "${target.name}"`);
  };

  // Vines & trellis (engine actions: addCommitment, removeCommitment,
  // payCommitment — the payment is a linked, exactly reversible entry).
  const addCommitment = (c: Omit<Commitment, "id">) => {
    if (commitOrRefuse(actions.addCommitment(state, c))) {
      showToast(c.kind === "inst" ? `🪜 "${c.name}" staked to the trellis` : `🌿 "${c.name}" vine planted`);
    }
  };
  const deleteCommitment = (id: string) => commit(actions.removeCommitment(state, id));
  const logCommitmentPayment = (id: string) => {
    const c = (state.commitments || []).find((x) => x.id === id);
    if (!c) return;
    if (commit(actions.payCommitment(state, id, new Date()))) showToast(`💸 ${fmt(c.amount)} logged for "${c.name}"`);
  };

  const editCommitment = (id: string, patch: Partial<Omit<Commitment, "id">>) => {
    if (setStateSafe(updateCommitment(state, id, patch))) showToast("✏️ Commitment updated");
  };

  // A tended garden isn't always a watered one — no-spend days keep the
  // streak alive without inventing a journal entry (engine markNoSpendDay).
  const markNoSpendDay = () => {
    const r = actions.markNoSpendDay(state, new Date());
    if (r.state === state) {
      showToast("🌱 Today's already tended — see you tomorrow.");
      return;
    }
    if (commit(r)) showToast("🌵 A no-spend day — the garden rests.");
  };

  /* ---------- backup: export & import ---------- */
  const saveBackup = () => {
    const { filename, json } = buildBackup(state);
    downloadText(filename, json);
    // The click is all a page can know — the browser doesn't say whether
    // the file was kept. Counts as backed up; the shed shows the date.
    updateBackupMeta((m) => noteBackupSaved(m, new Date()));
    showToast("🌾 Backup saved — keep it somewhere safe.");
  };

  const onImportFile = async (file: File | undefined) => {
    if (!file) return;
    const result = parseBackup(await file.text());
    if (!result.ok) {
      showToast(result.error);
      return;
    }
    setPendingImport(result.preview);
  };

  /** The whole garden was just replaced (a restored backup, Replant, Start
   * fresh) from down in the shed: show the new garden from its top. A tab
   * change already does this (the [tab] layout effect above), but these
   * often leave you on the tab you were on, so nothing would move and
   * you'd be looking at the footer of a garden you can't see. Called before
   * React draws the new garden, which is fine: at the very top, a page
   * that grows or shrinks can't move you. */
  const showFromTop = () => window.scrollTo(0, 0);

  const confirmImport = () => {
    if (!pendingImport) return;
    const { counts } = pendingImport;
    // parseBackup already ran the same inspector, so this always passes —
    // but if it ever didn't, keep the card up and say nothing was restored.
    if (!setStateSafe(pendingImport.state)) return;
    // The garden now IS that file — nothing uncovered (but no new backup).
    updateBackupMeta(noteBackupRestored);
    setPendingImport(null);
    setViewYm(null);
    setTab("overview");
    showFromTop();
    showToast(`🌱 Garden restored — ${counts.transactions} transactions, ${counts.goals} goals.`);
  };

  /* ---------- month navigation ---------- */
  // From `today`, not the clock: the same date the memos above are keyed
  // on, so the header's month never runs ahead of the numbers beneath it.
  const currentYm = today.slice(0, 7);
  const shownYm = viewYm ?? currentYm;
  const shownIdx = months.indexOf(shownYm);
  const canPrev = shownIdx > 0;
  const canNext = viewYm !== null;
  const goToMonth = (ym: string) => setViewYm(ym === currentYm ? null : ym);

  // "Fresh soil" = nothing entered at all — not just no entries and goals,
  // but no income, budgets, commitments, holdings, settings, or streak
  // either (engine isFreshGarden). It decides between the one-tap "Plant
  // sample data" card and the shed's two-step replant.
  const isEmpty = isFreshGarden(state);
  const note = storageNote(storageMode, persisted);
  // The shed's backup line (engine backupStatus). Re-read each render; App
  // re-renders when the day turns over (useToday), so "due" can't go stale.
  const backup = backupStatus(backupMeta, isEmpty, new Date());
  const dateWithYear = (d: Date) => (d.getFullYear() === new Date().getFullYear() ? shortDate(d) : `${shortDate(d)}, ${d.getFullYear()}`);
  // Passed by name, so it guards itself rather than trusting the card's
  // visibility: replace the garden ONLY if there's nothing to lose.
  const plantSampleData = () => {
    if (!isFreshGarden(state) || !setStateSafe(sampleState())) return;
    setViewYm(null);
  };
  // Until something is logged the score is a fixed default — no reading yet.
  const unjudged = nothingLoggedYet(state);
  const weather = weatherFor(derived.health, unjudged);
  // One button, placed by the breakpoint (phoneHeader): a 55px square pill
  // beside the weather on wider screens; on phones a 32px square at the end
  // of the month line.
  const themeButton = (
    <button className="mg-btn" onClick={cycleTheme} aria-label="Switch theme (day, night, or auto)"
      title={themeMode === "day" ? "Day garden — tap for night" : themeMode === "night" ? "Night garden — tap for auto" : "Auto: follows the clock, day 7am–7pm — tap for day"}
      style={{ background: C.card, border: `1.5px solid ${C.border}`, padding: 0, lineHeight: 1, cursor: "pointer", flexShrink: 0,
        ...(phoneHeader
          ? { width: 32, height: 32, borderRadius: 10, fontSize: 16 }
          : { width: 55, borderRadius: 18, fontSize: 20 }) }}>
      {themeMode === "day" ? "☀️" : themeMode === "night" ? "🌙" : "🌗"}
    </button>
  );
  // The full weather and streak cards: in the header on wider screens, at the
  // top of the Overview on phones.
  const weatherCards = (
    <>
      <div className="mg-card" style={{ padding: "8px 14px", display: "flex", gap: 8, alignItems: "center", ...(phoneHeader && { flexGrow: 1 }) }} title="Garden health — budget pace, saving, and logging habits">
        <span style={{ fontSize: 22 }}>{weather.icon}</span>
        <div>
          {/* Nothing logged: the 55 is a default, not a reading — no score. */}
          <div style={{ fontWeight: 700, fontSize: 14 }}>{weather.word}{!unjudged && ` · ${derived.health}/100`}</div>
          <div style={{ fontSize: 11.5, color: C.inkSoft }}>{weather.blurb}</div>
        </div>
      </div>
      <div className="mg-card" style={{ padding: "8px 14px", textAlign: "center", display: "flex", flexDirection: "column", justifyContent: "center" }} title="Days in a row you've logged something">
        <div style={{ fontWeight: 700, fontSize: 14 }}>🔥 {state.streak.count}</div>
        <div style={{ fontSize: 11, color: C.inkSoft }}>day streak</div>
      </div>
    </>
  );
  // Every other tab's stand-in for them on phones: one small pill that opens
  // the Overview, where the score is. It steps aside for "↩ today" on a past
  // month: the line can't hold both, and the weather is always today's.
  const weatherPill = phoneHeader && tab !== "overview" && !viewYm && (
    <button className="mg-btn mg-weather-pill" onClick={() => { pillTapped.current = true; switchTab("overview"); }}
      aria-label={`${weather.word}, ${state.streak.count}-day streak. Open the Overview`} title="Your garden's weather and streak. Tap for the Overview">
      <span>{weather.icon}{!wordlessPill && ` ${weather.word}`}</span>
      <span>🔥 {state.streak.count}</span>
    </button>
  );
  // Below the notices above a tab: a phone keeps one gap between all cards.
  const noticeGap = phoneHeader ? "var(--card-gap)" : 18;
  const navBtnStyle = (enabled: boolean) => ({
    border: "none", background: "transparent", cursor: enabled ? "pointer" : "default",
    color: C.inkSoft, fontWeight: 700, fontSize: 18, lineHeight: 1, padding: "0 6px",
    opacity: enabled ? 1 : 0.25,
    // mg-icon-btn's 32px square would push the header down and shove the
    // month label right (wrapping the header at some widths): a 24×24 square
    // (WCAG's floor) with −3px margins keeps the row exactly where the 18×18
    // glyph box had it.
    minWidth: 24, minHeight: 24, margin: "-3px",
  } as const);

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.ink, fontFamily: "'DM Sans', system-ui, sans-serif" }}>
      {/* ===== header ===== */}
      <header ref={headerRef} className="mg-header">
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          {/* Grows to fill its row so the month line spans the header — on
              phones the theme toggle sits at its far end. (Growth happens
              after wrapping, so where the row wraps doesn't change.) */}
          <div style={{ flexGrow: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 2, marginLeft: -6 }}>
              <button className="mg-btn mg-icon-btn" onClick={() => canPrev && goToMonth(months[shownIdx - 1])} disabled={!canPrev}
                aria-label="Previous month" style={navBtnStyle(canPrev)}>‹</button>
              <div style={{ fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", color: viewYm ? C.amber : C.inkSoft, fontWeight: 700 }}>
                {phoneHeader && shortMonth ? shortMonthLabel(shownYm) : monthLabel(shownYm, true)}
              </div>
              <button className="mg-btn mg-icon-btn" onClick={() => canNext && goToMonth(months[shownIdx + 1] ?? currentYm)} disabled={!canNext}
                aria-label="Next month" style={navBtnStyle(canNext)}>›</button>
              {viewYm && (
                <button className="mg-btn" onClick={() => setViewYm(null)}
                  style={{ marginLeft: 4, border: `1.5px solid ${C.amber}`, background: C.tintAmber, color: C.amber, borderRadius: 999, padding: "2px 10px", fontWeight: 700, fontSize: 11, cursor: "pointer" }}>
                  ↩ today
                </button>
              )}
              {/* Pushed to the far end of the line by its auto margin. */}
              {phoneHeader && (
                <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
                  {weatherPill}
                  {themeButton}
                </div>
              )}
            </div>
            <h1 style={{ fontFamily: "'Fraunces', serif", fontWeight: 900, fontSize: phoneHeader ? 28 : "clamp(30px, 5vw, 44px)", margin: phoneHeader ? "6px 0 0" : "2px 0 0", lineHeight: 1.05 }}>
              Money Garden
            </h1>
          </div>
          {/* stretch: the three take the tallest one's height (two lines of
              text: 55px unless the weather blurb wraps); the streak card
              centers its own content. The theme button's width is that usual
              55px so it reads as a square — aspect-ratio can't do it: flexbox
              sizes the width before stretch decides the height. */}
          {!phoneHeader && (
            <div style={{ display: "flex", gap: 10, alignItems: "stretch" }}>
              {themeButton}
              {weatherCards}
            </div>
          )}
        </div>

        {/* tabs — aria-current tells a screen reader which one is selected
            (sighted users see the pill); the emoji is aria-hidden so it
            reads "Overview", not "sun behind small cloud, Overview".
            The look lives in global.css (.mg-tab), not inline — inline
            styles outrank any stylesheet rule, media queries included. The
            row inside the nav does the laying out. */}
        <nav className="mg-tabs">
          <div className="mg-tabs-row" ref={tabRowRef}>
            {TABS.map((t) => (
              <button key={t.id} onClick={() => tapTab(t.id)} className="mg-tab mg-btn"
                aria-current={tab === t.id ? "page" : undefined}>
                <span aria-hidden="true" className="mg-tab-icon">{t.icon}</span>{t.label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {/* --tabbar-space (global.css) is the phone tab bar's footprint, unset
          on laptops: the shed scrolls clear of the bar, toasts float above it. */}
      <main ref={mainRef} className="mg-main">
        {/* Nothing is being saved: say so where it can't be missed, not
            only in the footer (CLAUDE.md: keep the disclosure visible). */}
        {note?.warn && (
          <div role="alert" className="mg-card" style={{ padding: "12px 16px", marginBottom: noticeGap, border: `1.5px solid ${C.tomato}`, color: C.tomato, fontWeight: 600, fontSize: 13.5, lineHeight: 1.5 }}>
            {note.text}
          </div>
        )}
        {phoneHeader && tab === "overview" && (
          <div ref={weatherCardsRef} className="mg-weather-cards" tabIndex={-1} role="group" aria-label="Your garden's weather and streak"
            style={{ display: "flex", gap: 10, alignItems: "stretch", marginBottom: "var(--card-gap)" }}>
            {weatherCards}
          </div>
        )}
        {isEmpty && (
          <div className="mg-card" style={{ padding: phoneHeader ? "var(--card-pad)" : 24, marginBottom: noticeGap, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={{ fontFamily: "'Fraunces', serif", fontWeight: 700, fontSize: 20 }}>Fresh soil 🌱</div>
              <div style={{ color: C.inkSoft, fontSize: 14 }}>Log your first expense or plant a goal — or explore with sample data first.</div>
            </div>
            <button className="mg-btn" onClick={plantSampleData}
              style={{ background: C.leaf, color: C.inkContrast, border: "none", borderRadius: 12, padding: "10px 18px", fontWeight: 700, cursor: "pointer" }}>
              Plant sample data
            </button>
          </div>
        )}

        {tab === "overview" && <Overview state={state} d={derived} view={monthView} setIncome={setIncome} goTo={(t) => switchTab(t as TabId)} goToDraws={goToDraws} />}
        {tab === "log" && <Log state={state} d={derived} view={monthView} today={today} addTransaction={addTransaction} deleteTransaction={deleteTransaction} updateTransaction={editTransaction} markNoSpend={markNoSpendDay} initialFilter={logPreset} />}
        {tab === "budgets" && <Budgets state={state} d={derived} view={monthView} today={today} setBudget={setBudget} addCommitment={addCommitment} deleteCommitment={deleteCommitment} logCommitmentPayment={logCommitmentPayment} updateCommitment={editCommitment} />}
        {tab === "garden" && <Garden state={state} monthlyExpenses={derived.monthlyExpenses} expensesBasis={derived.expensesBasis} addGoal={addGoal} waterGoal={waterGoal} deleteGoal={deleteGoal} updateGoal={editGoal} drawFromGoal={drawFromGoal} setupEmergencyFund={setupBarrel} />}
        {tab === "orchard" && <Orchard state={state} d={derived} setInvest={setInvest} addHolding={addHolding} updateHolding={updateHolding} deleteHolding={deleteHolding} waterOrchard={waterOrchard} />}
        {tab === "seasons" && <Seasons state={state} today={today} goToMonth={(ym) => { goToMonth(ym); setTab("overview"); }} />}
        {tab === "advice" && <Advice state={state} d={derived} showInstallTip={installPref !== "muted"} onMuteInstallTip={muteInstallTip} />}

        {/* ===== import confirm card ===== */}
        {pendingImport && (
          <section className="mg-card" style={{ marginTop: 24, padding: "var(--card-pad)", border: `1.5px solid ${C.marigold}` }}>
            <div style={{ fontFamily: "'Fraunces', serif", fontWeight: 700, fontSize: 18, marginBottom: 6 }}>Restore from backup? 🏦</div>
            <p style={{ margin: "0 0 6px", fontSize: 13.5, color: C.inkSoft }}>
              This backup contains <b className="mg-num" style={{ color: C.ink }}>{pendingImport.counts.transactions}</b> transactions · <b className="mg-num" style={{ color: C.ink }}>{pendingImport.counts.goals}</b> goals · <b className="mg-num" style={{ color: C.ink }}>{pendingImport.counts.commitments}</b> commitments · <b className="mg-num" style={{ color: C.ink }}>{pendingImport.counts.holdings}</b> holdings{pendingImport.exportedAt ? <> · exported {pendingImport.exportedAt}</> : null}.
            </p>
            <p style={{ margin: "0 0 12px", fontSize: 13.5, color: C.tomato, fontWeight: 600 }}>
              {/* An untouched built-in barrel isn't something you'd lose —
                  but a set-up or funded one is, so it counts. */}
              ⚠ Importing replaces your current garden ({state.transactions.length} transactions, {state.goals.filter((g) => !(g.isEmergency && g.target === 0 && g.saved === 0)).length} goals).
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="mg-btn" onClick={confirmImport}
                style={{ background: C.tomato, border: `1.5px solid ${C.tomato}`, borderRadius: 10, padding: "8px 16px", fontWeight: 700, fontSize: 13, color: C.inkContrast, cursor: "pointer" }}>
                Replace my garden
              </button>
              <button className="mg-btn" onClick={() => setPendingImport(null)}
                style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 10, padding: "8px 16px", fontWeight: 600, fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>
                Cancel
              </button>
            </div>
          </section>
        )}

        {/* ===== the shed — housekeeping ===== */}
        <footer style={{ marginTop: 28, paddingTop: 16, borderTop: `1.5px dashed ${C.border}`, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 12.5, color: C.inkSoft }}>
            🧰 The shed · {note && <span style={note.warn ? { color: C.tomato, fontWeight: 600 } : undefined}>{note.text} </span>}
            {backup.kind === "never" && <>No backup saved from this browser yet. </>}
            {backup.kind === "saved" && <>Last backup: {dateWithYear(backup.lastAt)}. </>}
            {backup.kind === "due" && (
              <span style={{ color: C.amber, fontWeight: 700 }}>
                🌾 Your garden has changes from {backup.days} days ago that aren't in a backup yet.{" "}
              </span>
            )}
            {backup.kind === "due" && backup.lastAt && <>Last backup: {dateWithYear(backup.lastAt)}. </>}
            Tap a logged entry in the Log to edit or delete it.
          </span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="mg-btn" onClick={saveBackup}
              style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 10, padding: "7px 14px", fontWeight: 600, fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>
              ⬇️ Save backup
            </button>
            <button className="mg-btn" onClick={() => importInput.current?.click()}
              style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 10, padding: "7px 14px", fontWeight: 600, fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>
              ⬆️ Import backup
            </button>
            <input ref={importInput} type="file" accept=".json,application/json" style={{ display: "none" }}
              onChange={(e) => {
                void onImportFile(e.target.files?.[0]);
                e.target.value = ""; // allow re-picking the same file
              }} />
            {/* Replanting overwrites the whole garden, so it two-steps like
                Start fresh (arm → 4s window → tomato confirm). */}
            {!isEmpty && (shed.armedId === "replant" ? (
              <button className="mg-btn" onClick={() => { if (!setStateSafe(sampleState())) return; shed.disarm(); setViewYm(null); showFromTop(); showToast("🌼 Sample garden replanted"); }}
                style={{ background: C.tomato, border: `1.5px solid ${C.tomato}`, borderRadius: 10, padding: "7px 14px", fontWeight: 700, fontSize: 13, color: C.inkContrast, cursor: "pointer" }}>
                Really replace everything with sample data?
              </button>
            ) : (
              <button className="mg-btn" onClick={() => shed.arm("replant")}
                style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 10, padding: "7px 14px", fontWeight: 600, fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>
                Replant sample data…
              </button>
            ))}
            {shed.armedId === "reset" ? (
              <button className="mg-btn" onClick={() => { if (!setStateSafe(emptyState())) return; shed.disarm(); setViewYm(null); setTab("overview"); showFromTop(); showToast("🍂 Fresh soil — everything cleared"); }}
                style={{ background: C.tomato, border: `1.5px solid ${C.tomato}`, borderRadius: 10, padding: "7px 14px", fontWeight: 700, fontSize: 13, color: C.inkContrast, cursor: "pointer" }}>
                Really erase everything?
              </button>
            ) : (
              <button className="mg-btn" onClick={() => shed.arm("reset")}
                style={{ background: "transparent", border: `1.5px solid ${C.border}`, borderRadius: 10, padding: "7px 14px", fontWeight: 600, fontSize: 13, color: C.inkSoft, cursor: "pointer" }}>
                Start fresh…
              </button>
            )}
          </div>
        </footer>
      </main>

      {/* The outer div is always there: screen readers announce what changes
          inside a role="status" they already know, and may skip a new one that
          arrives with its text. The inner box is new for every message (key).
          Centred by its margins, as wide as its words (up to 90vw). Not with
          left: 50% + translateX(-50%): that leaves only half the screen for the
          words, and mg-pop animates `transform` too, so a toast popped in off
          to the right and then jumped. pre-line keeps a message's line break. */}
      <div role="status">
      {toast && (
        <div key={toast.id} className="mg-toast" style={{
          whiteSpace: "pre-line", textAlign: "center",
          position: "fixed", bottom: "calc(22px + var(--tabbar-space, 0px))", left: 0, right: 0, margin: "0 auto", width: "fit-content",
          background: C.ink, color: C.inkContrast, padding: "12px 20px", borderRadius: 14,
          fontWeight: 600, boxShadow: `0 10px 30px ${C.shadow}`, animation: "mg-pop .25s ease", zIndex: 50, maxWidth: "90vw", overflowWrap: "anywhere",
        }}>{toast.msg}</div>
      )}
      </div>

      {/* ===== one-time install invitation (browser tabs only) =====
          Any dismissal — button, tapping outside, Escape — is permanent. */}
      {installPref === "show" && (
        <div ref={installRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Add Money Garden to your home screen"
          onClick={dismissInstall}
          style={{ position: "fixed", inset: 0, background: C.shadow, zIndex: 60, display: "grid", placeItems: "center", padding: 20, outline: "none" }}>
          <div className="mg-card" onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 400, padding: "26px 24px", display: "grid", gap: 10, justifyItems: "center", textAlign: "center", boxShadow: `0 18px 50px ${C.shadow}`, animation: "mg-pop .3s ease" }}>
            <div style={{ fontSize: 38, lineHeight: 1 }}>{isIOS() || isTouchDevice() ? "📲" : "🖥️"}</div>
            <div style={{ fontFamily: "'Fraunces', serif", fontWeight: 700, fontSize: 21 }}>Take the garden with you</div>
            <p style={{ margin: 0, fontSize: 14, color: C.inkSoft, lineHeight: 1.6 }}>
              {isIOS()
                ? <>Tap <b style={{ color: C.ink }}>Share</b> → <b style={{ color: C.ink }}>Add to Home Screen</b> for a full-screen app — it also keeps your garden safe from Safari's periodic storage cleanup.</>
                : isTouchDevice()
                  ? <>Install it from your browser menu — <b style={{ color: C.ink }}>Add to Home screen</b> or <b style={{ color: C.ink }}>Install app</b> — for a full-screen app that works offline.</>
                  : <>Look for the <b style={{ color: C.ink }}>install icon in the address bar</b> (Chrome/Edge) or <b style={{ color: C.ink }}>File → Add to Dock</b> (Safari) for a windowed app of its own.</>}
            </p>
            <button className="mg-btn" onClick={dismissInstall}
              style={{ marginTop: 6, background: C.leaf, color: C.inkContrast, border: "none", borderRadius: 12, padding: "10px 22px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
