// Run smoke.mjs --stage18 with BRIEFREADY_REVIEW_FILE pointing to the
// preserved Little Oven live project containing the REQ-007 draft.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { adapter } from "./test-adapter.mjs";

export async function checkRecording(p) {
  const file = process.env.BRIEFREADY_REVIEW_FILE;
  const original = JSON.parse(await readFile(file, "utf8"));
  const before = original.brief;
  assert.equal(before.mode, "live_gemini");
  assert.equal(original.corrections["REQ-007"].code, "PO");
  const button = (name) => p.getByRole("button", { name, exact: true });
  const picker = p.locator(".experience-picker");
  const menu = async () => {
    if (!(await p.locator(".project summary").isVisible()))
      await button("Toggle navigation").click();
    await p.locator(".project summary").click();
  };
  const save = async () => {
    await menu();
    const download = p.waitForEvent("download");
    await button("Save project").click();
    return JSON.parse(await readFile(await (await download).path(), "utf8"));
  };
  await menu();
  await p.locator(".project input[type=file]").setInputFiles(file);
  await p.getByText(/Project opened/).waitFor();
  await button("Dismiss file message").click();
  const nav = async (i) => {
    if (p.viewportSize().width <= 930)
      await button("Toggle navigation").click();
    await p
      .locator(".nav-groups button")
      .filter({ hasText: adapter.pages[i] })
      .press("Enter");
    await p
      .locator("main")
      .getByRole("heading", { level: 1 })
      .first()
      .waitFor();
  };
  let professionalPreview;
  const folder = "screenshots/stage18b";
  if (process.argv.includes("--capture"))
    await mkdir(folder, { recursive: true });
  for (const [i, width, name] of [
    [0, 1440, "workspace"],
    [1, 1366, "review"],
    [2, 390, "questions"],
    [7, 960, "quality"],
    [8, 820, "checks"],
    [3, 1440, "document"],
  ]) {
    await p.setViewportSize({ width, height: width < 930 ? 940 : 900 });
    await nav(i);
    for (const mode of ["Professional", "Guided"]) {
      if (mode === "Guided") {
        await picker.locator("summary").click();
        await picker.getByRole("button", { name: /^Guided / }).press("Enter");
      }
      assert.equal(
        await p.locator("main").getAttribute("aria-label"),
        (mode === "Guided" ? adapter.guidedPages : adapter.pages)[i],
      );
      await p.evaluate(() => document.fonts.ready);
      assert(
        await p.locator(".brand").evaluate((el) => {
          const r = document.createRange();
          r.selectNodeContents(
            [...el.childNodes].find((n) =>
              n.textContent.includes("BriefReady"),
            ),
          );
          return (
            r.getClientRects().length === 1 &&
            r.getBoundingClientRect().right <=
              el.closest("nav").getBoundingClientRect().right &&
            document.documentElement.scrollWidth <= innerWidth + 1
          );
        }),
        name + " " + mode,
      );
      if (i === 3 && mode === "Professional")
        professionalPreview = await p.locator(".srs article").textContent();
      if (i === 3 && mode === "Guided") {
        assert.equal(
          await p.locator(".srs article").textContent(),
          professionalPreview,
        );
        await p.emulateMedia({ media: "print" });
        assert(await p.locator(".journey").isHidden());
        assert(await p.locator(".srs article").isVisible());
        await p.emulateMedia({ media: "screen" });
      }
      if (
        process.argv.includes("--capture") ||
        process.argv.includes("--capture-" + name + "-" + mode)
      )
        await p.screenshot({
          path: folder + "/" + name + "-" + mode + ".png",
          animations: "disabled",
        });
    }
    await picker.locator("summary").click();
    await picker.getByRole("button", { name: /^Professional / }).click();
  }
  await nav(1);
  await p.locator("button.row").filter({ hasText: "REQ-007" }).click();
  const approve = button("Approve requirement");
  assert(await approve.isDisabled());
  const path = "**/api/clarify/record";
  await p.route(path, (r) =>
    r.fulfill({ status: 503, json: { message: "Synthetic failure" } }),
  );
  await button("Apply correction").click();
  await p.getByText(/Synthetic failure/).waitFor();
  assert(await approve.isDisabled());
  assert.deepEqual((await save()).corrections, original.corrections);
  await p.unroute(path);
  await button("Apply correction").click();
  await p.getByText(/Correction saved/).waitFor();
  assert(await approve.isEnabled());
  const corrected = await save();
  const r = corrected.brief.requirements[6];
  assert.equal(r.effective_category, "PO");
  assert.equal(
    r.user_correction_reason,
    original.corrections["REQ-007"].reason,
  );
  for (const key of [
    "text",
    "source_excerpt",
    "ml_prediction",
    "gemini_suggested_category",
  ])
    assert.deepEqual(r[key], before.requirements[6][key]);
  assert.equal(corrected.brief.summary.user_override_count, 1);
  assert.equal(corrected.identities[6].review, "pending");
  await p.setViewportSize({ width: 320, height: 640 });
  await nav(2);
  const q = p.getByRole("region", { name: "Q-001" });
  assert.match(await q.innerText(), /SMS, email or WhatsApp/);
  const other = p.getByRole("region", { name: "Q-002" });
  assert.equal(
    await other.locator("textarea").inputValue(),
    original.notes["Q-002"],
  );
  assert.equal(
    await q.locator("textarea").inputValue(),
    original.notes["Q-001"],
  );
  assert.match(await other.innerText(), /starting price/);
  await other.getByRole("button", { name: "Clear draft" }).click();
  const field = q.locator("textarea");
  await field.fill("Email only for this regression test.");
  assert.equal((await save()).notes["Q-001"], await field.inputValue());
  assert.equal(
    await p.locator('[data-walk="submit"]').innerText(),
    "Submit answers (1)",
  );
  await q.locator(".jump-submit").press("Enter");
  assert(
    await p
      .locator('[data-walk="submit"]')
      .evaluate((b) => document.activeElement === b),
  );
  await p.keyboard.press("Enter");
  await p.getByText(/Answers recorded in this project/).waitFor();
  const result = await save();
  assert.deepEqual(result.brief.requirements, corrected.brief.requirements);
  assert.deepEqual(result.brief.gaps, before.gaps);
  assert.equal(result.brief.unresolved_questions_count, 1);
  assert.equal(result.brief.confirmed_answers.length, 1);
  assert(result.history.length > corrected.history.length);
  await menu();
  await p.locator(".project input[type=file]").setInputFiles({
    name: "check.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(result)),
  });
  await p.getByText(/Project opened/).waitFor();
  assert.deepEqual(await save(), result);
  console.log(
    "PASS: branding, saved live draft failure and correction, mobile answer, unchanged evidence, history and reopening",
  );
}
