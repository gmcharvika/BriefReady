import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Start from the smoke workflow's reviewed, clarified project.
export async function checkProjects(page) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const files = page.locator(".project summary");
  const menu = async () => {
    await files.focus();
    await files.press("Enter");
  };
  async function save() {
    await menu();
    const event = page.waitForEvent("download");
    await button("Save project").click();
    const download = await event;
    assert(download.suggestedFilename().endsWith(".briefready.json"));
    await page.getByText(/Project download started/).waitFor();
    return JSON.parse(await readFile(await download.path(), "utf8"));
  }
  async function open(text) {
    await menu();
    const event = page.waitForEvent("filechooser");
    await button("Open project").click();
    await (
      await event
    ).setFiles({
      name: "test.briefready.json",
      mimeType: "application/json",
      buffer: Buffer.from(text),
    });
  }
  await button("Requirements").click();
  await page.getByLabel("Correction reason").fill("Draft correction");
  await page.locator("[name=code]").selectOption("PE");
  await page
    .locator("nav button")
    .filter({ hasText: "Clarifications" })
    .click();
  await button("Revise answer").click();
  await page.locator(".question textarea").first().fill("Draft revision");
  await button("Workspace").click();
  const editor = page.locator(".editor textarea");
  const description = await editor.inputValue();
  await editor.fill(description + " Pending edit.");
  const project = await save();
  assert.equal(project.brief.confirmed_answers.length, 2);
  assert.equal(project.identities[0].review, "approved");
  assert.equal(project.brief.user_corrections.length, 1);
  assert.equal(project.notes["Q-001"], "Draft revision");
  assert.equal(project.notes["Q-002"], null);
  assert.equal(project.initial.original_description, description);
  await editor.fill("Unsaved work");
  await menu();
  await button("New project").click();
  await button("Cancel").click();
  assert.equal(await editor.inputValue(), "Unsaved work");
  await open("{");
  await page.getByText(/Cannot read this file/).waitFor();
  assert.equal(await editor.inputValue(), "Unsaved work");
  await open(JSON.stringify(project));
  await button("Cancel").click();
  assert.equal(await editor.inputValue(), "Unsaved work");
  await menu();
  await button("New project").click();
  await button("Continue").click();
  await page.getByText("New project started.").waitFor();
  assert.equal(await editor.inputValue(), "");
  assert(await button("Requirements").isDisabled());
  await open(JSON.stringify(project));
  await page.getByText(/Project opened/).waitFor();
  assert.equal(await editor.inputValue(), description + " Pending edit.");
  assert.deepEqual(await save(), project);
  await button("Requirements").click();
  await button("Revoke approval").waitFor();
  assert.equal(
    await page.getByLabel("Correction reason").inputValue(),
    "Draft correction",
  );
  assert.equal(await page.locator("[name=code]").inputValue(), "PE");
  await page
    .locator("nav button")
    .filter({ hasText: "Clarifications" })
    .click();
  assert.equal(
    await page.locator(".question textarea").first().inputValue(),
    "Draft revision",
  );
  await button("Answer now").waitFor();
  console.log(
    "PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen",
  );
}
