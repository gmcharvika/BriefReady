import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkClassifier(page, capture, hosted = false) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const menu = () => page.locator(".project summary").click();
  async function project() {
    await menu();
    const download = page.waitForEvent("download");
    await click("Save project");
    return JSON.parse(await readFile(await (await download).path(), "utf8"));
  }
  const initial = await project();
  const requests = [];
  const observe = (req) => {
    if (req.method() === "POST") requests.push(req);
  };
  page.on("request", observe);
  await button("Classifier").press("Enter");
  const input = page.getByRole("textbox", { name: "Requirement statements" });
  const rows = page.locator(".predictions tbody tr");
  const single = "Students can reserve a book online.";
  await input.fill(single);
  const sent = page.waitForResponse((r) => r.url().endsWith("/api/classify"));
  await button("Classify statement").press("Enter");
  const response = await sent;
  assert.equal(response.status(), 200);
  assert.deepEqual(response.request().postDataJSON(), { statements: [single] });
  const [prediction] = await response.json();
  await rows.first().waitFor();
  assert.equal(await rows.count(), 1);
  assert.equal(
    await rows.locator("td").nth(2).innerText(),
    prediction.predicted_name + " (" + prediction.predicted_label + ")",
  );
  assert.equal(
    await page
      .locator(".project summary")
      .getByText(/unsaved/)
      .count(),
    0,
  );
  assert.deepEqual(await project(), initial);
  if (hosted) {
    assert(initial.brief && initial.history.length);
    page.off("request", observe);
    console.log(
      "PASS: standalone production classifier authorized, active project and history unchanged",
    );
    return;
  }
  await click("Clear");
  assert(await button("Classify statement").isDisabled());
  await click("Add examples");
  const samples = (await input.inputValue()).split("\n");
  assert.equal(samples.length, 3);
  const formula = '=SUM(1,2) "quoted"';
  const batch = [...samples, formula, single];
  await input.fill(samples.join("\n") + "\n\n" + formula + "\n" + single);
  const pending = page.waitForResponse((r) =>
    r.url().endsWith("/api/classify"),
  );
  await click("Classify 5 statements");
  const resp = await pending;
  assert.deepEqual(resp.request().postDataJSON(), { statements: batch });
  const predictions = await resp.json();
  await rows.nth(4).waitFor();
  const count = predictions.filter((p) => p.predicted_label === "F").length;
  assert.equal(
    await page.locator(".class-totals b").innerText(),
    count + " functional",
  );
  assert.equal(
    await page.locator(".class-totals span").innerText(),
    5 - count + " non-functional",
  );
  assert.equal(
    await page.locator(".predictions li").count(),
    new Set(predictions.map((p) => p.predicted_label)).size,
  );
  assert.deepEqual(await rows.locator("th").allTextContents(), [
    "1",
    "2",
    "3",
    "5",
    "6",
  ]);
  assert.equal(await page.getByRole("columnheader").count(), 5);
  await capture("classifier");
  const select = page.getByLabel("Filter by category");
  await select.selectOption(prediction.predicted_label);
  assert.equal(
    await rows.count(),
    predictions.filter((p) => p.predicted_label === prediction.predicted_label)
      .length,
  );
  await select.selectOption("other");
  assert.equal(await rows.count(), 5 - count);
  await select.selectOption("");
  const search = page.getByRole("searchbox");
  await search.fill("no such statement");
  assert(await button("Copy rows").isDisabled());
  assert(await button("Export CSV").isDisabled());
  await search.fill("SUM");
  assert.equal(await rows.count(), 1);
  // Isolate clipboard assertions from the user's operating-system clipboard.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (t) => {
          window.copied = t;
        },
      },
    }),
  );
  await click("Copy rows");
  const copied = await page.evaluate(() => window.copied);
  assert.equal(copied.split("\r\n").length, 2);
  assert.equal(copied.split("\r\n")[1].split("\t")[1], "'" + formula);
  const download = page.waitForEvent("download");
  await click("Export CSV");
  const file = await download;
  assert.equal(file.suggestedFilename(), "briefready-predictions.csv");
  const csv = await readFile(await file.path(), "utf8");
  assert.equal(csv.split("\r\n").length, 2);
  assert(csv.startsWith('\uFEFF"Line","Statement"'));
  assert(csv.includes('"5","\'=SUM(1,2) ""quoted"""'));
  assert(!csv.includes(single));
  await search.fill("");
  for (const width of [820, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "classifier overflow at " + width,
    );
    if (width <= 390) {
      const label = rows.first().locator(".compact-category");
      assert.equal(await label.innerText(), predictions[0].predicted_name);
      const box = await label.boundingBox();
      assert(box && box.x + box.width <= width);
    }
    if (width === 390) await capture("classifier-mobile");
  }
  await page.setViewportSize({ width: 1366, height: 860 });
  await click("See Model Lab evidence");
  await page.getByText("Historical held-out test", { exact: true }).waitFor();
  const table = page.locator(".experiments table");
  assert.equal(await table.locator("tbody tr").count(), 7);
  for (const metric of ["33.04%", "33.66%", "34.65%"])
    assert((await table.innerText()).includes(metric));
  assert((await page.locator(".decision").innerText()).includes("0 of 197"));
  await click("Classifier");
  assert.equal(await rows.count(), 5);
  await input.fill("x".repeat(1001));
  assert.equal(await rows.count(), 0);
  await page.getByText(/Shorten line 1/).waitFor();
  await input.fill(Array(51).fill(single).join("\n"));
  assert(await page.locator(".classifier .primary").isDisabled());
  await input.fill(Array(13).fill("a".repeat(1000)).join("\n"));
  await page.getByText(/Split this batch/).waitFor();
  assert.equal(requests.length, 2);
  await input.fill(Array(50).fill(single).join("\n"));
  await click("Classify 50 statements");
  await rows.nth(49).waitFor();
  assert.equal(await rows.count(), 50);
  await input.fill(single);
  const url = "**/api/classify";
  await page.route(
    url,
    (r) =>
      r.fulfill({
        status: 429,
        json: { message: "Demo quota reached. Please try later." },
      }),
    { times: 1 },
  );
  await click("Classify statement");
  await page.getByText(/Demo quota reached/).waitFor();
  assert.equal(await input.inputValue(), single);
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    url,
    async (r) => {
      await held;
      await r.abort();
    },
    { times: 1 },
  );
  const start = page.waitForRequest(url);
  await click("Classify statement");
  await start;
  assert(await input.isDisabled());
  await click("Cancel");
  release();
  await page.getByText("Classification cancelled.").waitFor();
  assert.equal(await rows.count(), 0);
  await click("Classify statement");
  await rows.first().waitFor();
  assert(requests.every((r) => r.url().endsWith("/api/classify")));
  page.off("request", observe);
  assert.deepEqual(await project(), initial);
  await click("Clear");
  await click("Workspace");
  console.log(
    "PASS: classifier parity with API, keyboard, samples, duplicates, summaries, filters, clipboard and CSV, limits, errors, cancellation, mobile and Stage 7 comparisons",
  );
}
