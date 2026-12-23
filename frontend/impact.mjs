import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { populated, adapter } from "./test-adapter.mjs";
export async function checkAnalyzer(p, capture) {
  const nav = () =>
    p.locator("nav button").filter({ hasText: "Impact analyzer" }).click();
  const button = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const menu = () => p.locator(".project summary").click();
  async function save() {
    await menu();
    const wait = p.waitForEvent("download");
    await click("Save project");
    return JSON.parse(await readFile(await (await wait).path(), "utf8"));
  }
  async function open(data) {
    await menu();
    await p.locator(".project input[type=file]").setInputFiles({
      name: "impact.briefready.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await p.getByText(/Project opened/).waitFor();
    await nav();
  }
  await nav();
  await click("Go to workspace");
  await p.getByRole("button", { name: "Browse Examples" }).click();
  await p.getByRole("button", { name: /Campus library/ }).click();
  await click("Analyze Requirements");
  await p.getByText(/5 extracted/).waitFor();
  const initial = populated(await save());
  await open(initial);
  await p
    .getByRole("combobox", { name: "Requirement", exact: true })
    .selectOption({ index: 1 });
  await p.getByText(/1 direct/).waitFor();
  await p.getByText(/Criteria and tests to revisit \(2\)/).waitFor();
  const kind = p.getByLabel("Change type");
  await kind.selectOption("deletion");
  await p.getByText(/This scenario cannot be applied/).waitFor();
  await kind.selectOption("wording");
  const wording = "Students may search by title.";
  await p.getByLabel("Proposed wording").fill(wording);
  await p.getByLabel("Reason for change").fill("Clarify search");
  assert.deepEqual(await save(), initial);
  await click("Show paths on map");
  await p.locator('path[data-impact="true"]').waitFor({ state: "attached" });
  assert.equal(await p.locator('.map-node[data-impact="true"]').count(), 2);
  await click("Return to impact");
  assert.equal(await p.getByLabel("Proposed wording").inputValue(), wording);
  await click("Save proposal");
  await p.getByText(/Proposal saved/).waitFor();
  await capture("impact");
  const saved = await save();
  await open(saved);
  await p
    .getByRole("combobox", { name: "Proposal", exact: true })
    .selectOption({ index: 2 });
  await p.getByLabel("Reason for change").fill("Limit to title");
  await click("Save revision");
  const review = "I reviewed the comparison and impact";
  await click(review);
  await click("Cancel application");
  await p.setViewportSize({ width: 360, height: 780 });
  await capture("impact-mobile");
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await click(review);
  await click("Apply wording to REQ-002");
  await p.getByText(/Wording applied/).waitFor();
  await p.setViewportSize({ width: 1440, height: 950 });
  const after = await save();
  assert.equal(after.brief.requirements[1].text, wording);
  assert.equal(after.history.at(-1).source, "application");
  await open(after);
  assert.equal(adapter.proposals(after).length, 1);
  console.log(
    "PASS: Chrome proposal isolation, deletion preview, path highlights, draft retention, revision, mobile, cancel, apply and reopen",
  );
}
