import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { adapter, populated } from "./test-adapter.mjs";

const sizes = [
  ["Desktop", 1440, 900],
  ["Laptop", 1366, 768],
  ["Mobile", 390, 844],
];
const folder = "screenshots/stage17c";
const key = "briefready.experience.v1";
const capture = process.argv.includes("--screenshots");

export async function checkModes(p, posts) {
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const switcher = p.locator(".experience-picker summary");
  const picker = p.locator(".experience-picker");
  const storage = () => p.evaluate(() => ({ ...localStorage }));
  const nav = async (name) => {
    if (await p.locator(".shell[data-guided]").count())
      name = adapter.guidedPages[adapter.pages.indexOf(name)];
    if (p.viewportSize().width <= 930) await btn("Toggle navigation").click();
    await p
      .locator(".nav-groups button")
      .filter({ hasText: name })
      .press("Enter");
    await p.locator("main[aria-label='" + name + "']").waitFor();
  };
  async function change(mode) {
    const count = posts();
    await switcher.click();
    const choice = picker.getByRole("button", { name: new RegExp("^" + mode) });
    await choice.click();
    assert.equal((await switcher.innerText()).trim(), mode);
    assert(await switcher.evaluate((el) => document.activeElement === el));
    assert.equal(posts(), count);
  }
  const save = async () => {
    await p.locator(".project summary").click();
    const download = p.waitForEvent("download");
    await btn("Save project").click();
    return JSON.parse(await readFile(await (await download).path(), "utf8"));
  };
  const top = () =>
    p.evaluate(() => {
      document.activeElement.blur();
      window.scrollTo(0, 0);
    });
  const layout = async (label) => {
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      label + " overflow",
    );
  };
  await p.emulateMedia({ reducedMotion: "reduce" });
  assert.equal((await switcher.innerText()).trim(), "Professional");
  await switcher.press("Enter");
  await p.keyboard.press("Tab");
  await p.keyboard.press("Tab");
  await p.keyboard.press("Enter");
  assert.deepEqual(await storage(), { [key]: "guided" });
  await p.reload();
  await p.getByText("Analysis service connected").waitFor();
  assert.equal((await switcher.innerText()).trim(), "Guided");
  await switcher.press("Enter");
  await p.keyboard.press("Escape");
  assert(
    await switcher.evaluate(
      (el) => document.activeElement === el && !el.parentElement.open,
    ),
  );
  await change("Professional");
  await btn("Try Little Oven").click();
  const editor = p.locator(".editor textarea");
  const baseline = await editor.inputValue();
  await editor.fill(baseline + " Extra draft");
  await p.locator(".mode select").selectOption("ml_only");
  await change("Guided");
  assert.equal(await p.locator(".mode select").inputValue(), "ml_only");
  assert.equal(await editor.inputValue(), baseline + " Extra draft");
  await p.locator(".mode-guide summary").click();
  await p
    .getByText(/after confirmation/)
    .first()
    .waitFor();
  await p.locator(".mode-guide summary").click();
  await change("Professional");
  await editor.fill(baseline);
  await p.locator(".mode select").selectOption("demo");
  if (capture) await mkdir(folder, { recursive: true });
  const sections = [];
  async function compare(index) {
    const title = adapter.pages[index];
    await p.evaluate(() => document.fonts.ready);
    for (const [size, width, height] of [
      ...sizes,
      ["Tablet", 820, 1024],
      ["Small", 320, 640],
    ]) {
      await p.setViewportSize({ width, height });
      const paths = [];
      for (const mode of ["Professional", "Guided"]) {
        if (mode === "Guided") await change(mode);
        await top();
        await layout(size + " " + title + " " + mode);
        if (index === 0 && width <= 730) {
          await p.locator(".editor .mode select").waitFor();
          const selector = await p.locator(".mode select").boundingBox();
          const action = await btn(
            mode === "Guided" ? "Analyze my idea" : "Analyze Requirements",
          ).boundingBox();
          assert(selector.y + selector.height <= action.y);
          assert(
            await btn(
              mode === "Guided" ? "Analyze my idea" : "Analyze Requirements",
            ).evaluate(
              (el) =>
                !!(
                  document
                    .querySelector(".mode select")
                    .compareDocumentPosition(el) &
                  Node.DOCUMENT_POSITION_FOLLOWING
                ),
            ),
          );
        }
        if (index === 1) {
          assert.match(
            await p.locator(".track").innerText(),
            /Matching labels do not prove accuracy/,
          );
          await btn(
            mode === "Guided"
              ? "With unanswered questions (7)"
              : "With open questions (7)",
          ).waitFor();
        }
        if (index === 2 && mode === "Guided") {
          for (const term of [
            "Security",
            "Performance",
            "Availability",
            "Regulatory constraints",
            "Example only",
          ])
            assert(
              (await p.locator(".question").first().innerText()).includes(term),
              term,
            );
        }
        if (index === 0 && width >= 1200) {
          const box = await btn(
            mode === "Guided" ? "Analyze my idea" : "Analyze Requirements",
          ).boundingBox();
          console.log(
            size,
            mode,
            "Analyze bottom",
            Math.ceil(box.y + box.height),
          );
          assert(box.y + box.height <= height);
        }
        const file = size + "-" + index + "-" + mode + ".png";
        if (
          process.argv.includes("--refinements") &&
          ((index === 0 && width === 390) ||
            (index === 1 && width === 1366 && mode === "Guided") ||
            (index === 2 && width === 390 && mode === "Guided"))
        )
          await p.screenshot({
            path: "screenshots/stage17c1/" + file,
            fullPage: true,
          });
        if (!sizes.some(([name]) => name === size)) continue;
        paths.push(
          '<a href="' +
            file +
            '">' +
            mode +
            '<img src="' +
            file +
            '" alt="' +
            title +
            " in " +
            mode +
            '"></a>',
        );
        if (capture)
          await p.screenshot({ path: folder + "/" + file, fullPage: true });
      }
      if (paths.length)
        sections.push(
          '<section id="' +
            size +
            index +
            '"><h2>' +
            title +
            " &middot; " +
            size +
            " " +
            width +
            " &times; " +
            height +
            "</h2><div>" +
            paths.join("") +
            "</div></section>",
        );
      await change("Professional");
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    console.log("Compared", title);
  }
  await compare(0);
  assert.equal(posts(), 0);
  await btn("Analyze Requirements").click();
  await p
    .getByText(/7 extracted/)
    .first()
    .waitFor();
  await btn("Dismiss").click();
  await p.locator("button.row").nth(1).click();
  await compare(1);
  assert.match(await p.locator(".inspector h2").innerText(), /002/);
  await btn("Mark reviewed").click();
  await change("Guided");
  await btn("Undo check").waitFor();
  await btn("Accept this requirement").click();
  await change("Professional");
  await btn("Revoke approval").waitFor();
  await nav("Clarifications");
  await compare(2);
  const answer = p.locator(".question textarea").first();
  await p.locator(".question").first().locator(".insert-idea summary").click();
  await btn("Use suggestion").click();
  const partial = (await answer.inputValue()).replace(
    /\u27e6percentage\u27e7/,
    "99%",
  );
  assert.match(partial, /99%.*\u27e6period\u27e7/);
  await answer.fill(partial);
  assert(await p.getByRole("button", { name: /Submit answers/ }).isDisabled());
  await nav("Requirements");
  assert(await btn("Save answer").isDisabled());
  await nav("Clarifications");
  assert.equal(await answer.inputValue(), partial);
  await answer.fill("Unsaved bakery answer");
  await change("Guided");
  assert.equal(await answer.inputValue(), "Unsaved bakery answer");
  const evidence = p.getByText("Review related requirements (7)", {
    exact: true,
  });
  await evidence.press("Enter");
  await btn("View REQ-002").waitFor();
  await evidence.press("Enter");
  assert.equal(await answer.inputValue(), "Unsaved bakery answer");
  await change("Professional");
  assert(await btn("View REQ-002").isHidden());
  await evidence.press("Enter");
  await btn("View REQ-002").waitFor();
  await evidence.press("Enter");
  assert.equal(await answer.inputValue(), "Unsaved bakery answer");
  await answer.fill("");
  await nav("Final brief");
  await compare(3);
  assert.equal(posts(), 1);
  await nav("Classifier");
  await p.locator("#statements").fill("Scratchpad only.");
  await change("Guided");
  assert.equal(await p.locator("#statements").inputValue(), "Scratchpad only.");
  await change("Professional");
  const project = await save();
  await nav("Workspace");
  await p.locator(".project summary").click();
  await p.locator(".project input[type=file]").setInputFiles({
    name: "practice.briefready.json",
    mimeType: "application/json",
    buffer: Buffer.from(adapter.serialize(populated(project))),
  });
  await p
    .getByText(/Project opened/)
    .first()
    .waitFor();
  const before = await save();
  for (const width of [1366, 820, 390, 320]) {
    await p.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    await change("Guided");
    for (const title of adapter.pages) {
      await nav(title);
      await layout(title + " " + width);
      await p.locator(".guidance-strip").waitFor();
      await switcher.click();
      const box = await picker.getByRole("group").boundingBox();
      assert(
        box.x >= 0 && box.x + box.width <= width,
        title + " selector " + width,
      );
      assert(
        await picker.getByRole("group").evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return el.contains(
            document.elementFromPoint(rect.left + 20, rect.top + 20),
          );
        }),
        title + " obscured selector",
      );
      await p.keyboard.press("Escape");
    }
    await change("Professional");
    console.log("PASS: 13 guided views and selector at", width);
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  assert.deepEqual(await save(), before);
  await nav("Impact analyzer");
  const reason = p.getByLabel("Reason for change");
  await reason.fill("Unsaved scenario");
  await change("Guided");
  assert.equal(await reason.inputValue(), "Unsaved scenario");
  assert.deepEqual(await storage(), { [key]: "guided" });
  assert.equal(posts(), 1);
  await p.route("**/api/model-info", (route) =>
    route.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await p.reload();
  await p
    .getByText("Analysis service connected - type suggestions unavailable", {
      exact: true,
    })
    .waitFor();
  assert(await btn("Analyze my idea").isDisabled());
  await p.unroute("**/api/model-info");
  await p.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    }),
  );
  await p.reload();
  await p.getByText("Backend connected").waitFor();
  assert.equal((await switcher.innerText()).trim(), "Professional");
  await change("Guided");
  await nav("Classifier");
  await p.locator(".guidance-strip").waitFor();
  await change("Professional");
  assert.equal(posts(), 1);
  console.log(
    "PASS: storage persistence and fallback, keyboard, project, decisions, drafts and one explicit offline analysis",
  );
  if (capture) {
    const links = adapter.pages
      .slice(0, 4)
      .map(
        (title, i) =>
          "<p>" +
          title +
          " " +
          sizes
            .map(([size]) => '<a href="#' + size + i + '">' + size + "</a>")
            .join(" ") +
          "</p>",
      )
      .join("");
    await writeFile(
      folder + "/index.html",
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BriefReady | Stage 17C</title><style>body{background:#f7f4ee;color:#27242d;font:16px system-ui;margin:3vw}h1,h2{letter-spacing:-.03em}a{color:#405724;font-weight:600;margin-inline:6px}section{padding:1em 0;border-top:1px solid #dcd7cc}div{display:grid;grid-template-columns:1fr 1fr;gap:1vw}img{display:block;width:100%;max-width:1440px;margin-top:10px;border:1px solid #dcd7cc}section[id^=Mobile] div{max-width:830px}</style><h1>BriefReady &middot; Experience comparison</h1>Full-page Chrome captures of Little Oven. Select an image to inspect it at its original resolution.' +
        links +
        sections.join("") +
        "</html>",
    );
  }
}
