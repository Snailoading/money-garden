// Enter in the forms on Budgets and Garden: edit a subscription or an
// installment plan, edit a goal, draw from a goal, set up the rain barrel.
// Like the ledger's edit form (ledger-edit), they acted on Enter from
// ANYWHERE inside — so Enter on Cancel in "Draw from this goal" took the
// money out. Enter now works from the boxes you type in only.
import { chromium } from "playwright";
import { spawn, execSync } from "node:child_process";
import { SP, DIST } from "./paths.mjs";
const PORT = 8163; const BASE = `http://127.0.0.1:${PORT}/`;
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
  /** A new visitor on the given tab, with the sample garden unless told otherwise. */
  const visit = async (tab, sample = true) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      localStorage.setItem("money-garden:theme", "day"); localStorage.setItem("money-garden:install-hint", "muted");
    });
    const page = await ctx.newPage(); page.on("pageerror", (e) => errs.push(e.message)); page.setDefaultTimeout(5000);
    await page.goto(BASE);
    if (sample) {
      await page.getByRole("button", { name: "Plant sample data", exact: true }).click();
      await page.getByText("Saved", { exact: true }).waitFor();
    }
    await page.getByRole("button", { name: tab, exact: true }).click();
    return { ctx, page };
  };
  /** The whole garden as saved on the device, as text — "nothing changed" means identical. */
  const stored = (page) => page.evaluate(() => localStorage.getItem("money-garden:state-v1"));
  /** Time for a wrong save to land, before saying nothing was saved. */
  const settle = (page) => page.waitForTimeout(400);
  const closed = (form) => form.waitFor({ state: "detached", timeout: 2000 }).then(() => true, () => false);
  const button = (scope, name) => scope.getByRole("button", { name, exact: true });

  // The four forms with a Cancel button. `find` narrows to the open form;
  // `box` is a field to type `value` into, `went` says whether that landed.
  const FORMS = [
    { name: "edit a subscription", tab: "Budgets", pick: (s) => s.commitments.find((c) => c.kind === "sub"),
      open: (page, c) => page.getByLabel(`Edit ${c.name}`, { exact: true }).click(),
      box: "Amount", value: "77", go: "Save", went: (s, c) => s.commitments.find((x) => x.id === c.id).amount === 77 },
    { name: "edit an installment plan", tab: "Budgets", pick: (s) => s.commitments.find((c) => c.kind === "inst"),
      open: (page, c) => page.getByLabel(`Edit ${c.name}`, { exact: true }).click(),
      box: "Per payment", value: "77", go: "Save", went: (s, c) => s.commitments.find((x) => x.id === c.id).amount === 77 },
    { name: "edit a goal", tab: "Garden", pick: (s) => s.goals.find((g) => !g.isEmergency),
      open: (page, g) => page.getByLabel(`Edit goal ${g.name}`, { exact: true }).click(),
      box: "Target amount", value: "7777", go: "Save", went: (s, g) => s.goals.find((x) => x.id === g.id).target === 7777 },
    { name: "draw from a goal", tab: "Garden", pick: (s) => s.goals.find((g) => !g.isEmergency && g.saved > 5),
      open: (page, g) => page.locator("section").filter({ has: page.getByLabel(`Edit goal ${g.name}`, { exact: true }) })
        .getByRole("button", { name: "🪣 Draw from this goal", exact: true }).click(),
      box: /^Amount/, value: "5", go: "🪣 Draw", once: ", once",
      // Exactly one $5 draw: the goal went down once and one entry was logged.
      went: (s, g, before) => Math.abs(s.goals.find((x) => x.id === g.id).saved - (g.saved - 5)) < 0.001 && s.transactions.length === before.transactions.length + 1 },
  ];
  for (const f of FORMS) {
    const { ctx, page } = await visit(f.tab);
    const text = await stored(page); const before = JSON.parse(text); const item = f.pick(before);
    // The open form is the innermost box holding both its buttons and its field.
    const form = page.locator("section, div").filter({ has: button(page, "Cancel") }).filter({ has: page.getByLabel(f.box) }).last();
    /** Put the garden back as it was, so one check can't colour the next. */
    const reset = async () => {
      await page.evaluate((t) => localStorage.setItem("money-garden:state-v1", t), text);
      await page.reload(); await button(page, f.tab).click();
    };
    // The pause: a list ignores taps for 0.4s after its tab opens (double-taps).
    const openAndType = async () => { await page.waitForTimeout(450); await f.open(page, item); await form.getByLabel(f.box).fill(f.value); };

    await openAndType();
    await button(form, "Cancel").press("Enter");
    const gone = await closed(form); await settle(page);
    check(`${f.name}: Enter on Cancel closes the form and changes nothing`, gone && (await stored(page)) === text);
    await reset();

    await openAndType();
    await form.getByRole("combobox").first().press("Enter");
    await settle(page);
    check(`${f.name}: Enter on a dropdown keeps the form open and changes nothing`, (await form.count()) === 1 && (await stored(page)) === text);
    await reset();

    await openAndType();
    await form.getByLabel(f.box).press("Enter");
    let ok = await closed(form); await settle(page);
    check(`${f.name}: Enter in the amount works${f.once ?? ""}`, ok && f.went(JSON.parse(await stored(page)), item, before));
    await reset();

    await openAndType();
    await button(form, f.go).press("Enter");
    ok = await closed(form); await settle(page);
    check(`${f.name}: Enter on "${f.go}" works${f.once ?? ""}`, ok && f.went(JSON.parse(await stored(page)), item, before));
    await ctx.close();
  }

  // The rain barrel's setup card has no Cancel: Enter in a box or on its
  // button sets it up.
  for (const from of ["box", "button"]) {
    const { ctx, page } = await visit("Garden", false);
    const card = page.locator("section").filter({ has: page.getByText("Set up your rain barrel 🛟", { exact: true }) });
    await card.getByLabel("Target amount").fill("6000");
    await card.getByLabel("Already set aside (optional)").fill("100");
    await (from === "box" ? card.getByLabel("Target amount") : button(card, "🛟 Set up the barrel")).press("Enter");
    const ok = await closed(card); await settle(page);
    const g = JSON.parse(await stored(page)).goals.find((x) => x.isEmergency);
    check(`set up the rain barrel: Enter ${from === "box" ? "in a box" : "on its button"} works`, ok && g.target === 6000 && g.saved === 100, `${g.saved} of ${g.target}`);
    await ctx.close();
  }
  check("no page errors", errs.length === 0, errs.join(" | "));
  await browser.close();
} catch (e) { out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 3).join(" | ")); } finally {
  await browser?.close().catch(() => {}); server.kill(); console.log(out.join("\n"));
  // Non-zero exit when any check failed (or none ran) — useful run alone, too.
  process.exitCode = out.length && out.every((l) => l.startsWith("PASS")) ? 0 : 1;
}
