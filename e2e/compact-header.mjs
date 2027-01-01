// The phone's compact header (v0.18.15). The month line also holds a small
// weather + streak pill that opens the Overview, where the full cards live.
// The pill steps aside on the Overview (the cards are right below) and on a
// past month ("↩ today" takes its place). Narrow phones get a short month,
// the narrowest lose the weather's word. Page margins and card padding are
// slimmer on phones. Laptops (480px and up) keep the full cards in the header.
import { chromium } from "playwright";
import { spawn, execSync } from "node:child_process";
import { SP, DIST, shot } from "./paths.mjs";
const PORT = 8168; const BASE = `http://127.0.0.1:${PORT}/`;
try { execSync(`lsof -tnP -iTCP:${PORT} -sTCP:LISTEN | xargs kill`, { stdio: "ignore" }); } catch {}
const server = spawn("python3", [`${SP}/server.py`, DIST, String(PORT)], { stdio: "ignore" });
const out = []; const check = (n, ok, d = "") => out.push(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`);
const TABS = ["Overview", "Log", "Budgets", "Garden", "Orchard", "Seasons", "Advice"];
let browser;
try {
  let pid = null;
  for (let i = 0; i < 50 && pid === null; i++) { try { pid = Number(await (await fetch(BASE + "__pid")).text()); } catch { await new Promise((r) => setTimeout(r, 100)); } }
  if (pid !== server.pid) throw new Error("orphan server");
  browser = await chromium.launch();

  // September: the longest month name, so the tightest month line.
  const open = async (width, garden) => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { localStorage.setItem("money-garden:install-hint", "muted"); localStorage.setItem("money-garden:theme", "day"); });
    const page = await ctx.newPage(); page.setDefaultTimeout(5000);
    page.errs = []; page.on("pageerror", (e) => page.errs.push(e.message));
    await page.clock.setFixedTime(new Date("2026-09-22T12:00:00"));
    await page.goto(BASE); await page.getByText("Money Garden", { exact: true }).waitFor();
    if (garden !== "fresh") {
      await page.getByRole("button", { name: "Plant sample data", exact: true }).click();
      await page.getByText("Saved", { exact: true }).waitFor();
      await page.evaluate((overcast) => {
        const k = "money-garden:state-v1", st = JSON.parse(localStorage.getItem(k));
        st.streak = { count: overcast ? 365 : 3, lastDate: "2026-09-21" };
        // Over budget and nothing saved: an Overcast sky.
        if (overcast) st.transactions = [{ id: "a", type: "expense", amount: 3000, category: "shopping", note: "", date: "2026-09-10" }];
        localStorage.setItem(k, JSON.stringify(st));
      }, garden === "overcast");
      await page.reload(); await page.getByText("Saved", { exact: true }).waitFor();
    }
    await page.evaluate(() => document.fonts.ready);
    return page;
  };
  const goTab = (page, t) => page.locator("nav").getByRole("button", { name: t, exact: true }).click();
  const pillOf = (page) => page.locator("header button", { hasText: "🔥" });
  const cardsOf = (page) => page.locator('[title^="Garden health"]');
  const words = async (l) => (await l.innerText()).replace(/\s+/g, " ").trim();

  const phone = async () => {
    const page = await open(430, "sample");
    // The full card's "Fair · 76/100" tells us what the pill should say.
    const [icon, word] = (await words(cardsOf(page))).split(" ");
    check("Overview: the full weather and streak cards, once, and no pill",
      (await cardsOf(page).count()) === 1 && (await page.getByText("day streak").count()) === 1 && (await pillOf(page).count()) === 0);
    const box = () => page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return [r("h1").top, r("header").height].map((n) => n.toFixed(1)).join("/"); });
    const boxes = { Overview: await box() }; const bad = [];
    for (const t of TABS.slice(1)) {
      await goTab(page, t); await pillOf(page).waitFor();
      const text = await words(pillOf(page));
      if (text !== `${icon} ${word} 🔥 3` || (await cardsOf(page).count()) !== 0) bad.push(`${t}: ${text}`);
      boxes[t] = await box();
    }
    check("every other tab: the pill says the weather's word and the streak, no score, and no full cards", bad.length === 0, bad.join("; ") || `${icon} ${word} 🔥 3`);
    check("the header is the same height on every tab", new Set(Object.values(boxes)).size === 1, JSON.stringify(boxes));
    const row = await page.evaluate(() => {
      const p = document.querySelector(".mg-weather-pill").getBoundingClientRect(), t = document.querySelector('[aria-label^="Switch theme"]').getBoundingClientRect();
      return { p: [p.top, p.height], t: [t.top, t.height], gap: t.left - p.right };
    });
    check("the pill is level with the theme button, 32px tall, 8px apart", String(row.p) === String(row.t) && row.p[1] === 32 && Math.abs(row.gap - 8) < 0.5, JSON.stringify(row));

    // A past month.
    await page.getByRole("button", { name: "Previous month" }).click();
    await page.getByRole("button", { name: "↩ today" }).waitFor();
    check("a past month: ↩ today, no pill", (await pillOf(page).count()) === 0);
    await page.getByRole("button", { name: "↩ today" }).click();
    await pillOf(page).waitFor();
    check("back to today: the pill returns", (await page.getByRole("button", { name: "↩ today" }).count()) === 0);

    // Opening the Overview with it.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: `${word}, 3-day streak. Open the Overview`, exact: true }).click();
    await cardsOf(page).waitFor();
    const after = await page.evaluate(() => ({ tab: document.querySelector('nav [aria-current="page"]').textContent, focus: document.activeElement.getAttribute("aria-label"), has: document.activeElement.textContent.includes("/100") }));
    check("the pill opens the Overview and hands focus to the full cards", after.tab.endsWith("Overview") && after.focus === "Your garden's weather and streak" && after.has, JSON.stringify(after));
    await goTab(page, "Log"); await goTab(page, "Overview");
    check("the tab bar keeps its own focus (only the pill moves it)", await page.evaluate(() => document.activeElement.textContent.endsWith("Overview")));
    check("no page errors (sample)", page.errs.length === 0, page.errs.join(" | "));
    await shot(page, "compact-header-430-overview");
  };

  // Every phone width with the longest month and the longest pills: nothing
  // touches, wraps or sticks out, and the switches happen where they should.
  const sweep = async (garden, word, n) => {
    const page = await open(430, garden); await goTab(page, "Log"); await pillOf(page).waitFor();
    const bad = []; let tightest = [1e9, 0];
    for (let w = 320; w < 480; w++) {
      await page.setViewportSize({ width: w, height: 900 });
      // Two frames, so React has re-rendered: read at once, the page could
      // still show the previous width's text, and a breakpoint that is 1px
      // off passed.
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const want = { month: w < 400 ? "Sep 2026" : "September 2026", pill: w < 350 ? `🔥 ${n}` : `${word} 🔥 ${n}` };
      const m = () => page.evaluate(() => {
        const pill = document.querySelector(".mg-weather-pill"), next = document.querySelector('[aria-label="Next month"]'), label = next.previousElementSibling;
        const theme = document.querySelector('[aria-label^="Switch theme"]').getBoundingClientRect(), p = pill.getBoundingClientRect();
        return { month: label.textContent, pill: pill.innerText.replace(/\s+/g, " ").trim().replace(/^\S+ /, ""), name: pill.getAttribute("aria-label"),
          gap: p.left - next.getBoundingClientRect().right, labelH: label.getBoundingClientRect().height, pillH: p.height, clip: pill.scrollWidth - pill.clientWidth,
          end: innerWidth - theme.right, over: document.documentElement.scrollWidth - innerWidth };
      });
      // A slow machine may need a little longer.
      let r = await m();
      for (let i = 0; i < 20 && (r.month !== want.month || r.pill !== want.pill); i++) { await page.waitForTimeout(20); r = await m(); }
      if (r.gap < tightest[0]) tightest = [r.gap, w];
      if (r.month !== want.month || r.pill !== want.pill || !r.name.startsWith(`${word}, ${n}-day streak`) || r.gap < 6 || r.labelH > 20 || r.pillH !== 32 || r.clip > 0 || Math.abs(r.end - 12) > 0.5 || r.over > 0) bad.push(`${w}: ${JSON.stringify(r)}`);
    }
    check(`320–479px, "${word} 🔥 ${n}" in September: fits the line, short month below 400, no word below 350`, bad.length === 0, bad.length ? `${bad.length} widths, e.g. ${bad[0]}` : `tightest gap ${tightest[0].toFixed(1)}px at ${tightest[1]}px`);
    check(`no page errors (${garden})`, page.errs.length === 0, page.errs.join(" | "));
  };

  // A past month never wraps either, at the narrowest phone.
  const past = async () => {
    const page = await open(320, "sample"); await goTab(page, "Log");
    await page.getByRole("button", { name: "Previous month" }).click(); await page.getByRole("button", { name: "↩ today" }).waitFor();
    const r = await page.evaluate(() => { const b = [...document.querySelectorAll("header button")].find((x) => x.textContent.includes("today")).getBoundingClientRect(), t = document.querySelector('[aria-label^="Switch theme"]').getBoundingClientRect(); return { gap: t.left - b.right, h: b.height, over: document.documentElement.scrollWidth - innerWidth }; });
    check("320px, a past month: ↩ today fits beside the theme button", r.gap >= 6 && r.h < 26 && r.over <= 0, JSON.stringify(r));
  };

  // Margins and padding, on every tab, either side of the breakpoint.
  const spacing = async (width, x, pad) => {
    const page = await open(width, "sample"); const bad = []; let cards = 0;
    for (const t of TABS) {
      await goTab(page, t); await page.waitForTimeout(50);
      const r = await page.evaluate(() => {
        const main = document.querySelector("main"), mx = main.getBoundingClientRect().left + parseFloat(getComputedStyle(main).paddingLeft) - Math.max(0, (innerWidth - 980) / 2);
        const hx = document.querySelector("h1").getBoundingClientRect().left - Math.max(0, (innerWidth - 980) / 2);
        return { mx, hx, over: document.documentElement.scrollWidth - innerWidth, pads: [...document.querySelectorAll("main section.mg-card")].filter((c) => c.style.padding).map((c) => parseFloat(getComputedStyle(c).paddingLeft)) };
      });
      cards += r.pads.length;
      if (r.mx !== x || Math.abs(r.hx - x) > 0.5 || r.over > 0 || !r.pads.length || r.pads.some((p) => !pad.includes(p))) bad.push(`${t}: ${JSON.stringify(r)}`);
    }
    check(`${width}px: ${x}px page margin and ${pad.join("/")}px card padding on every tab`, bad.length === 0, bad[0] ?? `${cards} cards`);
    // The hero's hills reach both edges of their card.
    await goTab(page, "Overview");
    const hills = await page.evaluate(() => { const s = document.querySelector('svg[viewBox="0 0 980 70"]').getBoundingClientRect(), c = document.querySelector('svg[viewBox="0 0 980 70"]').parentElement; const b = c.getBoundingClientRect(); return [s.left - b.left - c.clientLeft, b.right - c.clientLeft - s.right]; });
    check(`${width}px: the hero's hills reach both edges of the card`, hills.every((h) => Math.abs(h) < 0.6), hills.map((h) => h.toFixed(1)).join("/"));
    return page;
  };
  // One gap between all cards on a phone. A fresh garden has the most blocks
  // on the Overview: weather, "Fresh soil", then the tab's own cards.
  const gaps = async (garden) => {
    const page = await open(430, garden); const seen = {};
    // The Advice cards slide in one by one: no animation, so they are in place.
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const t of TABS) {
      await goTab(page, t); await page.waitForTimeout(50);
      seen[t] = await page.evaluate(() => {
        // Stacked blocks: every card, and the row of weather cards as one.
        const all = [...document.querySelectorAll("main .mg-weather-cards, main .mg-card")].filter((c) => !c.parentElement.closest(".mg-weather-cards, .mg-card"));
        const r = all.map((c) => c.getBoundingClientRect());
        return r.slice(1).map((b, i) => Math.round((b.top - r[i].bottom) * 10) / 10);
      });
    }
    const list = Object.values(seen).flat();
    check(`430px, ${garden} garden: 12px between all cards, on every tab`, list.length >= 10 && list.every((g) => g === 12), JSON.stringify(seen));
  };
  const laptop = async (width) => {
    const page = await spacing(width, 20, [20, 18, 26]); const bad = [];
    for (const t of TABS) { await goTab(page, t); await page.waitForTimeout(30); if ((await page.locator('header [title^="Garden health"]').count()) !== 1 || (await cardsOf(page).count()) !== 1 || (await page.locator(".mg-weather-pill").count()) !== 0) bad.push(t); }
    check(`${width}px: the full cards stay in the header on every tab, no pill`, bad.length === 0, bad.join(", "));
  };

  await Promise.all([phone(), sweep("fresh", "New garden", 0), sweep("overcast", "Overcast", 365), past(), gaps("fresh"), gaps("sample"), spacing(430, 12, [16]), spacing(479, 12, [16]), laptop(480), laptop(1280)]);
  await browser.close();
} catch (e) { out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 3).join(" | ")); } finally {
  await browser?.close().catch(() => {}); server.kill(); console.log(out.join("\n"));
  process.exitCode = out.length && out.every((l) => l.startsWith("PASS")) ? 0 : 1;
}
