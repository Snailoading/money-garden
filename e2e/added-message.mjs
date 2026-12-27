// Adding an entry always says so: "🍜 $12.50 added · Dining out · Today", with
// the streak on a second line when it grew. The ledger is in date order, so a
// backdated entry can land out of sight; the message says where it went.
// The clock is faked (noon on Tue, Dec 22, 2026).
import { chromium } from "playwright";
import { spawn, execSync } from "node:child_process";
import { SP, DIST, shot } from "./paths.mjs";
const PORT = 8167; const BASE = `http://127.0.0.1:${PORT}/`;
try { execSync(`lsof -tnP -iTCP:${PORT} -sTCP:LISTEN | xargs kill`, { stdio: "ignore" }); } catch {}
const server = spawn("python3", [`${SP}/server.py`, DIST, String(PORT)], { stdio: "ignore" });
const out = []; const check = (n, ok, d = "") => out.push(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`);

let browser;
try {
  let pid = null;
  for (let i = 0; i < 50 && pid === null; i++) { try { pid = Number(await (await fetch(BASE + "__pid")).text()); } catch { await new Promise((r) => setTimeout(r, 100)); } }
  if (pid !== server.pid) throw new Error("orphan server");
  browser = await chromium.launch();

  const errs = [];
  /** The Log tab, last tended yesterday with a streak of `count`. */
  const open = async ({ count = 3, width = 430, touch = true, init } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 932 }, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch, serviceWorkers: "block" });
    await ctx.addInitScript(() => { localStorage.setItem("money-garden:theme", "day"); localStorage.setItem("money-garden:install-hint", "muted"); });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage(); page.on("pageerror", (e) => errs.push(e.message)); page.setDefaultTimeout(5000);
    await page.clock.install({ time: new Date("2026-12-22T12:00:00") });
    await page.goto(BASE);
    await page.getByRole("button", { name: "Plant sample data", exact: true }).click();
    await page.waitForFunction(() => localStorage.getItem("money-garden:state-v1"));
    await page.evaluate((n) => {
      const k = "money-garden:state-v1"; const st = JSON.parse(localStorage.getItem(k));
      st.streak = { count: n, lastDate: "2026-12-21" }; localStorage.setItem(k, JSON.stringify(st));
    }, count);
    await page.reload(); await page.getByRole("button", { name: "Log", exact: true }).click();
    const toast = page.getByRole("status").locator(".mg-toast"); // a bubble inside the lasting status area
    const box = page.getByRole("region", { name: "Log an entry" });
    /** Fill the form in, add, and return what the message says. */
    const add = async ({ amount = "12.50", category, note, date, enter = false } = {}) => {
      await box.getByLabel("Amount").fill(amount);
      if (category) await box.getByLabel("Category").selectOption(category);
      if (date) await box.getByLabel("Date").fill(date);
      if (note) await box.getByLabel("Note (optional)").fill(note);
      if (enter) await box.getByLabel("Note (optional)").press("Enter");
      else await box.getByRole("button", { name: /^Add / }).click();
      await toast.waitFor(); return toast.innerText();
    };
    return { ctx, page, toast, box, add, focused: () => page.evaluate(() => document.activeElement.tagName) };
  };
  const STREAK = "🔥 4-day logging streak — keep it growing!";

  // 1. What it says.
  {
    const { ctx, page, box, toast, add } = await open();
    const first = await add({ category: "dining" });
    check("the first entry of the day: what was added, and the streak", first === `🍜 $12.50 added · Dining out · Today\n${STREAK}`, JSON.stringify(first));
    await toast.evaluate((t) => Promise.all(t.getAnimations().map((a) => a.finished))); await shot(page, "added-message");
    const again = await toast.elementHandle(); const area = await page.getByRole("status").elementHandle();
    const second = await add({ category: "dining" });
    check("the next one: no streak line, since it didn't grow", second === "🍜 $12.50 added · Dining out · Today", JSON.stringify(second));
    const third = await toast.elementHandle(); await add({ category: "dining" });
    check("the same entry again pops up again", !(await again.evaluate((e) => e.isConnected)) && !(await third.evaluate((e) => e.isConnected)));
    check("…inside the same status area, so screen readers announce it", await area.evaluate((e) => e.isConnected && e.textContent.includes("added")));
    const cases = [["2026-12-21", "Yesterday"], ["2026-11-27", "Fri, Nov 27"], ["2025-12-24", "Wed, Dec 24, 2025"]]; const wrong = [];
    for (const [date, says] of cases) { const t = await add({ category: "transport", amount: "3", date }); if (t !== `🚌 $3.00 added · Transport · ${says}`) wrong.push(t); }
    check("a backdated entry names its date, with the year when it's another", wrong.length === 0, wrong.join(" ; "));
    await box.getByRole("button", { name: "💵 Income" }).click();
    const income = await add({ amount: "4200", date: "2026-12-22" });
    check("income says Income", income === "💵 $4,200 added · Income · Today", JSON.stringify(income));
    // Each message gets its own full 3.2 seconds, whatever came before it.
    await page.clock.runFor(2500); await add({ amount: "5" }); await page.clock.runFor(2500);
    const stays = await toast.count(); await page.clock.runFor(1500);
    check("a second message isn't cut short by the first, then leaves on its own", stays === 1 && (await toast.count()) === 0, `${stays} → ${await toast.count()}`);
    await ctx.close();
  }
  {
    const { ctx, add } = await open({ count: 0 });
    const t = await add({ category: "fun" });
    check("day one of a streak isn't announced yet", t === "🎨 $12.50 added · Fun & hobbies · Today", JSON.stringify(t));
    await ctx.close();
  }
  {
    // An amount too big to save (1e400 = Infinity; Chrome blanks it, so fake it).
    const { ctx, page, add } = await open({ init: () => { const p = window.parseFloat; window.parseFloat = (s) => (s === "777" ? Infinity : p(s)); } });
    const n = () => page.evaluate(() => JSON.parse(localStorage.getItem("money-garden:state-v1")).transactions.length);
    const before = await n(); const t = await add({ amount: "777" });
    check("a refused amount never says added", !/added|🔥/.test(t) && (await n()) === before, JSON.stringify(t));
    await ctx.close();
  }

  // 2. Nothing in its way: a phone's keyboard closes; a laptop keeps typing.
  for (const touch of [true, false]) {
    const { ctx, add, focused } = await open({ touch });
    await add({ note: "Ramen", enter: true });
    check(touch ? "on a phone, no box keeps the keyboard open over the message" : "on a laptop, focus stays in the box for the next entry", (await focused()) === (touch ? "BODY" : "INPUT"), await focused());
    await ctx.close();
  }

  // 3. The longest message at every phone width: on screen, clear of the bar.
  {
    const { ctx, page, toast, add } = await open({ touch: false });
    const bad = [];
    // Hold the pop-in at its first frame: it must rise in place, not sideways.
    await page.addStyleTag({ content: ".mg-toast { animation-play-state: paused !important; }" });
    await add({ category: "subs", amount: "1234567", date: "2025-12-24" });
    const start = await toast.evaluate((t) => { const r = t.getBoundingClientRect(); return [t.getAnimations().length, r.left, innerWidth - r.right]; });
    check("it pops in already centred", start[0] === 1 && Math.abs(start[1] - start[2]) <= 1, start.join(", "));
    await toast.evaluate((t) => t.getAnimations().forEach((a) => a.finish()));
    for (let w = 320; w <= 1280; w += w < 520 ? 1 : 40) {
      await page.setViewportSize({ width: w, height: 932 });
      const m = await toast.evaluate((t) => {
        const r = t.getBoundingClientRect(); const bar = document.querySelector(".mg-tabs").getBoundingClientRect(); const fixed = innerWidth < 480;
        // Beside the bubble, taps reach the page; over it, the bubble is on top.
        const y = r.top + r.height / 2, hit = (x, at) => Boolean(document.elementFromPoint(x, at)?.closest(".mg-toast"));
        const taps = !hit(r.left - 3, y) && !hit(r.right + 3, y) && hit(innerWidth / 2, y);
        const front = Number(getComputedStyle(t).zIndex) > (Number(getComputedStyle(document.querySelector(".mg-tabs")).zIndex) || 0);
        return { taps, front, left: r.left, right: innerWidth - r.right, clear: !fixed || r.bottom <= bar.top };
      });
      if (m.left < 10 || Math.abs(m.left - m.right) > 1 || !m.clear || !m.taps || !m.front) bad.push(`${w} ${JSON.stringify(m)}`);
    }
    check("the longest message stays on screen, centred, above the tab bar", bad.length === 0, bad.slice(0, 2).join(" ; "));
    // A name without spaces breaks inside the bubble.
    await page.setViewportSize({ width: 320, height: 932 });
    const spill = await toast.evaluate((t) => { const was = t.textContent; t.textContent = `🌸 "${"W".repeat(60)}" is in full bloom`; const over = t.scrollWidth - t.clientWidth; t.textContent = was; return over; });
    check("a long name without spaces stays inside the message", spill <= 0, `${spill}px over`);
    await page.setViewportSize({ width: 430, height: 932 }); await page.clock.runFor(4000);
    await add({ category: "dining", date: "2026-12-22" });
    const wide = await toast.evaluate((t) => ({ w: t.getBoundingClientRect().width, h: t.getBoundingClientRect().height }));
    check("a usual message fits on one line at 430px, no wider than its words", wide.h < 60 && wide.w < 340, JSON.stringify(wide));
    await ctx.close();
  }
  check("no page errors", errs.length === 0, errs.join(" | "));
} catch (e) { out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 3).join(" | ")); } finally {
  await browser?.close().catch(() => {}); server.kill(); console.log(out.join("\n"));
  process.exitCode = out.length && out.every((l) => l.startsWith("PASS")) ? 0 : 1;
}
