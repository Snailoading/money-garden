// Tap a row to edit it, on Budgets and Orchard (v0.18.16): subscriptions and
// installments, budget plots, and holdings — the ledger's way (ledger-tap),
// through the same hook. Checked here: what a tap opens, that Log payment
// still pays (once) without opening anything, that typed changes survive
// tapping another row, two-step Delete, where focus lands, that a rename
// can't undo a watering, and the rows' layout at every width.
// The clock is faked (noon on Tue, Dec 22, 2026), so due dates are exact.
import { chromium } from "playwright";
import { spawn, execSync } from "node:child_process";
import { SP, DIST, shot } from "./paths.mjs";
const PORT = 8169; const BASE = `http://127.0.0.1:${PORT}/`;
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
  const sub = (id, name, amount, over = {}) => ({ id, kind: "sub", name, amount, cadence: "monthly", payDay: 1, payMonth: 1, category: "subs", ...over });
  const COMMITMENTS = [
    sub("gym", "Gym membership", 35), sub("cloud", "Cloud storage family plan", 1234.56, { cadence: "annual", payDay: 3 }),
    sub("meal", "Meal-kit box", 32, { cadence: "fortnight", anchorDate: "2026-12-13", payDay: 13, category: "groceries" }),
    sub("old", "Old magazine", 9, { endDate: "2026-11-30" }),
    { id: "tax", kind: "inst", name: "Tax bill (plan)", amount: 240, cadence: "monthly", payDay: 20, totalPayments: 6, paidCount: 2, category: "other" },
    { id: "sofa", kind: "inst", name: "Sofa", amount: 100, cadence: "monthly", payDay: 5, totalPayments: 3, paidCount: 3, category: "shopping" },
  ];
  const HOLDINGS = [{ id: "etf", name: "Index fund", value: 14200 }, { id: "ret", name: "Retirement account", value: 9800.5 }, { id: "pen", name: "Employer pension plan with company match", value: 123456.78 }];
  /** A garden on the given tab, on a phone or a laptop. */
  const open = async (tab, phone = true) => {
    const ctx = await browser.newContext({ viewport: phone ? { width: 430, height: 932 } : { width: 1280, height: 900 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2, serviceWorkers: "block" });
    await ctx.addInitScript(() => { localStorage.setItem("money-garden:theme", "day"); localStorage.setItem("money-garden:install-hint", "muted"); });
    const page = await ctx.newPage(); page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    await page.clock.install({ time: new Date("2026-12-22T12:00:00") });
    await page.goto(BASE);
    await page.getByRole("button", { name: "Plant sample data", exact: true }).click();
    await page.waitForFunction(() => localStorage.getItem("money-garden:state-v1"));
    await page.evaluate(([commitments, holdings]) => {
      const k = "money-garden:state-v1"; const st = JSON.parse(localStorage.getItem(k));
      st.transactions = [["housing", 1400], ["groceries", 208.7], ["shopping", 302.36]].map(([category, amount], i) => ({ id: "t" + i, type: "expense", amount, category, note: "", date: "2026-12-10" }));
      st.transactions.push({ id: "nov", type: "expense", amount: 10, category: "other", note: "", date: "2026-11-10" }); // so ‹ has a month to go to
      st.commitments = commitments; st.invest.holdings = holdings; localStorage.setItem(k, JSON.stringify(st));
    }, [COMMITMENTS, HOLDINGS]);
    await page.reload(); await page.evaluate(() => document.fonts.ready);
    await page.getByRole("button", { name: tab, exact: true }).click();
    const form = page.locator(".mg-entry-form");
    // One deliberate tap, with a person's pause before it: a list ignores
    // taps for 0.4s after it changes.
    const press = async (loc, at) => { await page.waitForTimeout(450); await (phone ? loc.tap({ position: at }) : loc.click({ position: at })); };
    /** A double-tap the phone doesn't number as one (the worst case, see ledger-tap). */
    const tapTwice = async (loc) => {
      // Mid-screen, clear of the tab bar and of the message a first tap brings up.
      await loc.evaluate((e) => e.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(450); const b = await loc.boundingBox(); const at = [b.x + b.width / 2, b.y + b.height / 2];
      for (let i = 0; i < 2; i++) {
        await page.evaluate(([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })), at);
        await page.waitForTimeout(120);
      }
    };
    return {
      ctx, page, form, press, tapTwice,
      row: (name) => page.getByRole("button", { name: `Edit ${name}`, exact: true }),
      button: (name) => form.getByRole("button", { name, exact: true }),
      closed: () => form.waitFor({ state: "detached" }),
      toast: (text) => page.getByRole("status").getByText(text).waitFor().then(() => true, () => false),
      state: () => page.evaluate(() => JSON.parse(localStorage.getItem("money-garden:state-v1"))),
      raw: () => page.evaluate(() => localStorage.getItem("money-garden:state-v1")),
      focused: () => page.evaluate(() => { const e = document.activeElement; return e.dataset.entry ?? (e.matches(".mg-entry-form") ? "form" : e.matches("h2") ? "title" : e.closest("label")?.firstChild.textContent || e.tagName); }),
    };
  };

  /* ---- subscriptions and installments ---- */
  const vines = async () => {
    const { ctx, page, form, press, tapTwice, row, button, closed, toast, state, raw, focused } = await open("Budgets");
    const before = await raw();
    check("vines: a line says what a tap does", await page.getByText("Tap one to edit or delete it.", { exact: true }).isVisible());
    check("vines: no pencil or ✕ left in the rows", (await page.locator(".mg-vine .mg-icon-btn").count()) === 0);
    const details = await page.locator(".v-detail").allInnerTexts();
    check("vines: details read as before", JSON.stringify(details) === JSON.stringify(["monthly · next Jan 1", "yearly · next Jan 3", "fortnightly · next Dec 27 (in 5d)", "monthly · ends 2026-11-30", "2 of 6 paid · $960.00 to go · next Jan 20", "All payments made 🎉"]), details.join(" | "));
    const pay = page.getByRole("button", { name: /Log payment/ });
    check("vines: every running one has Log payment, an ended one hasn't", (await pay.count()) === 4);
    await row("Gym membership").scrollIntoViewIfNeeded(); await shot(page, "row-edit-vines");

    // A tap anywhere in the row: on the name, the amount, the details, the gap.
    const g = await row("Gym membership").boundingBox(); const misses = [];
    for (const [what, x, y] of [["name", 70, 20], ["amount", g.width - 30, 20], ["details", 70, g.height - 20], ["edge", 4, g.height - 4]]) {
      await press(row("Gym membership"), { x, y });
      if (!(await form.isVisible()) || (await form.getByLabel("Name").inputValue()) !== "Gym membership") misses.push(what);
      await press(button("Cancel")); await closed();
    }
    check("vines: a tap anywhere in the row opens its form", misses.length === 0 && (await raw()) === before, misses.join(", "));
    await press(row("Gym membership"));
    check("vines: on a phone no box is focused, so the keyboard stays down", (await focused()) === "form", await focused());
    await press(button("Cancel")); await closed();
    check("vines: after Cancel, focus is on the row", (await focused()) === "gym", await focused());

    // Log payment.
    await press(pay.first()); await page.waitForTimeout(300);
    let st = await state();
    check("vines: Log payment pays and opens nothing", (await form.count()) === 0 && st.transactions.length === 5 && st.transactions.some((t) => t.commitmentId === "gym" && t.amount === 35));
    await tapTwice(pay.last()); await page.waitForTimeout(300); st = await state();
    check("vines: double-tapping Log payment pays once", st.transactions.length === 6 && st.commitments.find((c) => c.id === "tax").paidCount === 3, `${st.transactions.length - 5} logged`);

    // Saving one changed box leaves every other field as it was, for each
    // kind of form (a plan's paid count above all).
    for (const [id, name, box] of [["cloud", "Cloud storage family plan", "Amount"], ["meal", "Meal-kit box", "Amount"], ["tax", "Tax bill (plan)", "Per payment"]]) {
      const was = await state(); const i = was.commitments.findIndex((c) => c.id === id);
      await press(row(name)); await form.getByLabel(box).fill("250"); await press(button("Save")); await closed(); await page.waitForTimeout(200);
      was.commitments[i] = { ...was.commitments[i], amount: 250, ...(id !== "tax" && { endDate: "" }) };
      check(`vines: saving ${name}'s amount changes only that`, JSON.stringify(await state()) === JSON.stringify(was), JSON.stringify((await state()).commitments[i]));
    }

    // Typed changes survive tapping another row.
    const s0 = await raw();
    await press(row("Gym membership")); await form.getByLabel("Amount").fill("40");
    await press(row("Meal-kit box"));
    check("vines: tapping another row keeps a changed form and says so", (await form.getByLabel("Name").inputValue()) === "Gym membership" && (await form.getByLabel("Amount").inputValue()) === "40"
      && (await form.getByRole("alert").innerText()) === "This commitment has unsaved changes. Save or cancel them first." && (await raw()) === s0);
    await press(button("Save")); await closed();
    const want = JSON.parse(s0); want.commitments[0] = { ...want.commitments[0], amount: 40, endDate: "" }; // "" = no end date, the form's own way to say it
    check("vines: Save saves, says so, and changes nothing else", (await toast("Commitment updated")) && JSON.stringify(await state()) === JSON.stringify(want));
    await press(row("Gym membership")); await press(row("Meal-kit box"));
    check("vines: an untouched form just switches", (await form.count()) === 1 && (await form.getByLabel("Name").inputValue()) === "Meal-kit box" && (await form.getByLabel("A payment date").inputValue()) === "2026-12-13");
    // Delete.
    await tapTwice(button("Delete Meal-kit box"));
    check("vines: double-tapping Delete only arms it", (await button("Really delete Meal-kit box").innerText()) === "Delete?" && (await state()).commitments.length === 6);
    await press(button("Really delete Meal-kit box")); await closed(); st = await state();
    check("vines: a second, separate tap deletes; focus moves to the next row", st.commitments.length === 5 && !st.commitments.some((c) => c.id === "meal") && (await focused()) === "old", await focused());
    await press(row("Sofa")); await press(button("Delete Sofa")); await press(button("Really delete Sofa")); await closed();
    check("vines: deleting the last row leaves focus on the card's title", (await focused()) === "title", await focused());
    await tapTwice(row("Tax bill (plan)"));
    check("vines: double-tapping a row only opens it", (await form.getByLabel("# payments").inputValue()) === "6" && (await form.getByLabel("Already paid").inputValue()) === "3" && (await form.getByLabel("Cadence").count()) === 0);
    await ctx.close();
  };

  /* ---- budget plots ---- */
  const plots = async () => {
    const { ctx, page, form, press, row, button, closed, toast, state, raw, focused } = await open("Budgets");
    const before = await raw(); const budget = async (id) => (await state()).budgets[id];
    check("plots: amounts read as money, no boxes in the rows", (await page.locator(".mg-plot").count()) === 10 && (await page.locator(".mg-plot input").count()) === 0 && (await page.locator("#plot-groceries").innerText()) === "$208.70 of $450.00", await page.locator("#plot-groceries").innerText());
    check("plots: going over still says so", await page.getByText("Overgrown by $122.36 — worth pruning next month.").isVisible());
    await shot(page, "row-edit-plots");
    await press(row("Groceries budget"));
    check("plots: a tap opens its one box, ready to type", (await focused()) === "Monthly budget" && (await form.getByLabel("Monthly budget").inputValue()) === "450", await focused());
    check("plots: a budget can't be deleted", (await form.getByRole("button").allInnerTexts()).join() === "Save,Cancel");
    await form.getByLabel("Monthly budget").fill("");
    check("plots: an empty box can't be saved", await button("Save").isDisabled());
    await form.getByLabel("Monthly budget").press("Enter"); await page.waitForTimeout(300);
    check("…not by Enter either", (await form.count()) === 1 && (await raw()) === before);
    await form.getByLabel("Monthly budget").fill("-5");
    check("plots: nor can a negative one", await button("Save").isDisabled());
    await form.getByLabel("Monthly budget").fill("500.5");
    check("plots: nothing is saved while typing", (await raw()) === before);
    await press(row("Housing budget"));
    check("plots: tapping another plot keeps a changed box and says so", (await form.getByLabel("Monthly budget").inputValue()) === "500.5" && (await form.getByRole("alert").innerText()).startsWith("This budget has unsaved changes."));
    await press(button("Save")); await closed();
    check("plots: Save saves that budget only, and says so", (await toast("Groceries budget updated")) && (() => { const a = JSON.parse(before); a.budgets.groceries = 500.5; return JSON.stringify(a.budgets); })() === JSON.stringify((await state()).budgets) && (await focused()) === "groceries", await focused());
    await press(row("Health budget")); await form.getByLabel("Monthly budget").fill("0"); await press(button("Save")); await closed();
    check("plots: 0 is a fine budget, and opens as an empty box", (await budget("health")) === 0 && await (async () => { await press(row("Health budget")); return (await form.getByLabel("Monthly budget").inputValue()) === ""; })());
    await press(button("Cancel")); await closed();
    // The same garden open in a second tab: an untouched box saves nothing.
    await press(row("Transport budget"));
    const other = await ctx.newPage(); await other.goto(BASE); await other.getByRole("button", { name: "Budgets", exact: true }).click(); await other.waitForTimeout(450);
    await other.getByRole("button", { name: "Edit Transport budget", exact: true }).click(); await other.getByLabel("Monthly budget").fill("999"); await other.waitForTimeout(450);
    await other.getByRole("button", { name: "Save", exact: true }).click(); await other.waitForTimeout(300); await other.close();
    check("plots: (the second tab did save)", (await budget("transport")) === 999);
    await press(button("Save")); await closed(); await page.waitForTimeout(200);
    check("plots: saving an untouched box keeps another tab's newer budget", (await budget("transport")) === 999, String(await budget("transport")));
    await press(page.getByRole("button", { name: "Previous month" }));
    await press(row("Other budget")); await form.getByLabel("Monthly budget").fill("77"); await press(button("Save")); await closed();
    check("plots: a budget can be changed while viewing a past month", (await budget("other")) === 77);
    await ctx.close();
  };

  /* ---- holdings ---- */
  const trees = async () => {
    const { ctx, page, form, press, tapTwice, row, button, closed, toast, state, raw, focused } = await open("Orchard");
    const before = await raw(); const tree = async (id) => (await state()).invest.holdings.find((h) => h.id === id);
    check("trees: values read as money, no boxes in the rows", (await page.locator("#tree-ret").innerText()) === "$9,801" && (await page.locator(".mg-row input").count()) === 0 && await page.getByText("Tap a tree to edit or delete it.", { exact: true }).isVisible(), await page.locator("#tree-ret").innerText());
    await row("Index fund").scrollIntoViewIfNeeded(); await shot(page, "row-edit-trees");
    await press(row("Retirement account"));
    check("trees: the form has the exact value, and the keyboard stays down", (await form.getByLabel("Value today").inputValue()) === "9800.5" && (await focused()) === "form", await focused());
    await form.getByLabel("Value today").fill("");
    const emptyValue = await button("Save").isDisabled();
    await form.getByLabel("Value today").fill("10000"); await form.getByLabel("Name").fill("  ");
    check("trees: an empty value or a blank name can't be saved", emptyValue && await button("Save").isDisabled() && (await raw()) === before);
    await form.getByLabel("Name").fill("Pension pot"); await press(button("Save")); await closed();
    check("trees: Save changes name and value together, and says so", (await toast("Holding updated")) && JSON.stringify(await tree("ret")) === JSON.stringify({ id: "ret", name: "Pension pot", value: 10000 }) && (await focused()) === "ret", JSON.stringify(await tree("ret")));

    // Water the tree while its form is open, then save only a new name.
    await press(row("Index fund"));
    await page.getByLabel("One-off amount to invest").fill("300"); await press(page.getByRole("button", { name: "💧 Water", exact: true }));
    await page.waitForTimeout(200);
    const watered = (await tree("etf")).value;
    await form.getByLabel("Name").fill("World fund"); await press(button("Save")); await closed();
    const t = await tree("etf");
    check("trees: renaming a tree keeps what was watered meanwhile", watered === 14500 && t.value === 14500 && t.name === "World fund", JSON.stringify(t));
    const s1 = await raw(); await press(row("World fund")); await press(button("Save")); await closed(); await page.waitForTimeout(200);
    check("trees: saving an untouched form changes nothing", (await raw()) === s1);
    await press(row("World fund")); await form.getByLabel("Value today").fill("1"); await press(row("Pension pot"));
    check("trees: tapping another tree keeps a changed form and says so", (await form.getByLabel("Value today").inputValue()) === "1" && (await form.getByRole("alert").innerText()).startsWith("This holding has unsaved changes."));
    await press(button("Cancel")); await closed();
    await press(row("World fund")); await tapTwice(button("Delete World fund"));
    check("trees: double-tapping Delete only arms it", (await state()).invest.holdings.length === 3);
    await press(button("Really delete World fund")); await closed();
    check("trees: a second, separate tap deletes; focus moves to the next tree", (await state()).invest.holdings.map((h) => h.id).join() === "ret,pen" && (await focused()) === "ret", await focused());
    await ctx.close();
  };

  /* ---- a laptop, by keyboard ---- */
  const keyboard = async () => {
    const { ctx, page, form, press, row, closed, state, raw, focused } = await open("Budgets", false);
    const before = await raw(); await page.waitForTimeout(450);
    await row("Gym membership").press("Enter");
    check("keyboard: Enter opens the form with its first box focused", (await focused()) === "Name", await focused());
    await page.keyboard.press("Escape"); await closed();
    check("keyboard: Escape goes back to the row, with a focus ring", (await focused()) === "gym" && await page.evaluate(() => document.activeElement.matches(":focus-visible")) && (await raw()) === before);
    await page.keyboard.press("Tab");
    check("keyboard: Tab goes on to its Log payment", await page.evaluate(() => document.activeElement.textContent.includes("Log payment")));
    await page.waitForTimeout(450); await row("Groceries budget").press("Enter"); await form.getByLabel("Monthly budget").fill("460");
    await page.keyboard.down("Enter"); for (let i = 0; i < 4; i++) { await page.keyboard.down("Enter"); await page.waitForTimeout(40); } await page.keyboard.up("Enter"); await page.waitForTimeout(300);
    check("keyboard: holding Enter in the box saves and stays closed", (await state()).budgets.groceries === 460 && (await form.count()) === 0);
    await press(row("Gym membership"));
    check("mouse: a click opens the form with its first box focused", (await focused()) === "Name");
    await ctx.close();
  };

  /* ---- layout, every other pixel from 320 to 1280 plus the odd widths at each switch ---- */
  const layout = async (tab) => {
    const { ctx, page, form, press, row } = await open(tab, false);
    const widths = [...new Set([...Array.from({ length: 481 }, (_, i) => 320 + i * 2), 321, 379, 381, 479, 481, 639, 641])];
    const sweep = async (fn) => { const bad = []; for (const w of widths) { await page.setViewportSize({ width: w, height: 900 }); const r = await page.evaluate(fn); if (r) bad.push(`${w}: ${r}`); } return bad; };
    const report = (name, bad) => check(name, bad.length === 0, bad.length ? bad.slice(0, 6).join(" | ") + ` (${bad.length} widths)` : `${widths.length} widths`);
    if (tab === "Budgets") {
      // 56px is what these rows measured on v0.18.15 (60 with an emoji in the
      // details, 66 with a progress bar); a second line of text adds 16.
      report("layout: subscription rows — nothing overlaps or spills, name beside amount, one line of text each from 640px", await sweep(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const B = (e) => e.getBoundingClientRect(), hit = (a, b) => a.right > b.left + 0.5 && b.right > a.left + 0.5 && a.bottom > b.top + 0.5 && b.bottom > a.top + 0.5;
        // A text's own box: what's drawn, not the cell it sits in.
        const ink = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()]; };
        for (const v of document.querySelectorAll(".mg-vine")) {
          const name = v.querySelector(".v-name"), amount = v.querySelector(".v-amount"), detail = v.querySelector(".v-detail"), pay = v.querySelector(".v-pay"), bar = v.querySelector(".v-bar");
          const who = name.textContent, row = B(v);
          if ([amount, detail, pay, bar].some((e) => e && (B(e).right > row.right - 8 || B(e).bottom > row.bottom - 6))) return `${who} spills`;
          if (B(name).width < 80 || (innerWidth < 640 && Math.abs(B(name).bottom - B(amount).bottom) > 4)) return `${who}: name ${Math.round(B(name).width)}px`;
          if (ink(detail).some((r) => [pay, amount, bar].some((e) => e && hit(r, B(e))))) return `${who}: details under something`;
          // Two lines at most; three for a subscription on the very narrowest phones.
          if (B(detail).height > (bar || innerWidth >= 350 ? 40 : 56)) return `${who}: details on ${Math.round(B(detail).height / 16)} lines`;
          if (pay && (hit(B(pay), B(amount)) || B(pay).height !== 32)) return `${who}: button`;
          if (innerWidth >= 640 && row.height > (bar ? 67 : 61)) return `${who}: ${row.height}px tall`;
        }
        return document.documentElement.scrollWidth > innerWidth ? "page scrolls sideways" : null;
      }));
      report("layout: budget rows — names whole, amounts lined up at the right edge", await sweep(() => {
        const B = (e) => e.getBoundingClientRect(); const rights = new Set();
        for (const p of document.querySelectorAll(".mg-plot")) {
          const [name, amt] = p.firstElementChild.children; rights.add(Math.round(B(amt).right));
          if (name.scrollWidth > Math.ceil(B(name).width) || B(name).right > B(amt).left && B(name).bottom > B(amt).top + 1) return name.textContent;
          if (B(name).right > B(p).right - 8 || B(p).right > B(p.closest("section")).right) return name.textContent + " spills";
        }
        return rights.size === 1 ? null : "ragged";
      }));
      await press(row("Groceries budget"));
    } else {
      report("layout: holding rows — name beside value at every width", await sweep(() => {
        const B = (e) => e.getBoundingClientRect();
        for (const r of document.querySelectorAll(".mg-row")) {
          const [, name, value] = r.querySelector("button").children;
          if (B(value).left < B(name).right || B(value).right > B(r).right - 8 || B(name).width < 80 || B(r).right > B(r.closest("section")).right - 10) return name.textContent;
        }
        return document.documentElement.scrollWidth > innerWidth ? "page scrolls sideways" : null;
      }));
      await press(row("Index fund"));
    }
    const fits = () => { const f = document.querySelector(".mg-entry-form").getBoundingClientRect(); const bs = [...document.querySelectorAll(".mg-entry-form button")].map((b) => b.getBoundingClientRect());
      return bs.some((b) => b.right > f.right - 8 || b.left < f.left + 8 || Math.abs(b.top - bs[0].top) > 1) || [...document.querySelectorAll(".mg-entry-form input, .mg-entry-form select")].some((i) => i.getBoundingClientRect().right > f.right - 8) ? "form spills or wraps its buttons" : null; };
    report(`layout: the ${tab === "Budgets" ? "budget" : "holding"} form fits, its buttons on one line`, await sweep(fits));
    if (tab === "Budgets") {
      await press(form.getByRole("button", { name: "Cancel", exact: true })); await page.setViewportSize({ width: 430, height: 900 });
      await press(row("Gym membership")); report("layout: the subscription form fits, its buttons on one line", await sweep(fits));
    }
    await ctx.close();
  };

  await Promise.all([vines, plots, trees, keyboard, () => layout("Budgets"), () => layout("Orchard")].map((f) => f().catch((e) => out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 4).join(" | ")))));
  check("no page or console errors", errs.length === 0, errs.join(" | ").slice(0, 300));
} catch (e) { out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 3).join(" | ")); } finally {
  await browser?.close().catch(() => {}); server.kill(); console.log(out.join("\n"));
  // Non-zero exit when any check failed (or none ran) — useful run alone, too.
  process.exitCode = out.length && out.every((l) => l.startsWith("PASS")) ? 0 : 1;
}
