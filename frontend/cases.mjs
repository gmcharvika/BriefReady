import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
export async function checkCases(p, capture) {
  const nav = (name) =>
    p.locator("nav button").filter({ hasText: name }).click();
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const dialog = p.getByRole("dialog");
  const menu = () => p.locator(".project summary").click();
  async function download(name) {
    const wait = p.waitForEvent("download");
    await click(name);
    return readFile(await (await wait).path(), "utf8");
  }
  await nav("Test Case Studio");
  await click("Go to workspace");
  await p.getByRole("button", { name: "Browse Examples" }).click();
  await p.getByRole("button", { name: /Campus library/ }).click();
  await click("Analyze Requirements");
  await p.getByText(/5 extracted/).waitFor();
  await nav("Quality cockpit");
  await click("Tests for REQ-002");
  assert(await btn("Custom test").isDisabled());
  await click("Open criteria");
  await click("Custom criterion");
  await dialog
    .getByLabel("Condition")
    .fill("When the librarian processes a return");
  await dialog.getByLabel("Expected result").fill("The loan is closed");
  await click("Save draft");
  await click("Test cases");
  await btn("Suggest positive test").press("Enter");
  assert.equal(
    await dialog
      .getByRole("textbox", { name: "When", exact: true })
      .inputValue(),
    "the librarian processes a return",
  );
  await click("Save test draft");
  assert(await btn("Approve test").isDisabled());
  await click("Criteria for REQ-002");
  await click("Approve criterion");
  await click("Test cases");
  await click("Approve test");
  const counts = p.locator(".tc-counts");
  await counts.getByText("1 / 5").waitFor();
  await click("Custom test");
  await dialog.getByRole("checkbox", { name: /AC-/ }).check();
  await dialog
    .getByRole("textbox", { name: "Given", exact: true })
    .fill("=UNTRUSTED()");
  await dialog
    .getByRole("textbox", { name: "When", exact: true })
    .fill("Manual return");
  await dialog
    .getByRole("textbox", { name: "Then", exact: true })
    .fill("<b>Check status</b>");
  await click("Save test draft");
  await click("Reject test");
  await p.getByLabel("Search tests").fill("manual");
  const csv = await download("Export CSV");
  assert(csv.includes("'=UNTRUSTED()"));
  assert(!csv.includes("loan is closed"));
  assert(
    (await download("Export Markdown")).includes("    <b>Check status</b>"),
  );
  await p.getByLabel("Search tests").fill("");
  await p.getByLabel("Test status").selectOption("approved");
  await click("Edit test");
  await dialog
    .getByRole("textbox", { name: "Then", exact: true })
    .fill("Verify the loan is closed");
  await click("Save test draft");
  await counts.getByText("0 / 5").waitFor();
  await click("Approve test");
  await p.locator(".tc-list button").first().press("Enter");
  assert(
    await p
      .locator(".tc article")
      .evaluate((e) => document.activeElement === e),
  );
  await capture("test-studio");
  await p.setViewportSize({ width: 360, height: 780 });
  await capture("test-studio-mobile");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click("Edit test");
  assert(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 1366, height: 900 });
  await click("Criteria for REQ-002");
  await click("Edit");
  await dialog.getByLabel("Condition").fill("When a return is recorded");
  await click("Save draft");
  await click("Approve criterion");
  await click("Test cases");
  await counts.getByText("0 / 5").waitFor();
  await click("Review stale test");
  await click("Save test draft");
  await click("Approve test");
  await menu();
  const file = await download("Save project");
  await menu();
  await p.locator(".project input[type=file]").setInputFiles({
    name: "cases.briefready.json",
    mimeType: "application/json",
    buffer: Buffer.from(file),
  });
  await p.getByText(/Project opened/).waitFor();
  await nav("Project history");
  await p
    .getByRole("combobox", { name: "Change type" })
    .selectOption("Test case");
  await p
    .getByText(/Then Verify the loan is closed/)
    .first()
    .waitFor();
  await nav("Requirement map");
  await p.locator(".map-node").filter({ hasText: "REQ-002" }).click();
  await click("Test cases");
  await counts.getByText("1 / 5").waitFor();
  await click("View REQ-002");
  await nav("Impact analyzer");
  await p
    .getByRole("combobox", { name: "Requirement", exact: true })
    .selectOption({ index: 1 });
  await p
    .getByRole("button", { name: /Inspect test/ })
    .first()
    .click();
  await p.getByText(/Execution on this revision/).waitFor();
  console.log(
    "PASS: Studio creation, keyboard, approvals, rejection, filtered downloads, mobile, stale repair, history, reopen, map, cockpit and impact links",
  );
}
