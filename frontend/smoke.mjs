import { chromium } from "playwright-core";
import { createServer } from "vite";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const env = { ...process.env, PYTHON_DOTENV_DISABLED: "1" };
for (const key of Object.keys(env))
  if (/^(GOOGLE|GEMINI|VERTEX|CLOUDSDK)_/i.test(key)) delete env[key];
const backend = spawn(
  "../.venv/Scripts/python.exe",
  [
    "-B",
    "-c",
    `
import sys,threading,uvicorn
sys.path.insert(0,'../src')
from briefready.api.app import create_app
from briefready.config import Settings
server=uvicorn.Server(uvicorn.Config(create_app(Settings()),host="127.0.0.1",port=18751,log_level="warning"))
def shutdown():
    sys.stdin.readline()
    server.should_exit=True
threading.Thread(target=shutdown,daemon=True).start()
server.run()
`,
  ],
  { env, stdio: ["pipe", "inherit", "inherit"] },
);
let browser, server;
try {
  const api = "http://127.0.0.1:18751";
  for (let i = 0; i < 80; i++) {
    if (backend.exitCode !== null) throw Error("API startup failed");
    if (
      await fetch(api + "/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(250);
  }
  assert.equal(
    (await (await fetch(api + "/health")).json()).live_gemini_enabled,
    false,
  );
  server = await createServer({
    define: { "import.meta.env.VITE_API_BASE_URL": JSON.stringify(api) },
    server: { host: "127.0.0.1", port: 5173, strictPort: true },
  });
  await server.listen();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage({ viewport: { width: 1366, height: 860 } });
  p.setDefaultTimeout(15000);
  p.setDefaultNavigationTimeout(65000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  let offline = true,
    posts = 0,
    delay = false;
  await p.route("**/*", async (route) => {
    const req = route.request();
    if (![api, "http://127.0.0.1:5173"].includes(new URL(req.url()).origin))
      return route.abort();
    if (req.url().startsWith(api)) {
      if (offline) return route.abort();
      if (req.method() === "POST") {
        posts++;
        assert.notEqual(req.postDataJSON().mode, "live");
        if (delay === "cancel") {
          await sleep(1000);
          return route.abort();
        }
        if (delay) return route.abort();
      }
    }
    return route.continue();
  });
  const btn = (name) => p.getByRole("button", { name });
  const see = async (text) =>
    p.getByText(text, { exact: false }).first().waitFor();
  await p.goto("http://127.0.0.1:5173", { waitUntil: "domcontentloaded" });
  await see("Cannot connect");
  offline = false;
  await btn("Reconnect").click();
  await see("API connected");
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "dist/workspace.png" });
  assert(
    await p
      .locator("option[value=live]")
      .evaluate((o) => o.disabled && o.matches(":disabled")),
  );
  await btn("Workspace").focus();
  await p.keyboard.press("Tab");
  assert(await btn("Model lab").evaluate((b) => b === document.activeElement));
  await btn("Campus library").click();
  await btn("Analyze Requirements").click();
  await see("Requirements review");
  const search = p.getByRole("searchbox");
  await search.fill("no-match");
  await see("No matches");
  await search.fill("REQ-001");
  assert.equal(await p.locator(".rows button").count(), 1);
  await search.fill("");
  await p.getByText("Source evidence").click();
  await p.locator("[name=code]").selectOption("US");
  await btn("Apply correction").click();
  await see("User correction · Usability");
  await p.getByLabel("Review status").selectOption({ label: "User corrected" });
  await p.getByLabel("Filter category").selectOption("US");
  assert.equal(await p.locator(".rows button").count(), 1);
  await btn("Approve requirement").click();
  await btn("Clarifications").first().click();
  await p.locator(".question textarea").first().fill("Under two seconds");
  await btn("Skip for now").last().click();
  await btn("Submit answers").click();
  await see("Answer 1");
  await p.locator(".question textarea").first().fill("Under one second");
  await btn("Submit answers").click();
  await see("Answer 2");
  await btn("Final brief").first().click();
  await p.locator("article").waitFor();
  const before = posts;
  for (const fmt of ["JSON", "Markdown"]) {
    const download = p.waitForEvent("download");
    await btn(fmt).click();
    const contents = await readFile(await (await download).path(), "utf8");
    for (const value of [
      "Under one second",
      "Under two seconds",
      "REQ-005",
      "Q-002",
      "REQ-001",
    ])
      assert(contents.includes(value));
    if (fmt === "JSON") {
      const data = JSON.parse(contents);
      assert.equal(data.brief.unresolved_questions_count, 1);
      assert.equal(data.brief.user_corrections.length, 1);
      assert.equal(data.sessionApprovals.length, 1);
    }
  }
  await p.emulateMedia({ media: "print" });
  assert(await p.locator("nav").isHidden());
  assert((await p.pdf()).length > 1000);
  await p.emulateMedia({ media: "screen" });
  assert.equal(posts, before);
  await btn("Model lab").click();
  await see("60.68%");
  await see("36.25%");
  assert.equal(await p.locator("td").count(), 144);
  for (const width of [820, 390]) {
    await p.setViewportSize({ width, height: 844 });
    for (const page of [
      "Workspace",
      "Requirements",
      "Clarifications",
      "Final brief",
      "Model lab",
    ]) {
      await btn("Toggle navigation").click();
      await p.locator("nav .links").getByRole("button", { name: page }).click();
      await sleep(250);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        page + " overflows at " + width,
      );
    }
  }
  await p.setViewportSize({ width: 1280, height: 800 });
  await btn("Workspace").click();
  await p.locator(".mode select").selectOption("ml_only");
  delay = "cancel";
  await btn("Analyze Requirements").click();
  await btn("Continue").click();
  await btn("Cancel").click();
  await see("Request cancelled");
  delay = true;
  await btn("Analyze Requirements").click();
  await btn("Continue").click();
  await see("Connection lost");
  delay = false;
  await btn("Analyze Requirements").click();
  await btn("Continue").click();
  await see("Local classifier");
  assert(posts === before + 2 || posts === before + 3);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab",
  );
} finally {
  await browser?.close();
  await server?.close();
  backend.stdin.end();
}
