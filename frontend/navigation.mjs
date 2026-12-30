import assert from "node:assert/strict";
export async function checkNavigation(p) {
  const url = "http://127.0.0.1:18752/";
  await p.goto("about:blank#prior");
  await p.goto(url);
  const click = (name) => p.getByRole("button", { name }).first().click();
  await click("Browse Examples");
  await click(/Northbridge Library/);
  const nav = (name) =>
    p.locator(".nav-groups").getByRole("button", { name }).click();
  await nav("Requirements");
  await nav("Clarifications");
  const draft = p.locator("main textarea").first();
  await draft.fill("Keep this draft");
  await nav("Clarifications");
  await p.goBack();
  console.log("Back", p.url());
  const check = async (route) => {
    assert.equal(p.url(), url + "#/" + route);
    await p
      .locator(".nav-groups [aria-current=page]")
      .filter({ hasText: new RegExp(route.replaceAll("-", " "), "i") })
      .waitFor();
  };
  await check("requirements");
  await p.goBack();
  await check("workspace");
  await p.goForward();
  await check("requirements");
  await p.goForward();
  await check("clarifications");
  assert.equal(await draft.inputValue(), "Keep this draft");
  const route = [
    "Acceptance criteria",
    "Test Case Studio",
    "Requirement map",
    "Impact analyzer",
    "Model lab",
  ];
  for (const name of route) await nav(name);
  for (const name of route.slice(0, -1).reverse()) {
    await p.goBack();
    await check(name.toLowerCase().replaceAll(" ", "-"));
  }
  for (const name of route.slice(1)) {
    await p.goForward();
    await check(name.toLowerCase().replaceAll(" ", "-"));
  }
  await nav("Acceptance criteria");
  await p
    .getByRole("combobox", { name: "Requirement", exact: true })
    .selectOption({ index: 1 });
  await p.getByRole("button", { name: "Generate draft" }).click();
  const field = p.locator("dialog[open] textarea").first();
  await field.fill("Unsaved criterion");
  p.removeAllListeners("dialog");
  p.once("dialog", (d) => d.dismiss());
  await p.goBack();
  await p.waitForURL("**/#/acceptance-criteria");
  assert.equal(await field.inputValue(), "Unsaved criterion");
  p.on("dialog", (d) => d.accept());
  await p.goBack();
  await check("model-lab");
  await p.reload();
  await check("model-lab");
  console.log("PASS Edge navigation, draft, duplicate prevention, refresh");
}
