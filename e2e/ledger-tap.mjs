// Tap an entry to edit it (v0.18.14): a ledger row is for reading, and the
// whole row opens its edit form, which also holds Delete. Checked here: the
// phone keyboard stays down until you pick a box, the form clears the tab
// bar, unsaved changes survive tapping another entry, focus lands somewhere
// sensible afterwards, Delete can't fire by accident, and rows and form keep
// their shape at every width.
// The clock is faked (noon on Tue, Dec 22, 2026), so dates are exact.
import { chromium } from "playwright";
import { spawn, execSync } from "node:child_process";
import { SP, DIST, shot } from "./paths.mjs";
const PORT = 8165; const BASE = `http://127.0.0.1:${PORT}/`;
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
  const GARDEN = [
    tx("lunch", "2026-12-22", "Lunch"), tx("coffee", "2026-12-22", "Coffee"),
    tx("shop", "2026-12-21", "Weekly shop", { category: "groceries", amount: 96.4 }),
    tx("party", "2026-12-20", "Birthday lunch with the whole team and their families", { amount: 1234.56 }),
    tx("pay", "2026-12-18", "Paycheck", { type: "income", category: "other", amount: 4200 }),
    tx("bus", "2026-12-17", "", { category: "transport", amount: 1.94 }),
    tx("nov", "2026-11-30", "Last of November"),
  ];
  const DEL = /^Delete /, REALLY = /^Really delete /;
  /** The Log tab of a garden holding exactly these entries, on a phone or a laptop. */
  const open = async (transactions = GARDEN, phone = true) => {
    const ctx = await browser.newContext({ viewport: phone ? { width: 430, height: 932 } : { width: 1280, height: 900 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      localStorage.setItem("money-garden:theme", "day"); localStorage.setItem("money-garden:install-hint", "muted");
    });
    const page = await ctx.newPage(); page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); page.setDefaultTimeout(5000);
    await page.clock.install({ time: new Date("2026-12-22T12:00:00") });
    await page.goto(BASE);
    await page.getByRole("button", { name: "Plant sample data", exact: true }).click();
    await page.waitForFunction(() => localStorage.getItem("money-garden:state-v1"));
    await page.evaluate((txs) => {
      const k = "money-garden:state-v1"; const st = JSON.parse(localStorage.getItem(k));
      st.transactions = txs; localStorage.setItem(k, JSON.stringify(st));
    }, transactions);
    await page.reload(); await page.evaluate(() => document.fonts.ready);
    await page.getByRole("button", { name: "Log", exact: true }).click();
    await page.waitForTimeout(450); // the list ignores taps for 0.4s after the tab opens (double-taps)
    await page.locator("li.mg-row").first().waitFor();
    const form = page.locator(".mg-entry-form");
    // One deliberate tap: with a person's pause before it (see tapFast).
    const press = async (loc) => { await page.waitForTimeout(450); await (phone ? loc.tap() : loc.click()); };
    // Two taps on one spot, as fast as a double-tap. On real phones the second
    // may or may not be numbered as a repeat, so `detail: 1` fakes the worst case.
    const tapTwice = async (loc) => {
      await page.waitForTimeout(450); const b = await loc.boundingBox(); const x = b.x + b.width / 2, y = b.y + b.height / 2;
      for (let i = 0; i < 2; i++) {
        await page.evaluate(([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })), [x, y]);
        await page.waitForTimeout(120);
      }
    };
    return {
      ctx, page, form, press, tapTwice,
      row: (note) => page.locator(`button.mg-entry[aria-label^="Edit ${note},"]`),
      button: (name) => form.getByRole("button", { name, exact: typeof name === "string" }),
      /** What has keyboard focus: an entry's id, "form", "title", or the tag name. */
      focused: () => page.evaluate(() => { const e = document.activeElement; return e.dataset.entry ?? (e.matches(".mg-entry-form") ? "form" : e.matches("h2") ? "title" : e.closest("label")?.textContent.slice(0, 6) || e.tagName); }),
      ring: () => page.evaluate(() => document.activeElement.matches(":focus-visible")),
      ids: () => page.evaluate(() => JSON.parse(localStorage.getItem("money-garden:state-v1")).transactions.map((t) => t.id).join(",")),
      stored: () => page.evaluate(() => localStorage.getItem("money-garden:state-v1")),
    };
  };
  const allIds = GARDEN.map((t) => t.id).join(",");

  // 1. Opening on a phone.
  {
    const { ctx, page, form, press, row, focused } = await open();
    check("the ledger says what a tap does", await page.getByText("Tap an entry to edit or delete it.", { exact: true }).isVisible());
    await shot(page, "ledger-tap-rows", { fullPage: true });
    // Tap an entry sitting just above the tab bar: its form is taller than
    // the room left there.
    await row("Weekly shop").evaluate((b) => { const nav = document.querySelector("nav").getBoundingClientRect(); scrollBy(0, b.getBoundingClientRect().bottom - nav.top + 6); });
    const before = await row("Weekly shop").boundingBox();
    await press(row("Weekly shop")); await form.waitFor();
    const spot = await page.evaluate(() => ({ top: document.querySelector(".mg-entry-form").getBoundingClientRect().top, bottom: document.querySelector(".mg-entry-form").getBoundingClientRect().bottom, nav: document.querySelector("nav").getBoundingClientRect().top }));
    check("on a phone the form opens clear of the tab bar", spot.top >= 0 && spot.bottom <= spot.nav && before.y + spot.bottom - spot.top > spot.nav, `form ${Math.round(spot.top)}–${Math.round(spot.bottom)}, bar at ${Math.round(spot.nav)}`);
    check("…and no box is focused, so the keyboard stays down", (await focused()) === "form", await focused());
    await shot(page, "ledger-tap-form");
    await ctx.close();
  }

  // 2. Another entry tapped while a form is open: untouched → switches;
  //    changed → stays, says so, loses nothing.
  {
    const { ctx, page, form, press, row, button, stored, focused } = await open();
    await press(row("Lunch")); await press(row("Coffee"));
    check("an untouched form gives way to the next entry", (await form.count()) === 1 && (await form.getByLabel("Note").inputValue()) === "Coffee");
    const before = await stored();
    await form.getByLabel("Note").fill("Coffee with Mei");
    await press(row("Paycheck"));
    const alert = form.getByRole("alert");
    check("a changed form stays open, keeps its text and says why",
      (await form.getByLabel("Note").inputValue()) === "Coffee with Mei" && (await alert.innerText()) === "This entry has unsaved changes. Save or cancel them first." && (await stored()) === before);
    check("…with focus moved to it", (await focused()) === "form", await focused());
    await shot(page, "ledger-tap-unsaved");
    await form.getByLabel("Note").fill("Coffee with Mei and Sam");
    check("…and the message leaves once you type on", (await alert.count()) === 0);
    await form.getByLabel("Note").fill("Coffee"); // back to what it was = untouched
    await press(row("Paycheck"));
    check("changes typed back to the original don't count", (await form.getByLabel("Note").inputValue()) === "Paycheck");
    await form.getByLabel("Note").fill("Pay");
    await press(button("Cancel")); await form.waitFor({ state: "detached" });
    await press(row("Lunch"));
    check("after Cancel the next entry opens", (await form.getByLabel("Note").inputValue()) === "Lunch" && (await stored()) === before);
    // Leaving the month: an untouched form goes, a changed one comes along.
    await press(page.getByRole("button", { name: "Previous month" }));
    await row("Last of November").waitFor();
    check("browsing another month closes an untouched form", (await form.count()) === 0);
    await press(page.getByRole("button", { name: "Next month" }));
    await press(row("Lunch")); await form.getByLabel("Note").fill("Half-typed");
    await press(page.getByRole("button", { name: "Previous month" }));
    await row("Last of November").waitFor();
    check("a changed form comes along to another month", (await form.count()) === 1 && (await form.getByLabel("Note").inputValue()) === "Half-typed");
    await press(row("Last of November"));
    // Tap another entry, and again at once, now on whatever is where Cancel was.
    const cancelNow = () => button("Cancel").evaluate((b) => b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })));
    await cancelNow();
    check("a stray second tap after that can't cancel the form", (await form.count()) === 1);
    check("…and is still protected there", (await form.getByLabel("Note").inputValue()) === "Half-typed" && (await alert.count()) === 1 && (await stored()) === before);
    await form.getByLabel("Note").fill("Lunch");
    check("typing it back to the original there doesn't make the form vanish", (await form.count()) === 1 && (await focused()) === "Note", await focused());
    await form.getByLabel("Note").fill("Half-typed again");
    await press(page.getByRole("button", { name: "Search the ledger" }));
    await page.getByRole("textbox", { name: "Search the ledger" }).fill("november");
    const count = page.getByText(/^\d+ of \d+ entries$/); await count.waitFor();
    check("the visiting form isn't counted as a match", (await count.innerText()) === "1 of 1 entries" && (await form.count()) === 1, await count.innerText());
    await ctx.close();
  }

  // 3. Where focus goes afterwards.
  {
    const { ctx, page, form, press, row, button, focused, ring, ids } = await open();
    await press(row("Lunch"));
    await form.getByLabel("Date").fill("2026-12-19");
    await press(button("Save")); await form.waitFor({ state: "detached" });
    check("after Save, focus is on the entry, also when its date moved it", (await focused()) === "lunch" && await row("Lunch").evaluate((b) => b.closest("div").querySelector("h3").textContent) === "Sat, Dec 19", await focused());
    check("…with no focus ring after a tap", !(await ring()));
    await press(row("Lunch"));
    await form.getByLabel("Date").fill("2026-11-02");
    await press(button("Save")); await form.waitFor({ state: "detached" });
    check("an entry moved to another month leaves focus on the ledger's title", (await focused()) === "title", await focused());
    await press(row("Coffee")); await press(button("Cancel")); await form.waitFor({ state: "detached" });
    check("after Cancel, focus is on the entry", (await focused()) === "coffee", await focused());
    // Safari leaves focus in the text box when you tap a button; a click sent
    // straight to Save does the same here.
    await press(row("Coffee")); await press(form.getByLabel("Note"));
    await button("Save").evaluate((b) => b.click()); await form.waitFor({ state: "detached" });
    check("no stray focus ring when focus was still in a box", (await focused()) === "coffee" && !(await ring()), `ring ${await ring()}`);
    await press(row("Coffee")); await press(button(DEL));
    check("Delete only arms at first", (await button(REALLY).innerText()) === "Delete?" && (await ids()) === allIds);
    await press(button("Cancel")); await form.waitFor({ state: "detached" });
    await press(row("Coffee"));
    check("Cancel disarms Delete", (await button(DEL).count()) === 1 && (await button(REALLY).count()) === 0);
    await press(button(DEL));
    await press(button(REALLY)); await form.waitFor({ state: "detached" });
    check("the second tap deletes, and focus is on the next entry", (await focused()) === "shop" && (await ids()) === allIds.replace("coffee,", ""), `${await focused()} · ${await ids()}`);
    await press(page.locator("li.mg-row").last().getByRole("button"));
    await press(button(DEL)); await press(button(REALLY)); await form.waitFor({ state: "detached" });
    check("deleting the last entry leaves focus on the ledger's title", (await focused()) === "title", await focused());
    await ctx.close();
  }

  // 3b. A double-tap does what one tap does, whatever ends up under it.
  {
    const { ctx, page, form, press, tapTwice, row, button, stored, ids } = await open();
    const before = await stored(); const slips = [];
    // On the type pills the second tap would land on "Income": try every
    // point along the row, and once per row (what's below differs).
    for (const note of ["Lunch", "Coffee", "Weekly shop"]) {
      for (const f of [0.1, 0.3, 0.4, 0.5, 0.9]) {
        await page.waitForTimeout(450);
        const b = await row(note).boundingBox();
        for (let i = 0; i < 2; i++) await page.evaluate(([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })), [b.x + b.width * f, b.y + b.height / 2]);
        await form.waitFor();
        if ((await form.getByLabel("Note").inputValue()) !== note || (await form.getByLabel("Category").count()) !== 1) slips.push(`${note} at ${f}`);
        await press(button("Cancel")); await form.waitFor({ state: "detached" });
      }
    }
    check("double-tapping a row only opens it", slips.length === 0 && (await stored()) === before, slips.join(", "));
    await press(row("Lunch")); await tapTwice(button("Cancel"));
    check("double-tapping Cancel only closes", (await form.count()) === 0);
    await press(row("Lunch")); await tapTwice(button(DEL));
    check("double-tapping Delete doesn't delete", (await ids()) === allIds && await button(REALLY).isVisible());
    await ctx.close();
  }

  // 4. On a laptop: by keyboard, and no accidental deletes.
  {
    const { ctx, page, form, press, row, button, focused, ring, ids } = await open(GARDEN, false);
    await row("Lunch").focus(); await page.keyboard.press("Enter"); await form.waitFor();
    check("on a laptop the form opens with Amount focused", (await focused()) === "Amount", await focused());
    await page.keyboard.press("Escape"); await form.waitFor({ state: "detached" });
    check("Escape goes back to the entry, focus ring showing", (await focused()) === "lunch" && await ring(), await focused());
    await press(row("Lunch")); await page.waitForTimeout(450);
    await button(DEL).dblclick(); await page.waitForTimeout(300);
    check("a double-click on Delete doesn't delete", (await ids()) === allIds && await button(REALLY).isVisible());
    await page.clock.runFor(5000); await button(DEL).waitFor();
    await button(DEL).focus();
    // Playwright's repeated down() = the key repeat of a held key.
    for (let i = 0; i < 6; i++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter"); await page.waitForTimeout(300);
    check("holding Enter on Delete doesn't delete", (await ids()) === allIds && await button(REALLY).isVisible());
    check("…and focus stays on the button", await button(REALLY).evaluate((b) => b === document.activeElement));
    await page.keyboard.press("Enter"); await form.waitFor({ state: "detached" });
    check("a separate second Enter deletes", (await ids()) === allIds.replace("lunch,", "") && (await focused()) === "coffee", await focused());
    // Enter held down in a box saves once; the repeats don't reopen it.
    await press(row("Coffee")); await form.getByLabel("Amount").fill("6");
    for (let i = 0; i < 5; i++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter"); await page.waitForTimeout(200);
    check("holding Enter in Amount saves and stays closed", (await form.count()) === 0 && (await focused()) === "coffee", await focused());
    await row("Coffee").focus();
    for (let i = 0; i < 5; i++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter"); await page.waitForTimeout(200);
    check("holding Enter on a row opens it and stops there", (await form.count()) === 1);
    await page.keyboard.press("Escape"); await form.waitFor({ state: "detached" });
    // Other held keys still work from a row: Tab moves on, arrows scroll.
    await row("Coffee").focus();
    for (let i = 0; i < 3; i++) await page.keyboard.down("Tab");
    await page.keyboard.up("Tab");
    check("holding Tab moves on through the rows", (await focused()) === "pay", await focused());
    // Deleting the only match by keyboard: the title has a ring you can see.
    await row("Paycheck").focus(); await page.keyboard.press("End");
    const last = page.locator("button.mg-entry").last(); await last.focus(); await page.keyboard.press("Enter");
    await button(DEL).focus(); await page.keyboard.press("Enter"); await page.keyboard.press("Enter"); await form.waitFor({ state: "detached" });
    const title = await page.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); return `${e.tagName} ${c.outlineStyle} ${c.outlineWidth}`; });
    check("deleting the last entry by keyboard shows a ring on the title", title === "H2 solid 3px", title);
    // Pressing a row shows at once.
    const bg = () => row("Coffee").evaluate((b) => getComputedStyle(b).backgroundColor);
    const rest = await bg(); await row("Coffee").hover(); await page.mouse.down(); const down = await bg(); await page.mouse.up();
    check("a pressed row changes colour", rest === "rgba(0, 0, 0, 0)" && down !== rest, `${rest} → ${down}`);
    await ctx.close();
  }

  // 5. Paging can't swallow an open form: open entry 45 (after Show more),
  //    then search — the list starts again from its first 40.
  {
    const many = Array.from({ length: 45 }, (_, i) => tx(`n${i}`, "2026-12-22", `Entry ${i}`));
    const { ctx, page, form, press, row } = await open(many);
    await press(page.getByRole("button", { name: /^Show 5 more/ }));
    await press(row("Entry 44"));
    await form.getByLabel("Note").fill("Entry 44, edited");
    await press(page.getByRole("button", { name: "Search the ledger" }));
    await page.getByRole("textbox", { name: "Search the ledger" }).fill("entry");
    await page.getByText("45 of 45 entries", { exact: true }).waitFor();
    check("an open form past the first page survives a search", (await form.count()) === 1 && (await form.getByLabel("Note").inputValue()) === "Entry 44, edited");
    await ctx.close();
  }

  // 6. An empty ledger has nothing to tap, so no hint.
  {
    const { ctx, page, press, row, button, form } = await open([tx("only", "2026-12-22", "Only one")]);
    await press(row("Only one")); await press(button(DEL)); await press(button(REALLY)); await form.waitFor({ state: "detached" });
    check("no hint over an empty ledger", (await page.getByText("Tap an entry to edit or delete it.").count()) === 0);
    await ctx.close();
  }

  // 7. Every width, 320 to 1280: rows keep name and amount side by side with
  //    all amounts ending on one line down the right; the form's three
  //    buttons share a line, and arming Delete moves nothing.
  {
    const { ctx, page, press, row, button } = await open(GARDEN, false);
    const widths = []; for (let w = 320; w <= 1280; w += w < 520 ? 1 : 8) widths.push(w);
    const badRows = [];
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 900 });
      const r = await page.evaluate(() => {
        const rows = [...document.querySelectorAll(".mg-entry")].map((b) => {
          const [emoji, text, amt] = [...b.children].map((e) => e.getBoundingClientRect()); const box = b.getBoundingClientRect();
          return { ok: emoji.right <= text.left && text.right <= amt.left && amt.top < text.bottom && amt.bottom > text.top && amt.height < 30 && text.width >= 60, end: +(box.right - amt.right).toFixed(1) };
        });
        return { rows, side: document.documentElement.scrollWidth - innerWidth };
      });
      if (r.rows.length !== 6 || r.side > 0 || r.rows.some((x) => !x.ok || x.end !== r.rows[0].end)) badRows.push(w);
    }
    check("rows: name and amount side by side at every width, amounts lined up", badRows.length === 0, badRows.length ? `at ${badRows.join(", ")}` : `${widths.length} widths`);
    await page.setViewportSize({ width: 320, height: 900 });
    await row("Lunch").click();
    const measure = () => page.evaluate(() => { const f = document.querySelector(".mg-entry-form"); const b = [...f.querySelectorAll("button")].slice(-3).map((x) => x.getBoundingClientRect()); return { h: f.getBoundingClientRect().height, line: new Set(b.map((x) => x.top)).size === 1, side: document.documentElement.scrollWidth - innerWidth, inside: b[2].right <= f.getBoundingClientRect().right }; });
    const badForm = []; const at = {};
    for (const step of ["plain", "armed"]) {
      if (step === "armed") await press(button(DEL));
      for (const w of widths) {
        await page.setViewportSize({ width: w, height: 900 }); const m = await measure();
        if (step === "plain") at[w] = m.h;
        if (!m.line || !m.inside || m.side > 0 || m.h !== at[w]) badForm.push(`${w} ${step}`);
      }
    }
    check("form: Save, Cancel and Delete on one line at every width, arming moves nothing", await button(REALLY).isVisible() && badForm.length === 0, badForm.length ? `at ${badForm.slice(0, 12).join(", ")}` : `${widths.length} widths`);
    await ctx.close();
  }
  check("no page or console errors", errs.length === 0, errs.join(" | ").slice(0, 300));
  await browser.close();
} catch (e) { out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 4).join(" | ")); } finally {
  await browser?.close().catch(() => {}); server.kill(); console.log(out.join("\n"));
  // Non-zero exit when any check failed (or none ran) — useful run alone, too.
  process.exitCode = out.length && out.every((l) => l.startsWith("PASS")) ? 0 : 1;
}
