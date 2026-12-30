import assert from "node:assert/strict";
export async function checkGuidance(page, capture, displayId = "REQ-003") {
  const first = page.getByRole("region", { name: "Q-001" });
  const second = page.getByRole("region", { name: "Q-002" });
  const priority = page.getByRole("combobox", { name: "Priority" });
  const status = page.getByRole("combobox", { name: "Answer status" });
  const submit = page.getByRole("button", { name: /Submit answers/ });
  const field = first.locator("textarea");
  const back = () =>
    page.locator("nav button").filter({ hasText: "Clarifications" }).click();
  await page.getByText(/2 open .* 0 answered/).waitFor();
  assert(await submit.isDisabled());
  assert.equal(await field.inputValue(), "");
  await capture("guidance");
  await priority.selectOption(
    await first.locator("[data-priority]").innerText(),
  );
  assert(await first.isVisible());
  await priority.selectOption("Low");
  await page.getByText("No questions match these filters.").waitFor();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await first.locator(".insert-idea summary").click();
  await first.getByRole("button", { name: "Use suggestion" }).press("Enter");
  assert.match(await field.inputValue(), /time and unit/);
  assert(await submit.isDisabled());
  await first.getByRole("button", { name: "View " + displayId }).click();
  await page.locator(".inspector h2").getByText(displayId).waitFor();
  assert(await page.getByRole("button", { name: "Save answer" }).isDisabled());
  await back();
  await first.getByRole("button", { name: "Quality for " + displayId }).click();
  assert.equal(await page.locator(".q-item").count(), 1);
  assert(
    await page
      .locator(".q-item")
      .innerText()
      .then((t) => t.startsWith(displayId)),
  );
  await back();
  assert.match(await field.inputValue(), /time and unit/);
  await field.fill("Under two seconds");
  assert(await submit.isEnabled());
  await second.getByRole("button", { name: "Decide later" }).press("Enter");
  await status.selectOption("later");
  assert.equal(await page.locator(".question").count(), 1);
  assert(await submit.isDisabled());
  await second.getByRole("button", { name: "Answer now" }).click();
  await status.selectOption("open");
  await second.getByRole("button", { name: "Decide later" }).click();
  await status.selectOption("draft");
  assert.equal(await page.locator(".question").count(), 1);
  assert.equal(await field.inputValue(), "Under two seconds");
  await status.selectOption("answered");
  assert(await submit.isDisabled());
  await status.selectOption("");
  for (const width of [820, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "clarification overflow " + width,
    );
    if (width === 390) await capture("guidance-mobile");
  }
  await page.setViewportSize({ width: 1366, height: 860 });
  assert(await submit.isEnabled());
  console.log(
    "PASS: priorities, suggestion and custom edit, both submission guards, requirement and quality navigation, deferral, filters and mobile",
  );
}
