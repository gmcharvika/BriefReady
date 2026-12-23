import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
export async function checkStudio(p, capture) {
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const nav = (name) =>
    p.locator("nav button").filter({ hasText: name }).click();
  const dialog = p.getByRole("dialog");
  const card = p.locator("section.ac-card");
  const requirement = p.getByRole("combobox", {
    name: "Requirement",
    exact: true,
  });
  const choose = async () => requirement.selectOption({ index: 2 });
  async function download(name) {
    const wait = p.waitForEvent("download");
    await click(name);
    return readFile(await (await wait).path(), "utf8");
  }
  const menu = () => p.locator(".project summary").click();
  await nav("Acceptance criteria");
  await click("Go to workspace");
  await p.getByRole("button", { name: "Browse Examples" }).click();
  await p.getByRole("button", { name: /Campus library/ }).click();
  await click("Analyze Requirements");
  await p.getByText(/5 extracted/).waitFor();
  await nav("Clarifications");
  const q = p.getByRole("region", { name: "Q-001" });
  await q.locator("textarea").fill("Within 2 seconds.");
  await click("Submit answers (1)");
  await p
    .getByText(/1 answer saved/)
    .first()
    .waitFor();
  await nav("Quality cockpit");
  await btn("Criteria for REQ-003").press("Enter");
  await p.getByRole("combobox", { name: "Draft from" }).selectOption("Q-001");
  await click("Generate draft");
  assert.equal(
    await dialog.getByLabel("Expected result").inputValue(),
    "Within 2 seconds.",
  );
  assert.equal(
    await dialog.getByLabel(/Target or limit/).inputValue(),
    "Within 2",
  );
  await click("Save draft");
  assert(await btn("Approve criterion").isDisabled());
  await click("Edit");
  await dialog.getByLabel("Condition").fill("When searching the catalogue");
  await click("Save draft");
  await click("Mark reviewed");
  await click("Approve criterion");
  await card.getByText("approved", { exact: true }).waitFor();
  await capture("criteria");
  await click("Custom criterion");
  await dialog.getByLabel("Condition").fill("Custom condition");
  await dialog.getByLabel("Expected result").fill("PrivateRejectedExample");
  await dialog.getByRole("checkbox", { name: /REQ-001/ }).check();
  await p.keyboard.press("Escape");
  await click("Keep editing");
  assert.equal(
    await dialog.getByLabel("Expected result").inputValue(),
    "PrivateRejectedExample",
  );
  await click("Save draft");
  await card.last().getByRole("button", { name: "Reject" }).click();
  await requirement.selectOption({ index: 0 });
  assert.equal(await card.count(), 1);
  await choose();
  await menu();
  const saved = await download("Save project");
  const file = JSON.parse(saved);
  assert.equal(file.schemaVersion, 9);
  assert.equal(file.identities[2].review, "pending");
  await menu();
  await p.locator(".project input[type=file]").setInputFiles({
    name: "criteria.briefready.json",
    mimeType: "application/json",
    buffer: Buffer.from(saved),
  });
  await p.getByText(/Project opened/).waitFor();
  await nav("Project history");
  await p
    .getByRole("combobox", { name: "Change type" })
    .selectOption("Criterion");
  await p.locator(".history-detail").getByText("Criterion rejected").waitFor();
  await nav("Final brief");
  for (const name of ["JSON", "Markdown"]) {
    const text = await download(name);
    assert(
      text.includes("When searching the catalogue") &&
        !text.includes("PrivateRejectedExample"),
    );
    if (name === "JSON") {
      const approved = JSON.parse(text).approvedAcceptanceCriteria;
      assert.equal(approved.length, 1);
      assert.deepEqual(approved[0].content.answerIds, ["Q-001"]);
    }
  }
  await nav("Clarifications");
  await click("Revise answer");
  await q.locator("textarea").fill("Within 1 second.");
  await click("Submit answers (1)");
  await p
    .getByText(/1 answer saved/)
    .first()
    .waitFor();
  await nav("Final brief");
  assert.equal(
    JSON.parse(await download("JSON")).approvedAcceptanceCriteria.length,
    0,
  );
  await nav("Acceptance criteria");
  await choose();
  await card
    .first()
    .getByText(/Stale .*previously approved/)
    .waitFor();
  await card
    .first()
    .getByRole("button", { name: "Review stale criterion" })
    .click();
  assert(!(await dialog.getByRole("checkbox", { name: /^Q-001/ }).isChecked()));
  for (const width of [820, 390, 320]) {
    await p.setViewportSize({ width, height: 844 });
    assert(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth));
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width === 390) await capture("criteria-mobile");
  }
  await dialog.getByRole("checkbox", { name: /^Q-001/ }).check();
  await dialog.getByLabel("Expected result").fill("Within 1 second.");
  await dialog.getByLabel(/Target or limit/).fill("Within 1");
  await dialog.getByLabel("Units (optional)").fill("second");
  await dialog.getByLabel(/I checked/).check();
  await click("Save draft");
  await card.first().getByText("Pending review").waitFor();
  console.log(
    "PASS: criterion generation, keyboard navigation, shared custom editing, approval, rejection, v9 save/reopen, history, approved-only exports, stale revision and mobile recheck",
  );
}
