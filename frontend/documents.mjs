import { lockedPdf } from "./locked-pdf.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";

async function docx({ prefix = "", extra = "", password, body } = {}) {
  const writer = new ZipWriter(new Uint8ArrayWriter(), {
    useWebWorkers: false,
    password,
  });
  const add = (name, data) => writer.add(name, new TextReader(data));
  await add(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  await add(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  await add(
    "word/document.xml",
    body ??
      prefix +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Students can </w:t><w:t>reserve books.</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Track returns &amp; fines.</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>',
  );
  if (extra) await add("word/extra.xml", extra);
  return Buffer.from(await writer.close());
}

export async function checkDocuments(page, posts, capture, hosted = false) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const input = page.getByLabel("Choose a source document");
  const preview = page.getByRole("textbox", { name: /editable preview/ });
  const status = page.locator(".document-input > [role=status]");
  const error = page.locator(".document-input > .alert[role=alert]");
  const before = posts();
  const file = (name, data) => ({
    name,
    buffer: Buffer.from(data),
    mimeType: "application/octet-stream",
  });
  const pdfPage = await page.context().browser().newPage();
  async function pdf(html) {
    await pdfPage.setContent(html);
    return pdfPage.pdf();
  }
  const sample = await pdf(
    "<p>Students can reserve books.</p><p style='break-before:page'>Track library returns.</p>",
  );
  const mixed = await pdf(
    "<p>Library requirements</p><div style='break-before:page;height:80px'></div>",
  );
  const blank = await pdf(
    "<div style='background:black;width:30px;height:30px'></div>",
  );
  const long = await pdf("<p style='break-after:page'>Page</p>".repeat(26));
  await pdfPage.close();
  const importFile = async (f, replace = false) => {
    await input.setInputFiles(f);
    if (replace) await click("Continue");
    await page.waitForFunction(
      () =>
        document.querySelector(".document-input > .alert[role=alert]") ||
        document
          .querySelector(".document-input > [role=status]")
          ?.textContent.includes("complete"),
    );
  };
  const success = async () => {
    assert.equal(
      await error.count(),
      0,
      (await error.count()) ? await error.innerText() : "",
    );
    await status.filter({ hasText: "complete" }).waitFor();
    return preview.inputValue();
  };
  const fail = async (name, data, match, replace = false) => {
    await importFile(file(name, data), replace);
    assert.equal(await error.count(), 1, name + " should fail");
    assert.match(await error.innerText(), match);
  };
  const menu = () => page.locator(".project summary").click();
  const save = async () => {
    await menu();
    const saved = page.waitForEvent("download");
    await click("Save project");
    return JSON.parse(await readFile(await (await saved).path(), "utf8"));
  };
  await button("Import document").press("Enter");
  assert(await input.isHidden());
  await capture("document-picker");
  // Pause delivery so cancellation and a stale read can be reproduced
  // without sleeps or depending on the speed of this particular machine.
  await page.locator(".drop-zone").evaluate((zone) => {
    const list = new DataTransfer();
    const file = new File(["Do not restore this late result."], "late.txt");
    file.arrayBuffer = () =>
      new Promise((resolve) => {
        window.releaseRead = async () =>
          resolve(await Blob.prototype.arrayBuffer.call(file));
      });
    list.items.add(file);
    zone.dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: list,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await button("Cancel extraction").press("Enter");
  await page.evaluate(() => window.releaseRead());
  await status.filter({ hasText: "cancelled" }).waitFor();
  assert(!(await preview.count()));
  const chooser = page.waitForEvent("filechooser");
  await button("Choose file").press("Enter");
  await (await chooser).setFiles(file("Library.pdf", sample));
  await page.waitForFunction(
    () =>
      document.querySelector(".document-input > .alert[role=alert]") ||
      document
        .querySelector(".document-input > [role=status]")
        ?.textContent.includes("complete"),
  );
  assert.match(
    await success(),
    /Students can reserve books\.[\s\S]*Track library returns\./,
  );
  assert.equal((await save()).document.preview.source.pages, 2);
  assert(!(await page.locator(".document-input img").count()));
  const prior = (await save()).document;
  await fail("locked.pdf", await lockedPdf(), /encrypted.*unlocked/i, true);
  assert.deepEqual((await save()).document, prior);
  assert.equal(posts(), before);
  console.log(
    "PASS: encrypted PDF positive control, rejection and preserved preview without submission",
  );
  await importFile(file("mixed.pdf", mixed), true);
  await page.getByText(/No selectable text on PDF pages 2/).waitFor();
  assert.deepEqual((await save()).document.preview.source.blankPages, [2]);
  const word = await docx();
  await importFile(file("Brief.docx", word), true);
  assert.equal(
    await success(),
    "Students can reserve books.\nTrack returns & fines.",
  );
  if (hosted) {
    const saved = await save();
    assert.equal(saved.document.preview.source.format, "docx");
    console.log(
      "PASS: production PDF and DOCX extraction workers and project download",
    );
    return;
  }
  await preview.fill("Keep my edits.");
  await fail("broken.pdf", "%PDF-1.4 broken", /damaged/, true);
  assert.equal(await preview.inputValue(), "Keep my edits.");
  await click("Restore original");
  await click("Continue");
  assert.match(await preview.inputValue(), /reserve books/);
  await click("Remove");
  await click("Cancel");
  assert(await preview.isVisible());
  await click("Remove");
  await click("Continue");
  await fail("scan.pdf", blank, /scanned/);
  await fail("bad-xref.pdf", "%PDF-1.7\nstartxref\n99999\n%%EOF", /damaged/);
  await fail(
    "bad-parser.pdf",
    "%PDF-1.7\nxref\nstartxref\n9\n%%EOF",
    /damaged/,
  );
  await fail("large.pdf", long, /25 pages/);
  await fail(
    "locked.docx",
    await docx({ password: "test-only" }),
    /encrypted/i,
  );
  await fail("old.docx", [208, 207, 17, 224], /encrypted/i);
  await fail(
    "large.docx",
    await docx({ extra: "X".repeat(200000) }),
    /archive limits/,
  );
  await fail(
    "dtd.docx",
    await docx({ prefix: "<!DOCTYPE document>" }),
    /supported Word/,
  );
  await fail(
    "broken.docx",
    await docx({ body: "<invalid>" }),
    /supported Word/,
  );
  await fail("broken.docx", word.subarray(0, 100), /damaged/);
  await fail("empty.txt", "", /nonempty/);
  await fail("invalid.txt", [255, 254, 255], /UTF-8/);
  await fail("empty.txt", "   ", /usable plain text/);
  await fail("binary.txt", [65, 0, 66], /usable plain text/);
  await fail("data.exe", "Not a text file", /Choose a PDF/);
  await fail("wrong.txt", sample, /does not match/);
  await fail("oversize.txt", Buffer.alloc(3 * 1024 * 1024 + 1), /3 MiB/);
  await fail("long.txt", "Y".repeat(20001), /20,000/);
  await fail("secret.txt", "Bearer " + "z".repeat(20), /credential/);
  await importFile(file("limit.txt", "X".repeat(12001)));
  assert.equal((await success()).length, 12001);
  await page.getByLabel("Project name").fill("Library");
  assert(await button("Analyze Requirements").isDisabled());
  await click("Remove");
  await click("Continue");
  const original =
    "Students can request books.\n<img src=x onerror=alert(1)>\nPrivate draft.";
  await page.locator(".drop-zone").evaluate((zone, data) => {
    const list = new DataTransfer();
    list.items.add(new File([data], "Notes.TXT", { type: "text/plain" }));
    zone.dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: list,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, original);
  await status.filter({ hasText: "complete" }).waitFor();
  assert.equal(await preview.inputValue(), original);
  assert.equal(await page.locator(".document-input img").count(), 0);
  const edited =
    "Students can search for books. Librarians can manage returns.";
  await preview.fill(edited);
  await page.locator(".document-input summary").click();
  assert.equal(
    await page.locator(".document-input pre").textContent(),
    original,
  );
  assert.equal(await page.locator(".document-input img").count(), 0);
  await click("Direct input");
  await click("Import document");
  assert.equal(await preview.inputValue(), edited);
  await capture("document-preview");
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
    if (width === 390) await capture("document-mobile");
  }
  await page.setViewportSize({ width: 1366, height: 860 });
  const saved = await save();
  assert.equal(saved.document.preview.source.original, original);
  assert.equal(saved.document.preview.text, edited);
  await menu();
  await page
    .locator(".project input[type=file]")
    .setInputFiles(file("file.briefready.json", JSON.stringify(saved)));
  await page.getByText(/Project opened/).waitFor();
  assert.equal(await preview.inputValue(), edited);
  await click("Analyze Requirements");
  await click("Cancel");
  assert.equal(posts(), before);
  await click("Analyze Requirements");
  const sent = page.waitForRequest((r) => r.method() === "POST");
  await click("Continue");
  assert.deepEqual((await sent).postDataJSON(), {
    project_description: edited,
    mode: "demo",
  });
  await page.locator(".rows button").first().waitFor();
  const p = await save();
  assert.equal(p.history[0].intake.description, edited);
  assert.deepEqual(p.history[0].intake.source, saved.document.preview.source);
  assert.equal(posts(), before + 1);
  await click("Project history");
  await page
    .getByText(/Notes.TXT .*Submitted description/)
    .first()
    .click();
  assert(
    await page
      .locator(".history-detail blockquote")
      .filter({ hasText: "Private draft." })
      .count(),
  );
  assert.equal(await page.locator(".history-detail img").count(), 0);
  await menu();
  await click("New project");
  await page.getByText(/New project started/).waitFor();
  console.log(
    "PASS: local PDF, DOCX, UTF-8, scans, limits, encryption, XML safety, cancellation, drag/drop, recovery, mobile and confirmed preview-only request",
  );
}
