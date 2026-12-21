import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { lockedPdf } from "./locked-pdf.mjs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  let posts = 0;
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (r.request().method() === "POST") posts++;
    if (u.origin !== "https://intake.invalid") return r.abort();
    if (u.pathname === "/") return r.fulfill({ path: "dist/index.html" });
    if (/^\/assets\/[\w.-]+$/.test(u.pathname))
      return r.fulfill({ path: "dist" + u.pathname });
    return r.abort();
  });
  await page.goto("https://intake.invalid");
  await page.getByRole("button", { name: "Import document" }).click();
  const drop = page.locator(".drop-zone");
  await drop.evaluate((zone) => {
    const dt = new DataTransfer();
    for (const name of ["one.txt", "two.txt"])
      dt.items.add(new File(["two files are invalid"], name));
    zone.dispatchEvent(
      new DragEvent("drop", { dataTransfer: dt, bubbles: true }),
    );
  });
  await page.getByText(/Choose one file at a time/).waitFor();
  const start = Date.now();
  await drop.evaluate((zone) => {
    const dt = new DataTransfer(),
      f = new File(["late result"], "timeout.txt");
    f.arrayBuffer = () => new Promise(() => {});
    dt.items.add(f);
    zone.dispatchEvent(
      new DragEvent("drop", { dataTransfer: dt, bubbles: true }),
    );
  });
  await page
    .getByText(/Reading took more than 20 seconds/)
    .waitFor({ timeout: 25000 });
  assert(Date.now() - start >= 19900);
  await page
    .getByLabel("Choose a source document")
    .setInputFiles({
      name: "retry.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("A fresh start after timeout."),
    });
  await page.getByText(/Extraction complete/).waitFor();
  const input = page.getByLabel("Choose a source document");
  const preview = page.getByRole("textbox", { name: /editable preview/ });
  await preview.fill("Keep this edit.");
  async function replace(name, buffer) {
    await input.setInputFiles({ name, mimeType: "application/pdf", buffer });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  }
  await replace("locked.pdf", await lockedPdf());
  await page.getByRole("alert").filter({ hasText: /encrypted.*unlocked/i }).waitFor();
  assert.equal(await preview.inputValue(), "Keep this edit.");
  const source = await browser.newPage();
  await source.setContent("<p>Library retry</p>");
  await replace("retry.pdf", await source.pdf());
  await source.close();
  await page.getByText(/Extraction complete/).waitFor();
  assert.match(await preview.inputValue(), /Library retry/);
  assert.equal(posts, 0);
  console.log("PASS: isolated production encrypted PDF rejection, edits retained, unlocked PDF retry");
  console.log(
    "PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests",
  );
} finally {
  await browser.close();
}
