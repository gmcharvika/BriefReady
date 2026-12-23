import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
export async function checkMap(p, capture) {
  const nav = (name) =>
    p.locator("nav button").filter({ hasText: name }).click();
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const nodes = p.locator(".map-node");
  const node = (id) => nodes.filter({ hasText: id });
  const edges = p.locator("path[data-relation]");
  const detail = p.locator(".map-detail");
  const dialog = p.getByRole("dialog");
  const menu = () => p.locator(".project summary").click();
  const target = dialog.getByRole("combobox", { name: "To", exact: true });
  async function save() {
    await menu();
    const wait = p.waitForEvent("download");
    await click("Save project");
    return JSON.parse(await readFile(await (await wait).path(), "utf8"));
  }
  async function add(index, relation) {
    await click("Add relationship");
    await target.selectOption({ index });
    await dialog.getByLabel("Relationship type").selectOption(relation);
    await dialog.getByLabel("Reason").fill("Reviewed integration constraint");
    await click("Save pending link");
  }
  await nav("Requirement map");
  await click("Go to workspace");
  await p.getByRole("button", { name: "Browse Examples" }).click();
  await p.getByRole("button", { name: /Campus library/ }).click();
  await click("Analyze Requirements");
  await p.getByText(/5 extracted/).waitFor();
  await nav("Workspace");
  await click("2 open questions");
  assert.equal(
    await p.getByRole("combobox", { name: "Answer status" }).inputValue(),
    "open",
  );
  await nav("Workspace");
  await click("5 awaiting review");
  assert.equal(await p.locator(".q-item").count(), 5);
  await nav("Workspace");
  await click("5 without test coverage");
  assert.equal(await p.locator(".q-item").count(), 5);
  await nav("Requirement map");
  assert.equal(await nodes.count(), 5);
  assert.equal(await edges.count(), 0);
  await click("Inspect selection");
  assert(await detail.evaluate((el) => document.activeElement === el));
  await add(1, "depends-on");
  await dialog.getByRole("alert").waitFor();
  await target.selectOption({ index: 3 });
  await click("Save pending link");
  assert.equal(await edges.first().getAttribute("stroke-dasharray"), "6 4");
  await click("Mark reviewed");
  await click("Confirm link");
  assert.equal(await edges.first().getAttribute("stroke-dasharray"), null);
  await add(3, "depends-on");
  await dialog.getByText(/already exists/).waitFor();
  await p.keyboard.press("Escape");
  await click("Discard changes");
  await click("Edit link");
  await dialog.getByLabel("Reason").fill("Revised evidence");
  await click("Save pending link");
  await click("Confirm link");
  await click("Go to REQ-003");
  await add(2, "refines");
  await click("Confirm link");
  await node("REQ-002").press("Enter");
  await add(1, "conflicts-with");
  assert.equal(await edges.count(), 3);
  await capture("map");
  await p
    .getByRole("region", { name: /conflicts with/ })
    .getByRole("button", { name: "Reject link" })
    .click();
  assert.equal(await edges.count(), 2);
  await click("Reopen link");
  await click("Confirm link");
  const saved = await save();
  assert(saved.identities.every((i) => i.review === "pending"));
  await menu();
  await p.locator(".project input[type=file]").setInputFiles({
    name: "graph.briefready.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await p.getByText(/Project opened/).waitFor();
  await nav("Project history");
  await p
    .getByRole("combobox", { name: "Change type" })
    .selectOption("Relationship");
  await p
    .locator(".history-detail")
    .getByText("Relationship approved")
    .waitFor();
  await nav("Requirement map");
  assert.equal(await edges.count(), 3);
  await click("List");
  assert.equal(await p.locator(".map-list tbody tr").count(), 5);
  assert.match(
    await p.locator(".map-list").innerText(),
    /REQ-001 depends on REQ-003/,
  );
  await click("REQ-003");
  await detail.getByText("Source evidence").click();
  await detail.getByText("The search should be fast.").last().waitFor();
  await click("View requirement");
  await p.locator(".inspector h2").getByText("REQ-003").waitFor();
  await nav("Requirement map");
  await node("REQ-003").click();
  await click("View criteria");
  assert.match(await p.locator(".ac-source").innerText(), /REQ-003/);
  await nav("Requirement map");
  await p.getByRole("searchbox").fill("REQ-004");
  assert.equal(await nodes.count(), 1);
  assert.equal(await edges.count(), 0);
  await click("Clear filters");
  await p
    .getByRole("combobox", { name: "Connection", exact: true })
    .selectOption("refines");
  assert.equal(await nodes.count(), 2);
  assert.equal(await edges.count(), 1);
  await click("Clear filters");
  await p
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption("SE");
  assert.equal(await nodes.count(), 1);
  await click("Clear filters");
  await p
    .getByRole("combobox", { name: "Review state" })
    .selectOption("approved");
  assert.equal(await nodes.count(), 0);
  await click("Clear filters");
  const filter = p.getByRole("combobox", { name: "Connection" });
  await filter.selectOption("isolated");
  assert.equal(await nodes.count(), 2);
  await click("Clear filters");
  await click("Zoom in");
  const canvas = p.locator(".map-viewport");
  await canvas.scrollIntoViewIfNeeded();
  await canvas.evaluate((e) => (e.scrollTop = 0));
  const rect = await canvas.boundingBox();
  await p.mouse.move(rect.x + 12, rect.y + 180);
  await p.mouse.down();
  await p.mouse.move(rect.x + 12, rect.y + 90, { steps: 4 });
  await p.mouse.up();
  assert(await canvas.evaluate((e) => e.scrollTop > 50));
  await canvas.evaluate((e) => (e.scrollTop = 0));
  await canvas.press("ArrowDown");
  await p.waitForTimeout(200);
  assert(await canvas.evaluate((e) => e.scrollTop > 0));
  await click("Fit");
  await p.waitForTimeout(150);
  assert(
    await canvas.evaluate(
      (e) =>
        e.scrollWidth <= e.clientWidth + 1 &&
        e.scrollHeight <= e.clientHeight + 1,
    ),
  );
  await click("Reset");
  await node("REQ-003").click();
  await click("Related questions");
  assert.equal(await p.locator(".question").count(), 1);
  await p.locator(".question textarea").fill("Within 5 seconds.");
  await click("Submit answers (1)");
  await p
    .getByText(/1 answer saved/)
    .first()
    .waitFor();
  await nav("Requirement map");
  await node("REQ-003").click();
  assert.equal(await detail.getByText("Stale", { exact: true }).count(), 2);
  assert.equal(await edges.count(), 1);
  await filter.selectOption("stale");
  assert.equal(await nodes.count(), 3);
  assert.equal(await edges.count(), 0);
  await btn("Recheck").first().click();
  await dialog.getByLabel(/I checked/).check();
  await click("Save pending link");
  assert.equal(await edges.count(), 2);
  for (const width of [820, 390, 320]) {
    await p.setViewportSize({ width, height: 844 });
    await p.waitForTimeout(200);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "map overflow " + width,
    );
    if (width === 390) await capture("map-mobile");
    await click("List");
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "list overflow " + width,
    );
    await click("Map");
  }
  console.log(
    "PASS: readiness links, isolated nodes, link validation, direction, edit/review, cycles, map/list, keyboard pan, zoom/fit/reset, navigation, history, reopening, stale repair, mobile",
  );
}
