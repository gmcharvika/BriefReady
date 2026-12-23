import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export async function checkWalkthrough(p) {
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const panel = p.locator(".walk-card");
  const control = (name) => panel.getByRole("button", { name, exact: true });
  const tap = (name) => control(name).click();
  const next = () => tap("Next");
  const hit = (name) => p.locator('[data-walk="' + name + '"]');
  const phase = async (n) => {
    await panel.getByText("Step " + n + " of 6").waitFor();
    assert(
      await panel.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= 0 &&
          r.right <= innerWidth &&
          r.bottom <= innerHeight &&
          document.documentElement.scrollWidth <= innerWidth
        );
      }),
      "layout " + n,
    );
  };
  const shot = async (name) => {
    const box = await p.locator(".walk-highlight").boundingBox();
    const card = await panel.boundingBox();
    assert(
      box.y >= 0 &&
        box.y < card.y &&
        (box.height > card.y ||
          box.y + box.height <= card.y ||
          box.x >= card.x + card.width),
      name + " highlight visible",
    );
    if (process.argv.includes("--capture"))
      await p.screenshot({
        animations: "disabled",
        path: "screenshots/stage17d/" + name + ".png",
      });
  };
  const posts = [];
  p.on("request", (req) => {
    if (req.method() === "POST") posts.push(req.postDataJSON());
  });
  await p.emulateMedia({ reducedMotion: "reduce" });
  await btn("Browse Examples").click();
  await p.getByRole("button", { name: /Northbridge Library/ }).click();
  await p
    .getByText(/Project opened/)
    .first()
    .waitFor();
  const input = p.locator(".editor textarea");
  await btn("Direct input").click();
  const text = (await input.inputValue()) + " Unsaved change.";
  await input.fill(text);
  await p.locator(".mode select").selectOption("ml_only");
  const start = btn("Start Walkthrough");
  await start.press("Enter");
  await phase(1);
  assert(await control("Next").isDisabled());
  assert(await p.locator(".mode select").isDisabled());
  await control("Show highlighted control").press("Enter");
  assert(await hit("sample").evaluate((el) => el === document.activeElement));
  await p.keyboard.press("Escape");
  assert(await panel.evaluate((el) => el === document.activeElement));
  await control("Show highlighted control").press("Enter");
  await p.keyboard.press("Enter");
  await panel.getByText(/Read the bakery/).waitFor();
  assert.equal(await p.locator(".mode select").inputValue(), "demo");
  assert.equal(
    createHash("sha256")
      .update(await input.inputValue())
      .digest("hex"),
    "fb423f55d53f7cb7a18c2720514beeca8d0e14d8b3f1850f26a2e49750d285dd",
  );
  await next();
  await phase(2);
  await tap("Back");
  await phase(1);
  await tap("Restart");
  assert.equal(await input.inputValue(), "");
  await tap("Exit");
  assert.equal(await input.inputValue(), text);
  assert.equal(await p.locator(".mode select").inputValue(), "ml_only");
  assert.match(await p.locator(".project summary").innerText(), /unsaved/);
  assert(await start.evaluate((el) => el === document.activeElement));
  assert.equal(posts.length, 0);

  await start.click();
  await hit("sample").click();
  await next();
  await next();
  assert(await control("Next").isDisabled());
  await hit("analyze").click();
  await phase(3);
  assert.match(await hit("prediction").innerText(), /ML prediction/);
  await shot("desktop-review");
  const inspector = await hit("prediction").boundingBox();
  const coach = await panel.boundingBox();
  assert(coach.x + coach.width < inspector.x);
  await next();
  await hit("correct").selectOption("US");
  await btn("Apply correction").click();
  await p
    .getByText(/Correction saved/)
    .first()
    .waitFor();
  assert(await control("Next").isDisabled());
  await hit("review").click();
  await btn("Undo review").waitFor();
  assert(await btn("Approve requirement").isEnabled());
  await next();
  await phase(4);
  await p
    .locator(".nav-groups button")
    .filter({ hasText: "Requirements" })
    .click();
  await tap("Return to step");
  await hit("question").waitFor();
  await next();
  await hit("answer").fill(
    "Only the baker and the customer who placed the order may see it.",
  );
  await tap("Show submit answers");
  await hit("submit").click();
  await panel.getByText("Answer recorded").waitFor();
  await next();
  await phase(5);
  await hit("criterion").click();
  await p
    .getByRole("dialog")
    .getByRole("textbox", { name: "Condition", exact: true })
    .fill("When the bakery is taking custom orders");
  await btn("Save draft").click();
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
  await next();
  await hit("test")
    .getByRole("button", { name: /Suggest positive test/ })
    .click();
  await btn("Save test draft").click();
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
  await next();
  await phase(6);
  assert.match(await hit("preview").innerText(), /Little Oven/);
  await next();
  const download = p.waitForEvent("download");
  await btn("JSON").click();
  const exported = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  assert.equal(exported.brief.mode, "offline_demo");
  assert.equal(exported.brief.confirmed_answers.length, 1);
  assert.deepEqual(exported.sessionApprovals, []);
  await tap("Finish");
  await panel.getByText("Walkthrough complete").waitFor();
  await tap("Return to workspace");
  assert.equal(await input.inputValue(), text);
  assert.match(await p.locator(".project summary").innerText(), /Northbridge/);
  assert.match(await p.locator(".project summary").innerText(), /unsaved/);
  await p.locator(".project summary").click();
  const save = p.waitForEvent("download");
  await btn("Save project").click();
  const saved = JSON.parse(await readFile(await (await save).path(), "utf8"));
  const original = JSON.parse(
    await readFile("../examples/library.briefready.json", "utf8"),
  );
  assert.deepEqual(saved.history, original.history);
  assert.deepEqual(saved.brief, original.brief);
  assert.equal(saved.draft.text, text);
  assert.equal(saved.draft.mode, "ml_only");
  console.log(
    "PASS: desktop walkthrough, offline correction, review, answer, criterion, test, export and exact project restoration",
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator(".experience-picker summary").click();
  await p
    .locator(".experience-picker")
    .getByRole("button", { name: /^Guided/ })
    .click();
  await start.click();
  await phase(1);
  await hit("sample").click();
  await next();
  await phase(2);
  await next();
  await shot("mobile-analyze");
  await hit("analyze").click();
  await phase(3);
  await next();
  await p.locator(".filters input").first().fill("No result for this text");
  await tap("Return to step");
  await hit("review").waitFor();
  await tap("Skip");
  await phase(4);
  await shot("mobile-clarification");
  await p.setViewportSize({ width: 320, height: 640 });
  await next();
  await phase(4);
  await tap("Skip");
  await phase(5);
  await next();
  await next();
  await phase(6);
  await tap("Exit");
  assert.equal(await input.inputValue(), text);
  assert.equal(
    (await p.locator(".experience-picker summary").innerText()).trim(),
    "Guided",
  );
  assert.deepEqual(
    posts.map((d) => d.mode),
    ["demo", "demo", "demo", "demo"],
  );
  console.log(
    "PASS: Guided mobile, skip, missing target recovery, keyboard, only demo requests",
  );
}
