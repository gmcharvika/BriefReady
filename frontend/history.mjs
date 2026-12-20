import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// The API is disconnected after opening a saved mock Live Gemini project.
export async function checkHistory(page, snapshot, original) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const files = page.locator(".project summary");
  const details = page.locator(".history-detail");
  const timeline = page.locator(".history ol button");
  const req = page.getByRole("combobox", { name: "Requirement", exact: true });
  const kind = page.getByRole("combobox", { name: "Change type" });
  await button("Requirements").click();
  await page.locator(".rows button").nth(1).click();
  await button("Approve requirement").click();
  await button("Project history").press("Enter");
  await kind.selectOption({ label: "Review" });
  await details.getByText("Approved by user").waitFor();
  await req.selectOption(snapshot.identities[0].uuid);
  await page.getByText(/No changes match/).waitFor();
  await kind.selectOption({ label: "Category" });
  await details.getByText(/Category changed from/).waitFor();
  await req.selectOption(snapshot.identities[1].uuid);
  await kind.selectOption({ label: "Wording" });
  assert.equal(await timeline.count(), 2);
  assert.equal(await details.locator("del").first().innerText(), "3");
  assert.equal(await details.locator("ins").first().innerText(), "2");
  await timeline.last().press("Enter");
  await button("Compare versions").click();
  await details.getByText("Selected version", { exact: true }).waitFor();
  await details.getByText("Current version", { exact: true }).waitFor();
  await button("Restore this version").press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByText("After restoring", { exact: true }).waitFor();
  assert((await dialog.innerText()).includes("Review required"));
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await timeline.count(), 2);
  await button("Restore this version").click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth));
  await button("Confirm restore").click();
  await page.getByText(/Version restored/).waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await kind.selectOption({ label: "Restored" });
  assert.equal(await timeline.count(), 1);
  await details.getByText(/Restored REQ-002/).waitFor();
  await button("Final brief").click();
  await page
    .locator("article .criterion")
    .filter({ hasText: "3 seconds" })
    .waitFor();
  for (const name of ["JSON", "Markdown"]) {
    const exported = page.waitForEvent("download");
    await button(name).click();
    const text = await readFile(await (await exported).path(), "utf8");
    assert(!text.includes("ProjectOnlyMarker"));
    assert(text.includes("3 seconds"));
  }
  await files.click();
  const download = page.waitForEvent("download");
  await button("Save project").click();
  const content = await readFile(await (await download).path());
  const saved = JSON.parse(content);
  assert.equal(saved.schemaVersion, 9);
  const { adapter } = await import("./test-adapter.mjs");
  assert(adapter.coverage(snapshot)[1].covered);
  assert(!adapter.coverage(saved)[1].covered);
  assert(
    [...adapter.traceIndex(saved).entities.values()].every((e) => e.stale),
  );
  assert.equal(saved.history.length, snapshot.history.length + 2);
  assert.deepEqual(
    saved.history.slice(0, snapshot.history.length),
    snapshot.history,
  );
  assert.equal(saved.history.at(-2).decisions[0].state, "approved");
  assert.equal(saved.history.at(-1).source, "restore");
  assert.equal(saved.identities[1].review, "pending");
  assert.equal(saved.brief.confirmed_answers.length, 3);
  assert.deepEqual(saved.initial, snapshot.initial);
  await files.click();
  await page.locator("input[type=file]").setInputFiles({
    name: "history.briefready.json",
    mimeType: "application/json",
    buffer: content,
  });
  await page.getByText(/Project opened/).waitFor();
  await button("Project history").click();
  await details.getByText(/Restored REQ-002/).waitFor();
  const legacy = { ...original, schemaVersion: 1 };
  delete legacy.report;
  delete legacy.dismissals;
  delete legacy.document;
  delete legacy.discovery;
  delete legacy.history;
  delete legacy.headRevisionId;
  await files.click();
  await page.locator("input[type=file]").setInputFiles({
    name: "legacy.briefready.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(legacy)),
  });
  await page.getByText(/preserved as imported state/).waitFor();
  await button("Project history").click();
  await details
    .getByText(/Earlier date unknown/)
    .first()
    .waitFor();
  assert.equal(await button("Restore this version").count(), 0);
  console.log(
    "PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration",
  );
}
