import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export async function checkSamples(page) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const browse = button("Browse Examples");
  const shortcut = button("Try Little Oven");
  const dialog = page.getByRole("dialog", { name: "Browse Examples" });
  const name = page.locator(".editor input");
  const text = page.locator(".editor textarea");
  const mode = page.locator(".mode select");
  const analyze = button("Analyze Requirements");
  const focused = async (el) =>
    page.waitForFunction(
      (node) => node === document.activeElement,
      await el.elementHandle(),
    );
  const choose = async (title) => {
    await browse.click();
    await dialog.getByRole("button", { name: new RegExp("^" + title) }).click();
  };
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ reducedMotion: "reduce" });
  if (process.argv.includes("--screenshots")) {
    for (const [size, width, height] of [
      ["desktop", 1440, 900],
      ["laptop", 1366, 768],
      ["mobile", 390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => {
        document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      await page.screenshot({ path: `screenshots/stage17b/${size}-empty.png` });
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await mode.selectOption("ml_only");
  await shortcut.focus();
  await page.keyboard.press("Enter");
  await focused(text);
  assert.equal(await mode.inputValue(), "demo");
  const baseline = await text.inputValue();
  assert.equal(
    createHash("sha256").update(baseline).digest("hex"),
    "fb423f55d53f7cb7a18c2720514beeca8d0e14d8b3f1850f26a2e49750d285dd",
  );
  for (const [size, width, height] of [
    ["desktop", 1440, 900],
    ["laptop", 1366, 768],
    ["compact", 1280, 720],
    ["tablet", 820, 1050],
    ["mobile", 390, 844],
    ["narrow", 320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    const shot = async (state) => {
      if (process.argv.includes("--screenshots"))
        await page.screenshot({
          path: `screenshots/stage17b/${size}-${state}.png`,
        });
    };
    await shot("editor");
    const bounds = await analyze.boundingBox();
    console.log(
      size,
      "Analyze bottom",
      Math.ceil(bounds.y + bounds.height),
      "viewport",
      height,
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width >= 931) assert(bounds.y + bounds.height <= height);
    await browse.focus();
    await page.keyboard.press("Enter");
    await dialog.waitFor();
    await focused(button("Close examples"));
    assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await shot("examples");
    if (size === "narrow") {
      const background = await page.evaluate(() => window.scrollY);
      const start = await dialog.evaluate((el) => el.scrollTop);
      for (const title of [
        "Little Oven",
        "Campus library",
        "Clinic scheduler",
        "Local marketplace",
        "Northbridge Library",
        "HackHub",
      ]) {
        const row = dialog.getByRole("button", {
          name: new RegExp("^" + title),
        });
        await page.keyboard.press("Tab");
        await focused(row);
        await row.click({ trial: true });
        assert(
          await row.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const panel = el.closest("dialog").getBoundingClientRect();
            return (
              box.top >= panel.top &&
              box.bottom <= panel.bottom &&
              box.top >= 0 &&
              box.bottom <= innerHeight
            );
          }),
          title,
        );
        assert.equal(await page.evaluate(() => window.scrollY), background);
      }
      const end = await dialog.evaluate((el) => el.scrollTop);
      assert(end > start);
      console.log("All six options reachable, dialog scroll (px)", start, end);
    }
    await page.keyboard.press("Escape");
    await focused(browse);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await browse.click();
  await button("Close examples").click();
  await focused(browse);
  await text.fill("Preserve my unfinished description");
  await shortcut.click();
  await button("Cancel").click();
  await focused(shortcut);
  assert.equal(await text.inputValue(), "Preserve my unfinished description");
  await choose("Clinic scheduler");
  await button("Cancel").click();
  await focused(browse);
  assert.equal(await text.inputValue(), "Preserve my unfinished description");
  for (const [title, prefix] of [
    ["Campus library", "Students should"],
    ["Clinic scheduler", "Patients can"],
    ["Local marketplace", "Local makers"],
    ["Little Oven", baseline],
  ]) {
    if (title === "Little Oven") {
      await browse.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await focused(dialog.getByRole("button", { name: /^Little Oven/ }));
      await page.keyboard.press("Enter");
    } else await choose(title);
    await button("Continue").click();
    await focused(text);
    assert.equal(await name.inputValue(), title);
    assert((await text.inputValue()).startsWith(prefix));
    await text.fill("My draft");
  }
  await choose("Northbridge Library");
  await button("Cancel").click();
  await focused(browse);
  assert.equal(await text.inputValue(), "My draft");
  await choose("Northbridge Library");
  await button("Continue").click();
  await page
    .getByText(/Project opened/)
    .first()
    .waitFor();
  await page.locator(".project summary").click();
  const download = page.waitForEvent("download");
  await button("Save project").click();
  const saved = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  const original = JSON.parse(
    await readFile("../examples/library.briefready.json", "utf8"),
  );
  assert.deepEqual(saved.history, original.history);
  assert.deepEqual(saved.brief, original.brief);
  const partial = "Within \u27e6time and unit\u27e7.";
  await page.locator(".project summary").click();
  await page.locator(".project input[type=file]").setInputFiles({
    name: "incomplete.briefready.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify(original).replaceAll("Within 2 seconds.", partial),
    ),
  });
  await page
    .getByText(/Incomplete answers were reopened/)
    .first()
    .waitFor();
  assert.match(await page.locator(".project summary").innerText(), /unsaved/);
  await page
    .locator(".nav-groups button")
    .filter({ hasText: "Clarifications" })
    .click();
  await page.getByText(/2 open .* 0 answered/).waitFor();
  const draft = page.getByLabel("Your answer Q-001");
  assert.equal(await draft.inputValue(), partial);
  const submit = page.getByRole("button", { name: /Submit answers/ });
  assert(await submit.isDisabled());
  await draft.fill("Within 2 seconds.");
  assert(await submit.isEnabled());
  await page
    .locator(".nav-groups button")
    .filter({ hasText: "Workspace" })
    .click();
  await button("Direct input").click();
  await shortcut.click();
  await button("Continue").click();
  await focused(text);
  assert.equal(await text.inputValue(), baseline);
  assert(await button("Requirements").isEnabled());
  console.log(
    "PASS: editable examples, worked project, draft protection, focus, responsive layouts and offline shortcut",
  );
}
