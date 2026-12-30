import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { ZipReader, Uint8ArrayReader, TextWriter } from "@zip.js/zip.js";
import { adapter as api, populated } from "./test-adapter.mjs";

export async function wordText(p, bytes) {
  const reader = new ZipReader(new Uint8ArrayReader(bytes));
  try {
    const entries = await reader.getEntries();
    assert.equal(entries.length, 3);
    const xml = await entries
      .find((e) => e.filename === "word/document.xml")
      .getData(new TextWriter());
    return await p.evaluate((text) => {
      const doc = new DOMParser().parseFromString(text, "application/xml");
      if (doc.querySelector("parsererror")) throw Error("Invalid XML");
      return doc.documentElement.textContent;
    }, xml);
  } finally {
    await reader.close();
  }
}
export async function checkReport(p, capture) {
  const nav = (name) =>
    p.locator("nav button").filter({ hasText: name }).click();
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const menu = () => p.locator(".project summary").click();
  async function download(name) {
    const wait = p.waitForEvent("download");
    await click(name);
    return readFile(await (await wait).path());
  }
  async function save() {
    await menu();
    return JSON.parse(await download("Save project"));
  }
  async function open(data) {
    await menu();
    await p.locator(".project input[type=file]").setInputFiles({
      name: "srs.briefready.json",
      mimeType: "application/json",
      buffer: Buffer.from(api.serialize(data)),
    });
    await p.getByText(/Project opened/).waitFor();
  }
  const directory = "screenshots/release";
  await mkdir(directory, { recursive: true });
  if (process.argv.includes("--library")) {
    const data = await readFile("../examples/library.briefready.json");
    const project = await api.openFile(new Blob([data]));
    await open(project);
    assert.deepEqual(await save(), project);
    await nav("Final brief");
    for (const mode of ["draft", "approved"]) {
      if (mode === "approved")
        await p
          .getByRole("combobox", { name: "Content", exact: true })
          .selectOption(mode);
      const { snapshot, json } = api.report({
        ...project,
        report: { ...project.report, approvedOnly: mode === "approved" },
      });
      const article = p.locator("article");
      await article.locator("h1").filter({ hasText: snapshot.title }).waitFor();
      assert.deepEqual(JSON.parse(await download("JSON")), json);
      const docx = await download("DOCX");
      const xml = await wordText(p, docx);
      const preview = await article.textContent();
      for (const line of snapshot.sections.flatMap((s) => s.groups.flat())) {
        assert(
          xml.includes(line) && preview.includes(line),
          "Report text mismatch",
        );
      }
      assert.equal((await download("CSV")).toString(), api.reportCSV(snapshot));
      assert.equal(
        (await download("Markdown")).toString(),
        api.markdown(snapshot),
      );
      await writeFile(directory + "/" + mode + ".docx", docx);
      await p.pdf({
        path: directory + "/" + mode + ".pdf",
        preferCSSPageSize: true,
      });
      console.log(
        "PASS: library project round trip, preview and exports",
        mode,
      );
    }
    return;
  }
  await nav("Traceability matrix");
  await click("Go to workspace");
  await p.getByRole("button", { name: "Browse Examples" }).click();
  await p.getByRole("button", { name: /Campus library/ }).click();
  await click("Analyze Requirements");
  await p.getByText(/5 extracted/).waitFor();
  let sample = populated(await save());
  sample = api.decide(sample, sample.identities[1].apiId, "approved");
  await open(sample);
  await nav("Traceability matrix");
  await capture("matrix");
  await p.getByLabel("Search matrix").fill("ProjectOnlyMarker");
  assert.equal(await p.locator("tbody tr").count(), 1);
  await p.getByLabel("Search matrix").fill("");
  await p.getByLabel("Show requirements").selectOption("Covered");
  assert.equal(await p.locator("tbody tr").count(), 1);
  const csv = (await download("Export matrix CSV")).toString();
  assert(csv.includes("ProjectOnlyMarker") && !csv.includes("REQ-005"));
  await p.getByRole("button", { name: /TC-/ }).press("Enter");
  await p.getByText(/Execution on this revision/).waitFor();
  await nav("Traceability matrix");
  await p.getByRole("button", { name: /AC-/ }).first().click();
  await p.locator("section.ac-card").first().waitFor();
  await nav("Traceability matrix");
  await p
    .getByRole("button", { name: /^Q-001/ })
    .first()
    .click();
  await p.getByRole("region", { name: "Q-001" }).waitFor();
  await nav("Traceability matrix");
  await p
    .getByRole("button", { name: /depends on/ })
    .first()
    .click();
  await p.locator(".map-link").first().waitFor();
  await nav("Final brief");
  const title = '=Demo "A" & <draft>';
  await p.getByLabel("Document title").fill(title);
  await p.getByLabel("Author", { exact: true }).fill("Author & Co.");
  await p.getByLabel("Version", { exact: true }).fill("1.3");
  await p.locator("article h1").filter({ hasText: title }).waitFor();
  await capture("srs");
  const full = JSON.parse(await download("JSON"));
  assert.equal(full.revision, sample.headRevisionId);
  assert.equal(full.sections.length, 11);
  const xml = await wordText(p, await download("DOCX"));
  assert(
    xml.includes(title) &&
      xml.includes("ProjectOnlyMarker") &&
      xml.includes("Timely response"),
  );
  await p
    .getByRole("combobox", { name: "Content", exact: true })
    .selectOption("approved");
  await p.locator(".srs-settings summary").click();
  await p.getByRole("checkbox", { name: "Acceptance criteria" }).uncheck();
  assert.equal(await p.locator("article h2").count(), 10);
  const partial = JSON.parse(await download("JSON"));
  assert.equal(partial.sections.length, 10);
  assert(!partial.brief);
  for (const text of [
    JSON.stringify(partial),
    (await download("Markdown")).toString(),
    (await download("CSV")).toString(),
    await wordText(p, await download("DOCX")),
  ]) {
    assert(
      text.includes("Author & Co.") &&
        text.includes("Timely response") &&
        !text.includes("ProjectOnlyMarker"),
    );
    assert(!text.includes(sample.brief.requirements[0].text));
  }
  const saved = await save();
  assert.deepEqual(saved.history, sample.history);
  await open(saved);
  await nav("Final brief");
  assert.deepEqual(JSON.parse(await download("JSON")), partial);
  await p.setViewportSize({ width: 360, height: 780 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.setViewportSize({ width: 1366, height: 900 });
  const pin = api.pin(api.graphData(sample).nodes[1]);
  for (let i = 0; i < 22; i++)
    sample = api.createEntity(
      sample,
      {
        origin: "user",
        requirements: [pin],
        content: {
          kind: "criterion",
          answerIds: [],
          condition: "Long scenario " + i,
          expected: "Check evidence. ".repeat(65) + "EndMarker" + i,
          threshold: null,
          units: null,
        },
      },
      "Long fixture",
    );
  await open(sample);
  await nav("Final brief");
  await writeFile(directory + "/long.docx", await download("DOCX"));
  await p.emulateMedia({ media: "print" });
  assert(await p.locator(".srs-settings").isHidden());
  const pdf = await p.pdf({ preferCSSPageSize: true });
  await p.emulateMedia({ media: "screen" });
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(pdf),
    isEvalSupported: false,
    useSystemFonts: true,
  });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((t) => t.str).join(" "));
  }
  await task.destroy();
  assert(pages.length > 5 && pages.every((x) => x.trim()));
  assert(!pages[0].includes("Scope, stakeholders"));
  assert(
    pages.join(" ").includes("EndMarker21") &&
      pages.join(" ").includes("Revision history"),
  );
  console.log(
    "PASS: matrix filters, navigation, escaped downloads, approved exclusions, DOCX XML, settings persistence, mobile and " +
      pages.length +
      " printed pages with last fixture and revision history",
  );
}
