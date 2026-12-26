// The ledger groups its entries under a heading for every date, newest date
// first: Today, Yesterday, then "Sun, Dec 20". Before, rows kept the order
// they were logged in, so a backdated entry sat on top of today's. The order
// is for display only — the saved garden is never reordered.
// The clock is faked (noon on Tue, Dec 22, 2026), so headings are exact.
import { chromium } from "playwright";
import { spawn, execSync } from "node:child_process";
import { SP, DIST, shot } from "./paths.mjs";
const PORT = 8164; const BASE = `http://127.0.0.1:${PORT}/`;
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
  /** The Log tab of a garden holding exactly these entries (stored newest-logged first). */
  const open = async (transactions, at = "2026-12-22T12:00:00") => {
    const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      localStorage.setItem("money-garden:theme", "day"); localStorage.setItem("money-garden:install-hint", "muted");
    });
    const page = await ctx.newPage(); page.on("pageerror", (e) => errs.push(e.message)); page.setDefaultTimeout(5000);
    await page.clock.install({ time: new Date(at) });
    await page.goto(BASE);
    // A real, complete garden to put the entries in.
    await page.getByRole("button", { name: "Plant sample data", exact: true }).click();
    await page.waitForFunction(() => localStorage.getItem("money-garden:state-v1"));
    await page.evaluate((txs) => {
      const k = "money-garden:state-v1"; const st = JSON.parse(localStorage.getItem(k));
      st.transactions = txs; localStorage.setItem(k, JSON.stringify(st));
    }, transactions);
    await page.reload();
    await page.getByRole("button", { name: "Log", exact: true }).click();
    await page.waitForTimeout(450); // the list ignores taps for 0.4s after the tab opens (double-taps)
    await page.locator("li.mg-row").first().waitFor();
    return { ctx, page };
  };
  /** What the ledger shows, top to bottom: "# Today" for a heading, else the entry's title. */
  const ledger = (page) => page.evaluate(() =>
    [...document.querySelectorAll("main h3, main li.mg-row")].map((el) => el.matches("h3") ? `# ${el.textContent}` : el.querySelector(".mg-entry").children[1].firstElementChild.textContent));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const storedIds = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("money-garden:state-v1")).transactions.map((t) => t.id));

  // 1. Order and headings. Stored newest-logged first: "Forgotten bus" was
  //    logged last but happened on the 20th.
  const month = [
    tx("bus", "2026-12-20", "Forgotten bus", { category: "transport" }),
    tx("lunch", "2026-12-22", "Lunch"), tx("coffee", "2026-12-22", "Coffee"),
    tx("shop", "2026-12-21", "Weekly shop", { category: "groceries" }),
    tx("cinema", "2026-12-20", "Cinema", { category: "fun" }),
    tx("pay", "2026-12-01", "Paycheck", { type: "income", category: "other", amount: 4200 }),
    tx("nov", "2026-11-30", "Last of November"), tx("old", "2025-12-22", "A year ago"),
  ];
  {
    const { ctx, page } = await open(month);
    const seen = await ledger(page);
    check("newest date first, a heading per date, same-day entries newest logged first",
      same(seen, ["# Today", "Lunch", "Coffee", "# Yesterday", "Weekly shop", "# Sun, Dec 20", "Forgotten bus", "Cinema", "# Tue, Dec 1", "Paycheck"]), seen.join(" | "));
    const texts = await page.locator("li.mg-row").allInnerTexts();
    check("rows no longer repeat the date, and keep their category", texts.length === 6 && texts.every((t) => !/Dec \d/.test(t)) && /Dining out/.test(texts[0]), texts[0].replace(/\s+/g, " "));
    const label = await page.locator("li.mg-row").first().getByRole("button").getAttribute("aria-label");
    check("the spoken label still says the date", label === "Edit Lunch, −$5.00, Dec 22", label);
    await shot(page, "ledger-days");

    // A backdated entry joins its own day, on top of that day's entries.
    await page.getByPlaceholder("0.00").fill("9");
    await page.getByPlaceholder("Ramen with Sam").fill("Late receipt");
    await page.locator('input[type="date"]').first().fill("2026-12-21");
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.locator("li.mg-row", { hasText: "Late receipt" }).waitFor();
    const after = await ledger(page); const y = after.indexOf("# Yesterday");
    check("a backdated entry lands under its own date", same(after.slice(y, y + 3), ["# Yesterday", "Late receipt", "Weekly shop"]), after.join(" | "));
    const ids = await storedIds(page);
    check("the saved order is untouched (new entry in front, the rest as they were)", same(ids.slice(1), month.map((t) => t.id)), ids.join(","));

    // A date change moves the entry to its new day.
    const row = page.locator("li.mg-row", { hasText: "Lunch" });
    await row.getByRole("button", { name: /^Edit / }).click();
    const form = page.locator("li").filter({ has: page.getByRole("button", { name: "Save", exact: true }) });
    await form.getByLabel("Note").fill("Lunch with Mei");
    await form.getByLabel("Date").fill("2026-12-10");
    await page.waitForTimeout(450); // the list ignores taps for 0.4s after opening (double-taps)
    await form.getByRole("button", { name: "Save", exact: true }).click();
    await form.waitFor({ state: "detached" });
    const moved = await ledger(page); const at = moved.indexOf("# Thu, Dec 10");
    check("changing an entry's date moves it under that date", at > 0 && moved[at + 1] === "Lunch with Mei" && moved.filter((x) => x.startsWith("Lunch")).length === 1, moved.join(" | "));
    await ctx.close();
  }

  // 2. A past month: plain dates, no Today or Yesterday.
  {
    const { ctx, page } = await open(month);
    await page.getByRole("button", { name: /previous month/i }).click();
    await page.getByText("November's ledger", { exact: true }).waitFor();
    const seen = await ledger(page);
    check("a past month's headings are plain dates", same(seen, ["# Mon, Nov 30", "Last of November"]), seen.join(" | "));
    await ctx.close();
  }

  // 3. A date search crosses months and years: headings carry the year.
  {
    const { ctx, page } = await open(month);
    await page.getByRole("button", { name: "Search the ledger" }).click();
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await page.getByLabel("From", { exact: true }).fill("2025-01-01");
    await page.getByText("8 entries across all seasons", { exact: true }).waitFor();
    const heads = (await ledger(page)).filter((x) => x.startsWith("#"));
    check("a search across seasons is in date order, with years",
      same(heads, ["# Today", "# Yesterday", "# Sun, Dec 20, 2026", "# Tue, Dec 1, 2026", "# Mon, Nov 30, 2026", "# Mon, Dec 22, 2025"]), heads.join(" | "));
    // Here the ledger works from the whole journal, so sorting it in place
    // would reorder the garden itself — and the next save would keep that.
    await page.getByPlaceholder("0.00").fill("3");
    await page.getByPlaceholder("Ramen with Sam").fill("Bun");
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.locator("li.mg-row", { hasText: "Bun" }).waitFor();
    const ids = await storedIds(page);
    check("the saved order is untouched during a search across seasons too", same(ids.slice(1), month.map((t) => t.id)), ids.join(","));
    await ctx.close();
  }

  // 4. Yesterday was last month.
  {
    const { ctx, page } = await open([tx("a", "2026-12-01", "First"), tx("b", "2026-11-30", "Last")], "2026-12-01T12:00:00");
    await page.getByRole("button", { name: "Search the ledger" }).click();
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await page.getByLabel("From", { exact: true }).fill("2026-11-01");
    await page.locator("li.mg-row", { hasText: "Last" }).waitFor();
    const seen = await ledger(page);
    check("on the 1st, the day before is still Yesterday", same(seen, ["# Today", "First", "# Yesterday", "Last"]), seen.join(" | "));
    await ctx.close();
  }

  // 5. Midnight with the ledger open: Today becomes Yesterday by itself, and
  //    the new day gets its own "nothing logged yet" line (no-spend-day suite).
  {
    const { ctx, page } = await open([tx("a", "2026-12-22", "Supper")], "2026-12-22T23:59:30");
    const before = await ledger(page);
    await page.clock.runFor(60_000);
    await page.getByRole("heading", { name: "Yesterday", exact: true }).waitFor().catch(() => {});
    const after = await ledger(page);
    check("past midnight, Today turns into Yesterday", same(before, ["# Today", "Supper"]) && same(after, ["# Today", "# Yesterday", "Supper"]), `${before} → ${after}`);
    await ctx.close();
  }

  // 6. An open edit form keeps its typing when a new day appears above it.
  {
    const { ctx, page } = await open([tx("a", "2026-12-20", "Cinema")]);
    await page.locator("li.mg-row").getByRole("button", { name: /^Edit / }).click();
    const form = page.locator("li").filter({ has: page.getByRole("button", { name: "Save", exact: true }) });
    await form.getByLabel("Note").fill("Half-typed");
    // Mark the actual box: a rebuilt form would hold a new one, unmarked.
    await form.getByLabel("Note").evaluate((el) => { el.dataset.mark = "same"; });
    await page.getByPlaceholder("0.00").fill("4");
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.getByRole("heading", { name: "Today", exact: true }).waitFor();
    const note = form.getByLabel("Note");
    const kept = { text: await note.inputValue(), mark: await note.getAttribute("data-mark") };
    check("an open edit form isn't rebuilt when a new day appears above it", kept.text === "Half-typed" && kept.mark === "same", JSON.stringify(kept));
    await ctx.close();
  }

  // 7. "Show more" cuts a long day in two; the rest joins the same heading.
  //    Stored oldest first, so paging before sorting would cut into
  //    today's 30 instead of yesterday's 15.
  {
    const many = Array.from({ length: 45 }, (_, i) => tx(`n${i}`, i < 30 ? "2026-12-22" : "2026-12-21", `Entry ${i}`)).reverse();
    const { ctx, page } = await open(many);
    const first = await ledger(page);
    await page.getByRole("button", { name: "Show 5 more (5 remaining)", exact: true }).click();
    await page.locator("li.mg-row", { hasText: "Entry 30" }).waitFor();
    const all = await ledger(page);
    check("Show more continues a day under its one heading", first.length === 42 && all.length === 47 && same(all.filter((x) => x.startsWith("#")), ["# Today", "# Yesterday"]) && first.indexOf("# Yesterday") === 31 && all[46] === "Entry 30", `${first.length} → ${all.length} lines`);
    await ctx.close();
  }
  check("no page errors", errs.length === 0, errs.join(" | "));
  await browser.close();
} catch (e) { out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 3).join(" | ")); } finally {
  await browser?.close().catch(() => {}); server.kill(); console.log(out.join("\n"));
  // Non-zero exit when any check failed (or none ran) — useful run alone, too.
  process.exitCode = out.length && out.every((l) => l.startsWith("PASS")) ? 0 : 1;
}
