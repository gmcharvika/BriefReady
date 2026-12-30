import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { wordText } from "./report.mjs";
import { adapter } from "./test-adapter.mjs";
export async function rehearse(p) {
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const nav = async (name) => {
    console.log(name);
    await p.locator(".nav-groups button").filter({ hasText: name }).click();
  };
  const change = async (mode) => {
    await p.locator(".experience-picker summary").click();
    await p
      .locator(".experience-picker")
      .getByRole("button", { name: new RegExp("^" + mode) })
      .click();
  };
  const use = async (area = p.locator("main")) => {
    const box = area.locator(".insert-idea").first();
    await box.locator("summary").press("Enter");
    await box.getByRole("button", { name: "Use suggestion" }).click();
  };
  const download = async (name) => {
    const wait = p.waitForEvent("download");
    await click(name);
    return readFile(await (await wait).path());
  };
  const save = async () => {
    await p.locator(".project summary").click();
    return JSON.parse(await download("Save project"));
  };
  const load = async () => {
    await click("Browse Examples");
    await p.getByRole("button", { name: /^HackHub/ }).click();
    await click("Continue");
    await p
      .getByText(/Project opened/)
      .first()
      .waitFor();
  };
  await change("Guided");
  await change("Professional");
  await click("Try Little Oven");
  await click("Analyze Requirements");
  await p.locator(".rows button").first().waitFor();
  assert.equal(await p.locator(".rows button").count(), 7);
  await p.locator(".rows button").last().click();
  await p.locator("[name=code]").selectOption("US");
  await click("Apply correction");
  await p
    .getByText(/User correction.*Usability/)
    .first()
    .waitFor();
  await nav("Workspace");
  await load();
  await nav("Requirements");
  await p.locator(".rows button").filter({ hasText: "REQ-006" }).click();
  await change("Guided");
  await p.goBack();
  await p.goForward();
  await change("Professional");
  await p
    .getByText(/User correction.*Performance/)
    .first()
    .waitFor();
  await nav("Clarifications");
  const q = p.locator('[aria-label="Q-001"].question');
  await use(q);
  assert.equal(await q.locator("textarea").inputValue(), "Within two seconds.");
  await q.locator("textarea").fill("Within two seconds of upload.");
  await p.locator('[data-walk="submit"]').click();
  await p
    .getByText(/Within two seconds of upload/)
    .first()
    .waitFor();
  await nav("Quality cockpit");
  await nav("Acceptance criteria");
  await p
    .getByRole("combobox", { name: "Requirement", exact: true })
    .selectOption({ index: 1 });
  await use();
  await click("Save draft");
  await click("Approve criterion");
  await nav("Test Case Studio");
  const source = p.getByRole("combobox", { name: "Scenario source" });
  await source.selectOption({
    label: await source
      .locator("option")
      .filter({ hasText: "five students" })
      .innerText(),
  });
  await use();
  assert.match(
    await p.locator("dialog[open] textarea").first().inputValue(),
    /five/,
  );
  await click("Save test draft");
  await click("Approve test");
  await nav("Requirement map");
  await click("Add relationship");
  await use(p.locator("dialog[open]"));
  await p.keyboard.press("Escape");
  await click("Discard changes");
  await nav("Impact analyzer");
  await use();
  assert.match(
    await p.locator(".impact-pair textarea").first().inputValue(),
    /six/,
  );
  assert.match(await p.locator("main").innerText(), /Indirect/);
  await click("Reset edits");
  await nav("Traceability matrix");
  await nav("Project history");
  const project = await save();
  assert.equal(project.brief.confirmed_answers.length, 2);
  assert.match(project.brief.requirements[0].text, /four/);
  assert.equal(project.history.at(-1).change.state, "approved");
  await nav("Final brief");
  for (const mode of ["draft", "approved"]) {
    if (mode === "approved")
      await p
        .getByRole("combobox", { name: "Content", exact: true })
        .selectOption(mode);
    const xml = await wordText(p, await download("DOCX"));
    const { snapshot } = adapter.report({
      ...project,
      report: { ...project.report, approvedOnly: mode === "approved" },
    });
    for (const line of snapshot.sections.flatMap((s) => s.groups.flat()))
      assert(xml.includes(line), line);
    const pdf = await p.pdf({ preferCSSPageSize: true });
    assert(pdf.length > 10000);
    console.log(mode, xml.length, pdf.length);
  }
  await nav("Classifier");
  await p
    .getByRole("textbox", { name: "Requirement statements" })
    .fill("Submission confirmation should be fast.");
  await click("Classify statement");
  await p.getByText("Legal (L)").first().waitFor();
  await nav("Model lab");
  await p.getByText("60.68%", { exact: false }).first().waitFor();
  await nav("Workspace");
  await load();
  const original = await save();
  assert.deepEqual(
    original,
    JSON.parse(await readFile("../examples/hackhub.briefready.json", "utf8")),
  );
  await p.locator(".project summary").click();
  await p
    .locator(".project input[type=file]")
    .setInputFiles({
      name: "demo.briefready.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(project)),
    });
  await p.getByText("Project opened", { exact: false }).first().waitFor();
  await p.locator(".project[open]").waitFor({ state: "hidden" });
  await nav("Clarifications");
  await p
    .getByText(/Within two seconds of upload/)
    .first()
    .waitFor();
  for (const width of [1366, 390]) {
    await p.setViewportSize({ width, height: 768 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  console.log("PASS HackHub rehearsal, exports, reset & import");
}
