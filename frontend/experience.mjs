import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { adapter, populated } from "./test-adapter.mjs";

// Inspect rendered text on opaque backgrounds. Gradients, disabled controls
// and text over graphics need manual review.
function audit() {
  function rgb(s) {
    return s.match(/[\d.]+/g)?.map(Number);
  }
  function luminance(c) {
    const [r, g, b] = c
      .map((x) => x / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const failures = new Set(),
    unnamed = [];
  let checked = 0;
  for (const el of document.querySelectorAll("body *")) {
    if (
      !(el instanceof HTMLElement) ||
      !el.offsetWidth ||
      !el.offsetHeight ||
      el.closest(":disabled") ||
      getComputedStyle(el).visibility === "hidden"
    )
      continue;
    if (
      el.tagName === "BUTTON" &&
      !el.textContent.trim() &&
      !el.getAttribute("aria-label") &&
      !el.title
    )
      unnamed.push(el.outerHTML.slice(0, 80));
    if (
      ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    )
      continue;
    let parent = el,
      bg;
    while (parent) {
      const style = getComputedStyle(parent);
      if (style.backgroundImage !== "none" || style.opacity !== "1") break;
      const c = rgb(style.backgroundColor);
      if (c?.length === 3) {
        bg = c;
        break;
      }
      if (c?.[3]) break;
      parent = parent.parentElement;
    }
    if (!bg) continue;
    const s = getComputedStyle(el),
      fg = rgb(s.color);
    if (fg?.length !== 3) continue;
    const a = luminance(fg),
      b = luminance(bg),
      ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(s.fontSize),
      large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    checked++;
    if (ratio < (large ? 3 : 4.5))
      failures.add(
        [el.tagName, el.className, fg, bg, ratio.toFixed(2)].join(" "),
      );
  }
  return {
    overflow: document.documentElement.scrollWidth - innerWidth,
    checked,
    failures: [...failures],
    unnamed,
  };
}

export async function checkExperience(p) {
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const nav = async (name) => {
    if (await p.locator(".shell[data-guided]").count())
      name = adapter.guidedPages[adapter.pages.indexOf(name)];
    if (p.viewportSize().width <= 930) await click("Toggle navigation");
    await p
      .locator(".nav-groups button")
      .filter({ hasText: name })
      .press("Enter");
    await p.locator("main[aria-label='" + name + "']").waitFor();
    assert(
      await p.locator("main").evaluate((el) => el === document.activeElement),
      name + " focus",
    );
  };
  const palette = p.getByRole("dialog");
  const find = async (text) => {
    await p.keyboard.press("Control+k");
    const input = palette.getByRole("combobox");
    await input.fill(text);
    return input;
  };
  const menu = () => p.locator(".project summary").click();
  async function save() {
    await menu();
    const wait = p.waitForEvent("download");
    await click("Save project");
    return JSON.parse(await readFile(await (await wait).path(), "utf8"));
  }
  await p.locator(".experience-picker summary").click();
  await p
    .locator(".experience-picker")
    .getByRole("button", { name: /^Guided / })
    .click();
  await p.locator(".guidance-strip").waitFor();
  assert.equal(
    await p.locator(".nav-groups button").count(),
    adapter.pages.length,
  );
  await click("Glossary");
  await palette.getByLabel("Find a term").fill("macro F1");
  assert.equal(await palette.locator("dt").count(), 1);
  await p.keyboard.press("Escape");
  assert(await btn("Glossary").evaluate((b) => b === document.activeElement));
  await (await find("Open glossary")).press("Enter");
  await palette.getByLabel("Find a term").waitFor();
  await p.keyboard.press("Escape");
  const noMatch = await find("does-not-exist");
  await palette.getByText(/No matches/).waitFor();
  await noMatch.fill("");
  await noMatch.press("ArrowDown");
  assert.equal(await noMatch.getAttribute("aria-activedescendant"), "hit-1");
  await noMatch.press("Escape");
  await p.getByRole("button", { name: "Browse Examples" }).click();
  await p.getByRole("button", { name: /Campus library/ }).click();
  const input = p.getByLabel("What would you like to build?", { exact: true });
  await input.fill((await input.inputValue()) + " ");
  await click("Analyze my idea");
  await p.getByText(/5 extracted/).waitFor();
  const sample = populated(await save());
  await menu();
  await p.locator(".project input[type=file]").setInputFiles({
    name: "atelier.briefready.json",
    mimeType: "application/json",
    buffer: Buffer.from(adapter.serialize(sample)),
  });
  await p.getByText(/Project opened/).waitFor();
  const next = p.locator(".guidance-strip button");
  const pending = sample.identities.find((i) => i.review === "pending");
  assert((await next.innerText()).includes("Review " + pending.displayId));
  await next.click();
  assert(
    (await p.locator(".inspector h2").innerText()).includes(pending.displayId),
  );
  assert.equal(await p.locator(".guidance-strip button").count(), 0);
  await nav("Clarifications");
  await p.getByRole("region", { name: "Q-001" }).waitFor();
  for (const [text, view] of [
    ["REQ-002", "Requirements"],
    ["REQ-004", "Requirements"],
    ["TC-", "Test Case Studio"],
    ["AC-", "Acceptance criteria"],
    ["Change target", "Impact analyzer"],
    ["depends on", "Requirement map"],
    ["Q-002", "Clarifications"],
    ["SRS", "Final brief"],
    [sample.headRevisionId, "Project history"],
  ]) {
    const q = await find(text);
    await q.press("Enter");
    await p
      .locator(
        "main[aria-label='" +
          adapter.guidedPages[adapter.pages.indexOf(view)] +
          "']",
      )
      .waitFor();
    if (view === "Requirements")
      assert((await p.locator(".inspector").innerText()).includes(text));
  }
  assert.deepEqual(await save(), sample);
  await p.locator(".experience-picker summary").click();
  await p
    .locator(".experience-picker")
    .getByRole("button", { name: /^Professional / })
    .click();
  assert.equal(await p.locator(".guidance-strip").count(), 0);
  await p.emulateMedia({ reducedMotion: "reduce" });
  const issues = new Set();
  let checks = 0;
  const review = async (label) => {
    const result = await p.evaluate(audit);
    assert(result.overflow <= 1, label + " overflow " + result.overflow);
    assert.deepEqual(result.unnamed, [], label);
    checks += result.checked;
    for (const issue of result.failures) issues.add(issue);
  };
  await mkdir("screenshots", { recursive: true });
  const contact = await p.context().browser().newPage();
  try {
    for (const [width, height] of [
      [1440, 960],
      [820, 1050],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      const frames = [];
      async function frame() {
        const url = (await p.screenshot({ animations: "disabled" })).toString(
          "base64",
        );
        frames.push('<img src="data:image/png;base64,' + url + '">');
      }
      if (width <= 930) {
        await click("Toggle navigation");
        await review("menu " + width);
        assert(
          await p.evaluate(() => {
            const nav = document.querySelector("nav"),
              r = nav.getBoundingClientRect();
            return nav.contains(
              document.elementFromPoint(r.width / 2, r.bottom - 12),
            );
          }),
        );
        await frame();
        await p.keyboard.press("Escape");
        assert(
          await btn("Toggle navigation").evaluate(
            (b) => b === document.activeElement,
          ),
        );
      }
      for (const name of adapter.pages) {
        await nav(name);
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(100);
        assert.equal(
          await p
            .locator(".content")
            .evaluate((e) => getComputedStyle(e).animationName),
          "none",
        );
        assert.equal(
          await p.evaluate(() => window.scrollY),
          0,
          name + " scroll " + width,
        );
        if (width <= 930)
          assert(
            await btn("Toggle navigation").evaluate((b) => {
              const r = b.getBoundingClientRect();
              return (
                r.top >= 0 &&
                r.height > 0 &&
                b.contains(document.elementFromPoint(r.left + 10, r.top + 10))
              );
            }),
            name + " menu hidden",
          );
        await review(name + " " + width);
        await frame();
      }
      if (width === 1440) {
        await find("REQ-002");
        await review("Palette");
        await frame();
        await p.keyboard.press("Escape");
      }
      const columns = width === 390 ? 5 : 4,
        w = width === 390 ? 230 : width === 820 ? 295 : 385;
      await contact.setViewportSize({
        width: columns * w,
        height:
          Math.ceil(frames.length / columns) * Math.ceil((height * w) / width),
      });
      await contact.setContent(
        "<style>body{margin:0;display:grid;grid-template-columns:repeat(" +
          columns +
          ",1fr)}img{width:100%}</style>" +
          frames.join(""),
      );
      await contact.screenshot({
        path: "screenshots/atelier-" + width + ".png",
        fullPage: true,
      });
      console.log(
        "PASS: " +
          adapter.pages.length +
          " views at " +
          width +
          "px, focus, accessible button names, reduced motion, page overflow",
      );
    }
  } finally {
    await contact.close();
  }
  console.log(
    "Text contrast samples",
    checks,
    "issues",
    JSON.stringify([...issues]),
  );
  assert.equal(issues.size, 0);
  console.log(
    "PASS: keyboard search, glossary, same-page targeting, recommendations, editable sample and project isolation",
  );
}
