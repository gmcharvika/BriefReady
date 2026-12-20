import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkDiscovery(page, posts, capture) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = async (name) => button(name).click();
  const own = (name) =>
    page.getByRole("textbox", {
      name: name + " · your own words",
      exact: true,
    });
  const text = page.getByRole("textbox", { name: "Project description" });
  const name = page.getByRole("textbox", { name: "Project name" });
  const menu = () => page.locator(".project summary").click();
  async function save() {
    await menu();
    const file = page.waitForEvent("download");
    await click("Save project");
    return JSON.parse(await readFile(await (await file).path(), "utf8"));
  }
  async function open(p) {
    await menu();
    await page.locator("input[type=file]").setInputFiles({
      name: "guided.briefready.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(p)),
    });
  }
  const step = async (n) => {
    const progress = page.getByRole("progressbar", {
      name: "Discovery progress",
    });
    assert.equal(await progress.getAttribute("value"), String(n));
    assert.equal(await progress.getAttribute("max"), "8");
    assert(
      await page
        .locator(".guide-progress h2")
        .evaluate((e) => document.activeElement === e),
    );
  };
  const fits = async (width) => {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow at " + width,
    );
  };
  const direct = "A different idea for the direct editor.";
  await text.fill(direct);
  await button("Guided discovery").press("Enter");
  await step(1);
  await click("Review now");
  await step(8);
  assert.equal(await text.inputValue(), "");
  assert(await button("Analyze Requirements").isDisabled());
  await click("Edit Project idea");
  await page.locator(".guide-help summary").first().press("Enter");
  await page.getByText(/neighbourhood tool library/).waitFor();
  await button("Online shop").press("Space");
  assert.equal(
    await button("Online shop").getAttribute("aria-pressed"),
    "true",
  );
  await own("Purpose").fill("Help local artists sell prints.");
  await click("Next");
  await step(2);
  await click("Shoppers");
  await click("Sellers");
  await click("Next");
  await step(3);
  await click("Track orders");
  await own("Core features").fill("Offer gift wrapping");
  await click("Back");
  assert.equal(await button("Shoppers").getAttribute("aria-pressed"), "true");
  await click("Next");
  await click("Direct input");
  assert.equal(await text.inputValue(), direct);
  await click("Guided discovery");
  await step(3);
  assert.equal(await own("Core features").inputValue(), "Offer gift wrapping");
  await menu();
  await click("New project");
  await click("Cancel");
  assert(
    await page.evaluate(
      () =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    ),
  );
  await capture("discovery-desktop");
  const partial = await save();
  assert(
    await page.evaluate(() =>
      window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    ),
  );
  assert.equal(partial.discovery.step, 2);
  assert.equal(partial.history.length, 0);
  assert.equal(partial.draft.text, direct);
  await own("Core features").fill("Keep this unsaved edit");
  await open(partial);
  await click("Cancel");
  assert.equal(
    await own("Core features").inputValue(),
    "Keep this unsaved edit",
  );
  await open(partial);
  await click("Continue");
  await page.getByText(/Project opened/).waitFor();
  assert.equal(await own("Core features").inputValue(), "Offer gift wrapping");
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [768, 390, 320]) await fits(width);
  await click("Dismiss file message");
  await capture("discovery-mobile");
  await click("Next");
  await click("Website");
  await click("Next");
  await click("Skip for now");
  await step(6);
  assert.equal(
    await page
      .getByRole("group", {
        name: /How fast|What needs protection|How should the service/,
      })
      .count(),
    3,
  );
  assert.equal(
    await page
      .locator(".guide textarea")
      .evaluateAll((nodes) =>
        nodes.every((n) => n.labels.length && n.maxLength === 600),
      ),
    true,
  );
  await click("Quick search results");
  await click("Require sign-in");
  await click("Daily backups");
  await fits(390);
  await click("Next");
  await own("Constraints").fill("Launch in May");
  await click("Review description");
  await step(8);
  await fits(320);
  const generated = await text.inputValue();
  for (const value of [
    "Online shop",
    "Help local artists sell prints.",
    "Shoppers",
    "Sellers",
    "Track orders",
    "Offer gift wrapping",
    "Website",
    "Quick search results",
    "Require sign-in",
    "Daily backups",
    "Launch in May",
  ])
    assert(generated.includes(value), value);
  for (const value of [
    "neighbourhood",
    "Design preferences",
    "Additional information",
    "Browse products",
    direct,
  ])
    assert(!generated.includes(value));
  await name.fill("Print shop");
  await name.press("Enter");
  await text.fill(generated + "\nSend an email after purchase.");
  await click("Edit Features");
  await click("Browse products");
  await click("Review now");
  assert(await button("Analyze Requirements").isDisabled());
  await fits(1366);
  const conflict = await save();
  await open(conflict);
  await page.getByText(/Project opened/).waitFor();
  assert(await button("Analyze Requirements").isDisabled());
  await click("Replace edits with updated draft");
  assert((await text.inputValue()).includes("Browse products"));
  const edited = (await text.inputValue()) + "\nSend an email after purchase.";
  await text.fill(edited);
  await click("Back");
  await own("Additional information").fill("Internal planning note");
  await click("Review description");
  await click("Keep my edited text");
  await capture("discovery-review");
  const review = await save();
  await open(review);
  await page.getByText(/Project opened/).waitFor();
  assert.equal(await text.inputValue(), edited);
  assert.equal(posts(), 0);
  const sent = page.waitForRequest((r) => r.method() === "POST");
  await click("Analyze Requirements");
  assert.deepEqual((await sent).postDataJSON(), {
    mode: "demo",
    project_description: edited,
  });
  await page.locator(".rows button").first().waitFor();
  assert.equal(posts(), 1);
  await click("Project history");
  await page
    .getByText(/Guided discovery · Submitted description/)
    .first()
    .click();
  await page
    .locator(".history-detail blockquote")
    .filter({ hasText: "Send an email after purchase." })
    .first()
    .waitFor();
  const analyzed = await save();
  assert.equal(analyzed.history[0].intake.description, edited);
  assert.equal(analyzed.brief.original_description, edited);
  assert.equal(analyzed.history[0].intake.method, "guided");
  await open(analyzed);
  await page.getByText(/Project opened/).waitFor();
  assert.deepEqual(await save(), analyzed);
  assert.equal(posts(), 1);
  await menu();
  await click("New project");
  await page.getByText(/New project started/).waitFor();
  assert.equal(await text.inputValue(), "");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1366, height: 860 });
  console.log(
    "PASS: guided keyboard, contextual choices, skips, draft protection, mobile, review conflict, explicit analysis and provenance",
  );
}
