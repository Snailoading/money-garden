// Editing an entry in the Log's ledger. The edit form used to save on Enter
// from ANYWHERE inside it, so pressing Enter on Cancel saved the changes
// you were cancelling. Enter now saves from the boxes you type in (Amount,
// Note, Date) and does what a button says on a button.
import { chromium } from "playwright";
import { spawn, execSync } from "node:child_process";
import { SP, DIST } from "./paths.mjs";
const PORT = 8162; const BASE = `http://127.0.0.1:${PORT}/`;
try { execSync(`lsof -tnP -iTCP:${PORT} -sTCP:LISTEN | xargs kill`, { stdio: "ignore" }); } catch {}
const server = spawn("python3", [`${SP}/server.py`, DIST, String(PORT)], { stdio: "ignore" });
const out = []; const check = (n, ok, d = "") => out.push(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`);

let browser;
try {
  let pid = null;
  for (let i = 0; i < 50 && pid === null; i++) { try { pid = Number(await (await fetch(BASE + "__pid")).text()); } catch { await new Promise((r) => setTimeout(r, 100)); } }
  if (pid !== server.pid) throw new Error("orphan server");
  browser = await chromium.launch();

  /** A new garden with one $12.50 expense, and that entry's edit form open. */
  const editing = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      localStorage.setItem("money-garden:theme", "day"); localStorage.setItem("money-garden:install-hint", "muted");
    });
    const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.setDefaultTimeout(5000);
    await page.goto(BASE);
    await page.getByRole("button", { name: "Log", exact: true }).click();
    await page.waitForTimeout(450); // the list ignores taps for 0.4s after the tab opens (double-taps)
    await page.getByPlaceholder("0.00").fill("12.50");
    await page.getByPlaceholder("Ramen with Sam").fill("Lunch");
    await page.getByRole("button", { name: "Add expense", exact: true }).click();
    await page.locator("li.mg-row").getByRole("button", { name: /^Edit / }).click();
    // The open form is the list item holding a Save button.
    const form = page.locator("li").filter({ has: page.getByRole("button", { name: "Save", exact: true }) });
    await form.waitFor();
    return { ctx, page, errs, form };
  };
  /** The one entry as saved on the device. */
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("money-garden:state-v1")).transactions[0]);
  /** Saves are queued, so "nothing was saved" needs a moment to be proven wrong. */
  const settle = (page) => page.waitForTimeout(400);
  const closed = (form) => form.waitFor({ state: "detached", timeout: 2000 }).then(() => true, () => false);
  const show = (t) => `${t.type} ${t.amount} "${t.note}" ${t.date}`;

  // 1. Enter on Cancel cancels.
  {
    const { ctx, page, errs, form } = await editing();
    const before = await stored(page);
    await form.getByLabel("Amount").fill("99");
    await form.getByLabel("Note").fill("Oops");
    await form.getByRole("button", { name: "Cancel", exact: true }).press("Enter");
    const gone = await closed(form); await settle(page);
    const after = await stored(page);
    check("Enter on Cancel closes the form and saves nothing", gone && show(after) === show(before), show(after));
    check("no page errors (Enter on Cancel)", errs.length === 0, errs.join(" | "));
    await ctx.close();
  }

  // 2. Enter on the Income pill switches the type and keeps editing.
  {
    const { ctx, page, form } = await editing();
    const before = await stored(page);
    await form.getByRole("button", { name: "💵 Income", exact: true }).press("Enter");
    // Income has no category, so the dropdown leaving proves the switch.
    const switched = await form.getByLabel("Category").waitFor({ state: "detached", timeout: 2000 }).then(() => true, () => false);
    await settle(page);
    const open = await form.count() === 1; const after = await stored(page);
    check("Enter on the Income pill switches the type, form still open, nothing saved", switched && open && show(after) === show(before), `open ${open}, ${show(after)}`);
    await ctx.close();
  }

  // 3. Enter on the Category dropdown belongs to the dropdown (it opens the
  //    list on some systems), so it doesn't save.
  {
    const { ctx, page, form } = await editing();
    const before = await stored(page);
    await form.getByLabel("Amount").fill("99");
    await form.getByLabel("Category").press("Enter");
    await settle(page);
    const open = await form.count() === 1; const after = await stored(page);
    check("Enter on the Category dropdown doesn't save", open && show(after) === show(before), `open ${open}, ${show(after)}`);
    await ctx.close();
  }

  // 4. Enter in each box you type in still saves.
  for (const label of ["Amount", "Note", "Date"]) {
    const { ctx, page, form } = await editing();
    await form.getByLabel("Amount").fill("20");
    await form.getByLabel("Note").fill("Dinner");
    await form.getByLabel(label).press("Enter");
    const gone = await closed(form); await settle(page);
    const after = await stored(page);
    check(`Enter in ${label} saves`, gone && after.amount === 20 && after.note === "Dinner", show(after));
    await ctx.close();
  }

  // 5. Enter on Save saves; Escape still leaves without saving.
  {
    const { ctx, page, form } = await editing();
    await form.getByLabel("Amount").fill("20");
    await form.getByRole("button", { name: "Save", exact: true }).press("Enter");
    const gone = await closed(form); await settle(page);
    const saved = await stored(page);
    check("Enter on Save saves", gone && saved.amount === 20, show(saved));
    await page.locator("li.mg-row").getByRole("button", { name: /^Edit / }).click();
    await form.getByLabel("Amount").fill("99");
    await form.getByLabel("Amount").press("Escape");
    const left = await closed(form); await settle(page);
    const after = await stored(page);
    check("Escape closes the form and saves nothing", left && after.amount === 20, show(after));
    await ctx.close();
  }
  await browser.close();
} catch (e) { out.push("ERROR " + (e.stack || e).toString().split("\n").slice(0, 3).join(" | ")); } finally {
  await browser?.close().catch(() => {}); server.kill(); console.log(out.join("\n"));
  // Non-zero exit when any check failed (or none ran) — useful run alone, too.
  process.exitCode = out.length && out.every((l) => l.startsWith("PASS")) ? 0 : 1;
}
