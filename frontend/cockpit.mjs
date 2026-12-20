import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
export async function checkCockpit(page, capture) {
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const files = () => page.locator(".project summary").click();
  async function save() {
    await files();
    const file = page.waitForEvent("download");
    await btn("Save project").click();
    return JSON.parse(await readFile(await (await file).path(), "utf8"));
  }
  const before = await save();
  await btn("Quality cockpit").press("Enter");
  const cards = page.locator(".q-grid button");
  const items = page.locator(".q-item");
  assert.equal(await cards.count(), 8);
  assert.equal(await items.count(), 5);
  assert.match(await cards.nth(0).innerText(), /3\s+of 5/);
  assert.match(await cards.nth(1).innerText(), /5\s+of 5/);
  assert.match(await cards.nth(2).innerText(), /5\s+of 5/);
  assert.match(await cards.nth(3).innerText(), /2\s+of 2/);
  assert.equal(await items.last().getByText("Missing target").count(), 0);
  await capture("cockpit");
  for (const card of await cards.all()) {
    await card.press("Enter");
    assert.equal(await card.getAttribute("aria-pressed"), "true");
    assert.equal(
      await page.locator("#q-list h2").innerText(),
      await card.locator("span").first().innerText(),
    );
  }
  await btn("Show requirements outside this count").click();
  assert.equal(await items.count(), 5);
  await page.getByRole("button", { name: /Model differences/ }).click();
  await page.getByText("No comparable records for this measure.").waitFor();
  await btn("Reset filters").click();
  const search = page.getByLabel("Find text or ID");
  await search.fill("REQ-002");
  assert.equal(await items.count(), 1);
  await page
    .getByRole("combobox", { name: "Rule", exact: true })
    .selectOption("criteria");
  await btn("Dismiss Acceptance criteria needed for REQ-002").press("Enter");
  assert.match(await page.locator(".project summary").innerText(), /unsaved/);
  await page
    .getByRole("combobox", { name: "Suggestions", exact: true })
    .selectOption("active");
  assert.equal(await items.count(), 0);
  const saved = await save();
  assert.equal(saved.dismissals.length, 1);
  assert.deepEqual(
    { ...saved, dismissals: [], updatedAt: before.updatedAt },
    before,
  );
  await files();
  await page.locator(".project input[type=file]").setInputFiles({
    name: "review.briefready.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await page.getByText(/Project opened/).waitFor();
  await btn("Quality cockpit").click();
  await page
    .getByRole("combobox", { name: "Suggestions", exact: true })
    .selectOption("dismissed");
  assert.equal(await items.count(), 1);
  await btn("Restore Acceptance criteria needed for REQ-002").press("Enter");
  await btn("Reset filters").click();
  await search.fill("REQ-002");
  for (const width of [820, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "cockpit overflow " + width,
    );
    if (width === 390) await capture("cockpit-mobile");
  }
  await page.setViewportSize({ width: 1366, height: 860 });
  assert.deepEqual((await save()).dismissals, []);
  await btn("Requirements").click();
  console.log(
    "PASS: eight cockpit controls, no comparison state, filters, keyboard dismissal, project isolation, save/reopen, restore and 820/390/320 layouts",
  );
}
