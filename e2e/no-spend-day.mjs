// Today's line on top of the ledger: "Today nothing logged yet" with the
// 🌵 No-spend day button (it used to sit in the entry form). It shows only
// while it's true and useful: this month, search closed, today not tended.
// Also the entry form's Add button: full width on a phone, always readable.
// The clock is faked (noon on Tue, Dec 22, 2026).
import { chromium } from "playwright";
import { spawn, execSync } from "node:child_process";
import { SP, DIST, shot } from "./paths.mjs";
const PORT = 8166; const BASE = `http://127.0.0.1:${PORT}/`;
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
  const tx = (id, date, note, over = {}) => ({ id, type: "expense", amount: 5, category: "dining", note, date, ...over });
  const LIST = [tx("lunch", "2026-12-21", "Lunch"), tx("coffee", "2026-12-21", "Coffee"), tx("bus", "2026-12-20", "Bus"), tx("nov", "2026-11-30", "Last of November")];
  /** The Log tab of a garden with these entries, last tended on `last`. */
  const open = async ({ list = LIST, last = "2026-12-21", at = "2026-12-22T12:00:00", width = 430, touch = true, theme = "day" } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 932 }, deviceScaleFactor: 2, hasTouch: touch, serviceWorkers: "block" });
    await ctx.addInitScript((t) => {
      localStorage.setItem("money-garden:theme", t); localStorage.setItem("money-garden:install-hint", "muted");
    }, theme);
    const page = await ctx.newPage(); page.on("pageerror", (e) => errs.push(e.message)); page.setDefaultTimeout(5000);
    await page.clock.install({ time: new Date(at) });
    await page.goto(BASE);
    // A real, complete garden to put the entries in.
    await page.getByRole("button", { name: "Plant sample data", exact: true }).click();
    await page.waitForFunction(() => localStorage.getItem("money-garden:state-v1"));
    await page.evaluate(([txs, lastDate]) => {
      const k = "money-garden:state-v1"; const st = JSON.parse(localStorage.getItem(k));
      st.transactions = txs; st.streak = { count: 3, lastDate }; localStorage.setItem(k, JSON.stringify(st));
    }, [list, last]);
    await page.reload();
    await page.getByRole("button", { name: "Log", exact: true }).click();
    await page.getByRole("heading", { name: "This month's ledger" }).waitFor();
    await page.waitForTimeout(450); // the list ignores taps for 0.4s after the tab opens (double-taps)
    const button = page.getByRole("button", { name: "🌵 No-spend day", exact: true });
    return {
      ctx, page, button,
      lines: () => button.count(),
      headings: () => page.locator("main h3").allInnerTexts(),
      stored: () => page.evaluate(() => JSON.parse(localStorage.getItem("money-garden:state-v1"))),
      focused: () => page.evaluate(() => { const e = document.activeElement; return `${e.tagName} ${getComputedStyle(e).outlineStyle}`; }),
    };
  };

  // 1. The line, and one tap on it.
  {
    const { ctx, page, button, lines, headings, stored, focused } = await open();
    const text = (await page.locator(".mg-today").innerText()).replace(/\s+/g, " ");
    check("today's line is on top of the ledger", text === "Today nothing logged yet 🌵 No-spend day" && (await headings()).join() === "Today,Yesterday,Sun, Dec 20", `${text} | ${(await headings()).join(" | ")}`);
    const above = await page.evaluate(() => document.querySelector(".mg-today").getBoundingClientRect().bottom <= document.querySelector("li.mg-row").getBoundingClientRect().top);
    check("…above the first entry, and nowhere in the entry form", above && (await lines()) === 1);
    await shot(page, "no-spend-day");
    const before = await stored(); const b = await button.boundingBox();
    // Tapped twice, fast, near the button's lower edge: an entry moves up there.
    const spot = [b.x + b.width / 2, b.y + b.height - 3];
    for (let i = 0; i < 2; i++) {
      await page.evaluate(([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })), spot);
      await page.waitForTimeout(100);
    }
    const under = await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y).closest(".mg-entry")), spot);
    await page.getByText("🌵 A no-spend day — the garden rests.").waitFor();
    const after = await stored();
    check("one tap: the streak grows and no entry is invented", after.streak.count === 4 && after.streak.lastDate === "2026-12-22" && JSON.stringify(after.transactions) === JSON.stringify(before.transactions), JSON.stringify(after.streak));
    check("…and the line has gone", (await lines()) === 0 && (await headings())[0] === "Yesterday");
    check("a quick second tap opens nothing, though an entry is now under it", under && (await page.locator(".mg-entry-form").count()) === 0);
    await page.reload(); await page.getByRole("button", { name: "Log", exact: true }).click(); await page.locator("li.mg-row").first().waitFor();
    check("…and it stays gone after a reload", (await lines()) === 0);
    await ctx.close();
  }
  {
    const { ctx, page, button, focused } = await open();
    await button.tap(); await button.waitFor({ state: "detached" });
    check("after a tap, focus is on the ledger's title with no ring", (await focused()) === "H2 none", await focused());
    await ctx.close();
  }
  {
    const { ctx, page, button, focused } = await open({ touch: false, width: 1280 });
    await button.focus(); await page.keyboard.press("Enter"); await button.waitFor({ state: "detached" });
    check("from the keyboard, the title shows a ring", (await focused()) === "H2 solid", await focused());
    await ctx.close();
  }

  // 2. Only where and while it's true.
  {
    const { ctx, page, button, lines, stored } = await open();
    check("the entry form has a name, though its heading is gone", (await page.getByRole("region", { name: "Log an entry" }).getByPlaceholder("0.00").count()) === 1);
    await page.getByRole("button", { name: "Previous month" }).click(); await page.getByText("November's ledger", { exact: true }).waitFor();
    check("not in a past month", (await lines()) === 0);
    await page.getByRole("button", { name: "Next month" }).click(); await button.waitFor();
    await page.getByRole("button", { name: "Search the ledger" }).click(); await page.waitForTimeout(100);
    check("not while searching", (await lines()) === 0);
    await page.getByRole("button", { name: "Close search" }).click(); await button.waitFor();
    // …right under the ✕ that closed it: a double-tap there must not mark the
    // day, since that can't be undone. Straight at the button, right away.
    await page.waitForTimeout(450);
    await page.getByRole("button", { name: "Search the ledger" }).click(); await page.waitForTimeout(100);
    await page.getByRole("button", { name: "Close search" }).evaluate((x) => x.click());
    await button.waitFor(); await button.evaluate((b) => b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })));
    await page.waitForTimeout(100);
    check("a double-tap on Close search doesn't mark a no-spend day", (await stored()).streak.lastDate === "2026-12-21" && (await lines()) === 1);
    check("back once the search is closed", (await lines()) === 1 && (await page.evaluate(() => document.activeElement.tagName)) !== "H2");
    await page.getByPlaceholder("0.00").fill("4"); await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.locator("li.mg-row").nth(3).waitFor();
    check("an entry for today takes its place", (await lines()) === 0 && (await page.locator("main h3").allInnerTexts()).filter((t) => t === "Today").length === 1);
    await ctx.close();
  }
  {
    // Editing doesn't tend the garden, so the streak still says yesterday.
    const { ctx, page, lines, headings } = await open({ list: [tx("moved", "2026-12-22", "Moved to today"), ...LIST] });
    check("never beside an entry dated today", (await lines()) === 0 && (await headings()).join("|").startsWith("Today|Yesterday"), (await headings()).join(" | "));
    await ctx.close();
  }
  for (const [name, list] of [["a month without entries", [tx("nov", "2026-11-30", "Last of November")]], ["an empty journal", []]]) {
    const { ctx, page, button, lines, stored } = await open({ list });
    const shown = (await lines()) === 1 && await page.getByText("Nothing logged yet this month.").isVisible();
    await button.tap(); await button.waitFor({ state: "detached" });
    check(`${name}: the line is there and works`, shown && (await stored()).streak.lastDate === "2026-12-22");
    await ctx.close();
  }
  {
    // Overview's "Log one" opens this tab; 🌵 can appear right under it.
    const { ctx, page, button, stored } = await open({ list: [] });
    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await page.getByRole("button", { name: "Log one", exact: true }).evaluate((b) => b.click());
    await button.waitFor(); await button.evaluate((b) => b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })));
    await page.waitForTimeout(100);
    check("a double-tap on Overview's Log one doesn't mark a no-spend day", (await stored()).streak.lastDate === "2026-12-21" && (await button.count()) === 1);
    await ctx.close();
  }
  {
    // Left open past midnight: a new day, nothing logged yet.
    const { ctx, page, button, lines, focused } = await open({ last: "2026-12-22", at: "2026-12-22T23:59:30" });
    const tended = await lines();
    await page.clock.runFor(60_000); await button.waitFor();
    check("it comes back at midnight, by itself", tended === 0 && (await lines()) === 1, await focused());
    await ctx.close();
  }

  {
    // Asleep at midnight: the tap counts for the new day, while the screen
    // still shows the old one, so the line stays until the screen catches up.
    // That must not pull focus out of the box you've moved on to.
    const { ctx, page, button, stored } = await open();
    await page.clock.setSystemTime(new Date("2026-12-23T07:30:00"));
    await button.evaluate((b) => b.click()); await page.waitForTimeout(100);
    const stale = (await button.count()) === 1 && (await stored()).streak.lastDate === "2026-12-23";
    await page.getByPlaceholder("0.00").focus();
    await page.clock.runFor(13 * 3_600_000); await page.waitForTimeout(100);
    const gone = (await button.count()) === 0;
    const on = await page.evaluate(() => document.activeElement.getAttribute("placeholder"));
    check("a line that goes later doesn't take focus from a box", stale && gone && on === "0.00", `line kept: ${stale}, gone later: ${gone}, focus: ${on}`);
    await ctx.close();
  }

  // 3. The entry form and the line, at every width.
  for (const theme of ["day", "night"]) {
    const { ctx, page } = await open({ theme });
    const add = page.getByRole("button", { name: "Add expense", exact: true });
    const ratio = () => add.evaluate((el) => {
      const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const s = getComputedStyle(el); const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05);
    });
    const idle = await ratio(); const box = await add.boundingBox();
    await page.getByPlaceholder("0.00").fill("4"); const ready = await ratio(); const box2 = await add.boundingBox();
    check(`${theme}: Add is readable before and after an amount is typed`, idle >= 4.5 && ready >= 4.5, `${idle.toFixed(2)}, ${ready.toFixed(2)}`);
    check(`${theme}: …and keeps its size`, box.height === box2.height && box.width === box2.width && box.height >= 40, `${box.width}×${box.height}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(); const bad = [];
    for (let w = 320; w <= 1280; w += w < 520 ? 1 : 40) {
      await page.setViewportSize({ width: w, height: 932 });
      const m = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const line = r(".mg-today"), btn = r(".mg-today button"), words = r(".mg-today > div"), h = r(".mg-today h3").height, add = r(".mg-add");
        const grid = document.querySelector(".mg-add").previousElementSibling; const g = grid.getBoundingClientRect();
        const amount = document.querySelector("li.mg-row b").getBoundingClientRect();
        return { overflow: document.documentElement.scrollWidth > innerWidth, btnH: btn.height, clear: words.right <= btn.left, rows: Math.round(words.height / h), align: Math.abs(btn.right - amount.right) < 1 && line.width > 0, full: Math.abs(add.width - g.width) < 1, cols: getComputedStyle(grid).gridTemplateColumns.split(" ").length };
      });
      if (m.overflow || m.btnH !== 36 || m.rows > (w < 340 ? 3 : w < 390 ? 2 : 1) || !m.clear || !m.align || m.full !== (w < 480) || (w >= 400 && w < 480 && m.cols !== 2)) bad.push(`${w} ${JSON.stringify(m)}`);
    }
    check("line and Add button sit right at every width (Add is full width below 480px)", bad.length === 0, bad.slice(0, 2).join(" ; "));
    await ctx.close();
  }
  check("no page errors", errs.length === 0, errs.join(" | "));
} catch (e) { out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 3).join(" | ")); } finally {
  await browser?.close().catch(() => {}); server.kill(); console.log(out.join("\n"));
  process.exitCode = out.length && out.every((l) => l.startsWith("PASS")) ? 0 : 1;
}
