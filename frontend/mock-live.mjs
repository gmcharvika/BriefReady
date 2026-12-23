import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkMockLive(page) {
  const click = (name) => page.getByRole("button", { name }).first().click();
  const description =
    "Students can reserve library books. Search should be fast.";
  async function confirm(path, local = false) {
    const dialog = page.getByRole("dialog");
    if (!local) await dialog.getByText(/sends the project/).waitFor();
    const response = page.waitForResponse(
      (r) => r.url().endsWith(path) && r.request().method() === "POST",
    );
    if (local) {
      assert.equal(await dialog.count(), 0);
      await click("Apply correction");
    } else await dialog.getByText("Continue").click();
    const res = await response;
    assert.equal(res.status(), 200);
    const brief = await res.json();
    assert.equal(brief.mode, "live_gemini");
    assert.equal(brief.is_simulated, false);
    assert.equal(brief.original_description, description);
    assert.deepEqual(
      brief.requirements.map((r) => r.id),
      ["REQ-001", "REQ-002"],
    );
    assert.deepEqual(
      brief.requirements.map((r) => r.source_excerpt),
      ["Students can reserve library books.", "Search should be fast."],
    );
    await dialog.waitFor({ state: "hidden" });
    return brief;
  }

  const original = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  const mode = page.locator(".editor .mode select");
  await mode.selectOption("live");
  const box = await mode.boundingBox();
  assert(
    box.y + box.height <=
      (
        await page
          .getByRole("button", { name: "Analyze Requirements" })
          .boundingBox()
      ).y,
  );
  await page.setViewportSize(original);
  assert.equal(await page.locator(".mode select").inputValue(), "live");
  await page.locator(".editor input").fill("Synthetic library");
  await page.locator(".editor textarea").fill(description);
  await click("Analyze Requirements");
  await click("Cancel");
  for (const [scenario, status, message] of [
    ["provider unavailability", 503, "Gemini is temporarily unavailable."],
    ["transport timeout", 504, "The Gemini request timed out."],
    ["quota exhaustion", 429, "Gemini's rate limit or quota was reached."],
  ]) {
    const input = "Simulate " + scenario;
    await page.locator(".editor textarea").fill(input);
    await click("Analyze Requirements");
    const dialog = page.getByRole("dialog");
    await dialog.getByText(/sends the project/).waitFor();
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/analyze") && r.request().method() === "POST",
    );
    await dialog.getByText("Continue").click({ clickCount: 2 });
    const res = await response;
    assert.equal(res.status(), status);
    const body = await res.json();
    assert(body.message.startsWith(message + " No automatic retry was made."));
    assert(body.message.includes("offline mode"));
    await page.getByText(body.message, { exact: true }).first().waitFor();
    assert.equal(await page.locator(".editor textarea").inputValue(), input);
  }
  await page.locator(".editor textarea").fill(description);
  await click("Analyze Requirements");
  const first = await confirm("/api/analyze");
  assert.match(
    await page.locator(".track").innerText(),
    /ML vs Gemini[\s\S]*Matching labels do not prove accuracy/,
  );
  assert.deepEqual(
    first.requirements.map((r) => r.ml_prediction.predicted_label),
    ["L", "F"],
  );
  assert.deepEqual(
    first.requirements.map((r) => r.gemini_suggested_category),
    ["F", "PE"],
  );
  await page.getByText("2 disagreements").waitFor();
  await page.getByText("Gemini suggestion", { exact: false }).waitFor();
  await page.locator("[name=code]").selectOption("F");
  const corrected = await confirm("/api/clarify/record", true);
  assert.equal(corrected.requirements[0].effective_category, "F");
  await click("Clarifications");
  const history = [];
  for (const seconds of [3, 2]) {
    if (history.length) await click("Revise answer");
    const answer = "Search results must appear within " + seconds + " seconds.";
    await page
      .getByRole("region", { name: "Q-001" })
      .locator("textarea")
      .fill(answer);
    await click("Submit and request AI revision");
    const updated = await confirm("/api/clarify");
    history.push({ question_id: "Q-001", answer });
    assert.equal(updated.brief_id, first.brief_id);
    assert.deepEqual(updated.confirmed_answers, history);
    assert.equal(updated.requirements[1].text, answer);
    assert.equal(updated.requirements[0].user_corrected_category, "F");
    assert.deepEqual(
      updated.gaps.map((g) => g.id),
      ["GAP-002"],
    );
    assert.equal(updated.clarification_questions[1].status, "open");
    await page.getByText("Saved answer", { exact: true }).waitFor();
  }
  await click("Final brief");
  await page
    .locator("article .criterion")
    .filter({ hasText: "2 seconds" })
    .waitFor();
  const download = page.waitForEvent("download");
  await click("JSON");
  const data = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  assert.deepEqual(data.brief.confirmed_answers, history);
  assert.equal(data.brief.unresolved_questions_count, 1);
  assert.equal(
    data.requirementRecords[1].original.text,
    first.requirements[1].text,
  );
  assert.deepEqual(
    data.requirementRecords[1].links[0].history,
    history.map((a) => a.answer),
  );
}
