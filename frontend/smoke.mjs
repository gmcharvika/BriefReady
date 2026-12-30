import { chromium } from "playwright-core";
import { createServer } from "vite";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const env = { ...process.env, PYTHON_DOTENV_DISABLED: "1" };
const publicTest = process.argv.includes("--public-hosted");
const hosted = publicTest || process.argv.includes("--hosted");
const mockLive = process.argv.includes("--mock-live");
for (const key of Object.keys(env))
  if (/^(GOOGLE|GEMINI|VERTEX|CLOUDSDK)_/i.test(key)) delete env[key];
const backend = spawn(
  "../.venv/Scripts/python.exe",
  [
    "-B",
    "-c",
    `
import sys,threading,uvicorn
sys.path[:0]=['../src','../tests','../scripts']
from test_offline import offline_guard
sys.addaudithook(offline_guard)
from briefready.api.app import create_app
from briefready.config import Settings
from stage5f_fixture import mock_app
if sys.argv[1] in ("hosted", "public"):
    import os,hashlib
    sys.path.insert(0,"..")
    os.environ.update(SERVE_FRONTEND="1", DEMO_ACCESS_SHA256=hashlib.sha256(b"x"*43).hexdigest())
    from briefready.api import access
    if sys.argv[1]=="public":
        os.environ.update(VERCEL="1", VERCEL_ENV="production", BRIEFREADY_PUBLIC="1",
                          DEMO_ACCESS_SHA256="", UPSTASH_REDIS_REST_TOKEN="dummy",
                          LIVE_GEMINI_ENABLED="1", GEMINI_API_KEY="mock-only", DEMO_MODE="true")
    access.reserve=lambda identity, *, live=False: not live
    from api.backend import app
else:
    app=mock_app() if sys.argv[1]=="mock" else create_app(Settings(cors_origins=('http://127.0.0.1:18752',)))
server=uvicorn.Server(uvicorn.Config(app,host="127.0.0.1",port=18751,log_level="warning"))
def shutdown():
    sys.stdin.readline()
    server.should_exit=True
threading.Thread(target=shutdown,daemon=True).start()
server.run()
`,
    publicTest ? "public" : hosted ? "hosted" : mockLive ? "mock" : "offline",
  ],
  { env, stdio: ["pipe", "inherit", "inherit"] },
);
const stopped = new Promise((resolve) => backend.once("close", resolve));
let browser, server;
async function checkBrowser() {
  const api = "http://127.0.0.1:18751";
  const headers = publicTest ? {"x-vercel-forwarded-for":"192.0.2.10"} : {};
  for (let i = 0; i < 80; i++) {
    if (backend.exitCode !== null) throw Error("API startup failed");
    if (
      await fetch(api + "/health", {headers})
        .then((r) => (hosted && !publicTest ? r.status === 401 : r.ok))
        .catch(() => false)
    )
      break;
    if (i === 79) throw Error("API health check timed out");
    await sleep(250);
  }
  if (hosted) {
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage();
    if (!publicTest) await page.context().addCookies([{ name: "preview_test", value: "present", url: api, httpOnly: true }]);
    const protectedPaths = new Set();
    page.on("request", async (request) => {
      const { pathname } = new URL(request.url());
      if (!publicTest && (pathname === "/health" || pathname === "/api/analyze")) {
        assert((await request.headerValue("cookie"))?.includes("preview_test=present"));
        protectedPaths.add(pathname);
      }
    });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === api
        ? route.continue()
        : route.abort(),
    );
    if (publicTest) {
      const errors = [];
      page.on("pageerror", e=>errors.push(e.message));
      page.on("dialog", d=>d.accept());
      await page.setExtraHTTPHeaders(headers);
      await page.goto(api);
      await page.getByText("Backend connected", {exact:false}).first().waitFor();
      assert.equal(await page.getByLabel("Demo code").count(),0);
      const mode = page.locator(".mode select");
      assert.equal(await mode.inputValue(),"demo");
      await mode.selectOption("live");
      await page.locator(".editor input").fill("Quota test");
      await page.locator(".editor textarea").fill("Students can register online.");
      await page.getByRole("button",{name:"Analyze Requirements"}).click();
      await page.getByRole("dialog").getByText("Continue").click();
      await page.getByText(/Live AI quota reached/).first().waitFor();
      await mode.selectOption("ml_only");
      await page.getByRole("button",{name:"Analyze Requirements"}).click();
      await page.locator(".rows button").first().waitFor();
      await page.goBack();
      await page.reload();
      await page.getByText("Backend connected",{exact:false}).first().waitFor();
      await (await import("./hackhub.mjs")).rehearse(page);
      assert.deepEqual(errors,[]);
      console.log("PASS: anonymous hosted UI, dedicated quota message and ML Only recovery");
      return;
    }
    await page.goto(api);
    for (const code of ["wrong", "x".repeat(43)]) {
      await page.getByLabel("Demo code").fill(code);
      await page.getByRole("button", { name: "Open workspace" }).click();
      if (code === "wrong")
        await page.getByText("Check your code", { exact: false }).waitFor();
    }
    await page
      .getByText("Backend connected", { exact: false })
      .first()
      .waitFor();
    await page.locator(".project summary").click();
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save project" }).click();
    const content = await readFile(await (await saved).path(), "utf8");
    assert(!content.includes("x".repeat(43)));
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.getByRole("button", { name: "Browse Examples" }).click();
    await page.getByRole("button", { name: "Campus library" }).click();
    await button("Analyze Requirements").click();
    await page.getByText("5 extracted", { exact: false }).first().waitFor();
    assert.deepEqual(protectedPaths, new Set(["/health", "/api/analyze"]));
    async function projectDownload() {
      await page.locator(".project summary").click();
      const event = page.waitForEvent("download");
      await button("Save project").click();
      const data = await readFile(await (await event).path(), "utf8");
      assert(!data.includes("x".repeat(43)));
      return JSON.parse(data);
    }
    const { populated } = await import("./test-adapter.mjs");
    const sample = await projectDownload();
    const v2 = {
      ...sample,
      schemaVersion: 2,
      history: sample.history.map(({ change, intake, ...event }) => event),
    };
    delete v2.report;
    delete v2.dismissals;
    delete v2.document;
    delete v2.discovery;
    const expected = {
      ...sample,
      history: sample.history.map((e) => ({ ...e, intake: null })),
    };
    const traced = populated(sample);
    for (const file of [v2, traced]) {
      await page.locator(".project summary").click();
      await page.locator("input[type=file]").setInputFiles({
        name: "hosted.briefready.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(file)),
      });
      await page.getByText(/Project opened/).waitFor();
      assert.deepEqual(await projectDownload(), file === v2 ? expected : file);
    }
    console.log(
      "PASS: production hosted v2 migration and populated v9 project round trip",
    );
    await page
      .locator("nav button")
      .filter({ hasText: "Clarifications" })
      .click();
    const entry = page.getByRole("region", { name: "Q-001" });
  await entry.locator(".insert-idea summary").click();
    await entry.getByRole("button", { name: "Use suggestion" }).click();
    const suggestionDraft = await projectDownload();
    assert.match(suggestionDraft.notes["Q-001"], /time and unit/);
    assert.deepEqual(suggestionDraft.history, traced.history);
    assert.deepEqual(suggestionDraft.brief, traced.brief);
    await entry.getByRole("button", { name: "Clear draft" }).click();
    console.log(
      "PASS: hosted suggestion saved as draft only, unchanged brief and history",
    );
    await button("Test Case Studio").click();
    await page.locator(".tc-counts").getByText("1 / 5").waitFor();
    await page.getByText(/Execution on this revision/).waitFor();
    console.log("PASS: hosted Test Case Studio reads approved test coverage");
    await button("Impact analyzer").click();
    await page
      .getByRole("combobox", { name: "Requirement", exact: true })
      .selectOption({ index: 1 });
    await page.getByText(/1 direct/).waitFor();
    await button("Show paths on map").click();
    assert.equal(await page.locator('path[data-impact="true"]').count(), 1);
    assert.deepEqual((await projectDownload()).history, traced.history);
    console.log("PASS: hosted impact preview and map preserve project history");
    await button("Clear highlights").click();
    await button("Requirement map").click();
    assert.equal(await page.locator(".map-node").count(), 5);
    assert.equal(
      await page.locator("path[data-relation=depends-on]").count(),
      1,
    );
    await page
      .locator(".map-link")
      .getByText("Confirmed", { exact: true })
      .waitFor();
    await button("Acceptance criteria").click();
    await page
      .getByRole("combobox", { name: "Requirement", exact: true })
      .selectOption({ index: 1 });
    await page
      .locator(".ac-card")
      .getByText("approved", { exact: true })
      .waitFor();
    await button("Final brief").click();
    await page
      .locator("article")
      .getByText(/Expected result: Timely response/)
      .waitFor();
    console.log(
      "PASS: production Studio renders linked criterion and approved final brief",
    );
    const word = page.waitForEvent("download");
    await button("DOCX").click();
    assert((await readFile(await (await word).path())).length > 1000);
    await button("Inspect matrix").click();
    assert.equal(await page.locator(".rtm tbody tr").count(), 5);
    console.log("PASS: production DOCX download and traceability matrix");
    await button("Quality cockpit").click();
    await page.getByRole("button", { name: /Test coverage/ }).click();
    assert.equal(await page.locator(".q-item").count(), 1);
    assert.match(await page.locator(".q-item").innerText(), /REQ-002/);
    await button("Workspace").click();
    console.log(
      "PASS: hosted cockpit follows approved criterion and test pins",
    );
    await button("Guided discovery").click();
    await button("Learning space").click();
    await button("Next").click();
    await button("Teachers").click();
    const guided = await projectDownload();
    assert.deepEqual(guided.discovery.answers.users.selected, ["Teachers"]);
    assert.deepEqual(guided.history, traced.history);
    console.log("PASS: hosted guided draft preserves existing trace history");
    const { checkDocuments } = await import("./documents.mjs");
    let submissions = 0;
    const count = (request) => {
      if (request.method() === "POST") submissions++;
    };
    page.on("request", count);
    await checkDocuments(
      page,
      () => submissions,
      () => {},
      true,
    );
    page.off("request", count);
    assert.equal(submissions, 0);
    const { checkClassifier } = await import("./classifier.mjs");
    await checkClassifier(page, () => {}, true);
    await page.reload();
    await page.getByLabel("Demo code").waitFor();
    console.log(
      "PASS: production same-origin access challenge, rejection, unlock and reload",
    );
    return;
  }
  assert.equal(
    (await (await fetch(api + "/health")).json()).live_gemini_enabled,
    mockLive,
  );
  server = await createServer({
    define: { "import.meta.env.VITE_API_BASE_URL": JSON.stringify(api) },
    server: { host: "127.0.0.1", port: 18752, strictPort: true },
  });
  await server.listen();
  browser = await chromium.launch({ channel: process.argv.includes("--navigation") ? "msedge" : "chrome", headless: true });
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
  if (process.argv.includes("--navigation")) {
    await (await import("./navigation.mjs")).checkNavigation(p);
    assert.deepEqual(errors, []);
    return;
  }
  let offline = true,
    attempted = 0,
    posts = 0,
    delay = false;
  await p.route("**/*", async (route) => {
    const req = route.request();
    if (![api, "http://127.0.0.1:18752"].includes(new URL(req.url()).origin))
      return route.abort();
    if (req.url().startsWith(api)) {
      if (req.method() === "POST") attempted++;
      if (offline) return route.abort();
      if (req.method() === "POST") {
        posts++;
        assert.equal(req.postDataJSON().mode === "live", mockLive || (process.argv.includes("--stage18") && req.url()===api+"/api/clarify/record"));
        if (delay === "cancel") {
          await sleep(1000);
          return route.abort();
        }
        if (delay) return route.abort();
      }
    }
    return route.continue();
  });
  const btn = (name) => p.getByRole("button", {
    name, exact: ["Workspace","Model lab","Quality cockpit","Project history"].includes(name)
  });
  const see = async (text) =>
    p.getByText(text, { exact: false }).first().waitFor();
  await p.goto("http://127.0.0.1:18752", { waitUntil: "domcontentloaded" });
  await see("Cannot connect");
  offline = false;
  await btn("Reconnect").click();
  await see("Backend connected");
  if(process.argv.includes("--hackhub")){
    await (await import("./hackhub.mjs")).rehearse(p);
    assert.deepEqual(errors,[]);
    return;
  }
  if (process.argv.includes("--stage18")) {
    const { checkRecording } = await import("./stage18.mjs");
    await checkRecording(p);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes("--walkthrough")) {
    const { checkWalkthrough } = await import("./walkthrough.mjs");
    await checkWalkthrough(p);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes("--modes")) {
    const { checkModes } = await import("./modes.mjs");
    await checkModes(p, () => attempted);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes("--samples")) {
    const { checkSamples } = await import("./samples.mjs");
    try {
      await checkSamples(p);
    } catch (error) {
      console.error("Sample regression", p.viewportSize(), {
        attempted,
        errors,
      });
      throw error;
    }
    assert.equal(attempted, 0);
    assert.deepEqual(errors, []);
    return;
  }
  if (mockLive) {
    const { checkMockLive } = await import("./mock-live.mjs");
    await checkMockLive(p);
    await p.locator(".project summary").click();
    const saved = p.waitForEvent("download");
    await btn("Save project").click();
    const path = await (await saved).path();
    const original = JSON.parse(await readFile(path, "utf8"));
    const { populated } = await import("./test-adapter.mjs");
    const snapshot = populated(original);
    assert.equal(snapshot.brief.mode, "live_gemini");
    assert.equal(snapshot.brief.confirmed_answers.length, 2);
    offline = true;
    await p.reload({ waitUntil: "domcontentloaded" });
    await see("Cannot connect");
    await p.locator(".project summary").click();
    await p.locator("input[type=file]").setInputFiles({
      name: "mock.briefready.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(snapshot)),
    });
    await see("Project opened");
    await p.getByRole("button", { name: "Requirements", exact: true }).click();
    await see("Gemini suggestion");
    await btn("Final brief").first().click();
    await p
      .locator("article .criterion")
      .filter({ hasText: "2 seconds" })
      .waitFor();
    const { checkHistory } = await import("./history.mjs");
    await btn("Quality cockpit").click();
    await btn("Model differences").click();
    assert.equal(
      await p.locator(".q-item").count(),
      snapshot.brief.requirements.filter(
        (r) => r.gemini_suggested_category !== r.ml_prediction.predicted_label,
      ).length,
    );
    await checkHistory(p, snapshot, original);
    assert.equal(attempted, 7);
    assert.equal(posts, 7);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Mocked 503, timeout and quota messages, recovery, 1 successful analysis and 3 clarification submissions",
    );
    return;
  }
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => window.scrollTo(0, 0));
  const capture = async (name) => {
    if (!process.argv.includes("--screenshots")) return;
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() => window.scrollTo(0, 0));
    await sleep(300);
    await p.screenshot({
      path: "screenshots/" + name + ".png",
      fullPage: true,
    });
  };
  assert.equal(await p.evaluate(() => window.devicePixelRatio), 1);
  if (process.argv.includes("--experience")) {
    const { checkExperience } = await import("./experience.mjs");
    await checkExperience(p);
    assert.equal(attempted, 1);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes("--report")) {
    const { checkReport } = await import("./report.mjs");
    await checkReport(p, capture);
    assert.equal(attempted, process.argv.includes("--library") ? 0 : 1);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes("--cases")) {
    const { checkCases } = await import("./cases.mjs");
    await checkCases(p, capture);
    assert.equal(attempted, 1);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes("--impact")) {
    const { checkAnalyzer } = await import("./impact.mjs");
    await checkAnalyzer(p, capture);
    assert.equal(attempted, 1);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes("--map")) {
    const { checkMap } = await import("./map.mjs");
    await checkMap(p, capture);
    assert.equal(attempted, 2);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.argv.includes("--criteria")) {
    const { checkStudio } = await import("./studio.mjs");
    await checkStudio(p, capture);
    assert.equal(attempted, 3);
    assert.deepEqual(errors, []);
    return;
  }
  await btn("Quality cockpit").press("Enter");
  await see("No requirements yet");
  await btn("Go to workspace").click();
  if (
    !process.argv.includes("--cockpit") &&
    !process.argv.includes("--guidance")
  ) {
    if (!process.argv.includes("--classifier")) {
      const { checkDiscovery } = await import("./discovery.mjs");
      if (!process.argv.includes("--documents"))
        await checkDiscovery(p, () => attempted, capture);
      assert.deepEqual(errors, []);
      if (process.argv.includes("--discovery")) return;
      const { checkDocuments } = await import("./documents.mjs");
      await checkDocuments(p, () => attempted, capture);
      assert.deepEqual(errors, []);
      if (process.argv.includes("--documents")) return;
    }
    const { checkClassifier } = await import("./classifier.mjs");
    await checkClassifier(p, capture);
    assert.deepEqual(errors, []);
    if (process.argv.includes("--classifier")) return;
  }
  await capture("workspace");
  await btn("Project history").click();
  await see("No changes yet");
  await btn("Workspace").click();
  assert(
    await p
      .locator("option[value=live]")
      .evaluate((o) => o.disabled && o.matches(":disabled")),
  );
  await btn("Workspace").focus();
  await p.keyboard.press("Tab");
  assert(
    await btn("Quality cockpit").evaluate((b) => b === document.activeElement),
  );
  await p.getByRole("button", { name: "Browse Examples" }).click();
  await btn("Campus library").click();
  await btn("Analyze Requirements").click();
  await see("5 extracted");
  if (process.argv.includes("--guidance")) {
    await btn("Clarifications").first().click();
    const { checkGuidance } = await import("./guidance.mjs");
    const start = attempted;
    await checkGuidance(p, capture);
    assert.equal(attempted, start);
    assert.deepEqual(errors, []);
    return;
  }
  const startPosts = attempted;
  const { checkCockpit } = await import("./cockpit.mjs");
  await checkCockpit(p, capture);
  assert.equal(attempted, startPosts);
  assert.deepEqual(errors, []);
  if (process.argv.includes("--cockpit")) return;
  await p.locator(".rows button").nth(2).click();
  await capture("requirements");
  assert.equal(
    await btn("Export brief").evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    ),
    "rgb(191, 234, 100)",
  );
  await p.getByLabel("Answer Q-001").fill("Initial target");
  await btn("Save answer").click();
  await see("1 answer saved");
  await btn("Workspace").click();
  await btn("Analyze Requirements").click();
  await btn("Continue").click();
  await see("5 extracted");
  await p.locator(".rows button").nth(2).click();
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
  await btn("Corrected (").click();
  await p.getByLabel("Filter category").press("Enter");
  await p.locator(".category button").filter({ hasText: "Usability" }).click();
  assert.equal(await p.locator(".rows button").count(), 1);
  await btn("Mark reviewed").click();
  await btn("Approve requirement").click();
  await see("1 reviewed");
  await btn("Reset").click();
  assert.equal(await p.locator(".rows button").count(), 5);
  await p.locator(".rows button").first().click();
  await btn("Approve requirement").click();
  await see("2 reviewed");
  await btn("Quality cockpit").click();
  await p
    .locator(".q-grid")
    .getByRole("button", { name: /Approved/ })
    .click();
  assert.equal(await p.locator(".q-item").count(), 2);
  await btn("Requirements").first().click();
  await btn("Clarifications").first().click();
  const { checkGuidance } = await import("./guidance.mjs");
  const earlier = attempted;
  await checkGuidance(p, capture, "REQ-008");
  assert.equal(attempted, earlier);
  await btn("Submit answers").click();
  await see("1 answer saved");
  await see("1 open");
  await capture("clarifications");
  await btn("Revise answer").click();
  await p.locator(".question textarea").first().fill("Under one second");
  await btn("Submit answers").click();
  await see("Saved answer · Under one second");
  const answerStatus = p.getByRole("combobox", { name: "Answer status" });
  await answerStatus.selectOption("answered");
  assert.equal(await p.locator(".question").count(), 1);
  await p.getByText("Answer history", { exact: true }).click();
  await see("Answer 1 · Under two seconds");
  await see("Answer 2 · Under one second");
  await answerStatus.selectOption("later");
  assert.equal(await p.locator(".question").count(), 1);
  await btn("Answer now").waitFor();
  await answerStatus.selectOption("");
  await btn("Final brief").first().click();
  await p.locator("article").waitFor();
  await see("Confirmed answer · Q-001 · Under one second");
  await capture("final-brief");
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
      assert(contents.includes(value), fmt + " missing " + value);
    if (fmt === "JSON") {
      const data = JSON.parse(contents);
      assert.equal(data.brief.unresolved_questions_count, 1);
      assert.equal(data.brief.user_corrections.length, 1);
      assert.deepEqual(data.sessionApprovals, ["REQ-001"]);
      assert.deepEqual(
        data.requirementRecords.find((r) => r.id === "REQ-003").links[0]
          .history,
        ["Under two seconds", "Under one second"],
      );
    }
  }
  await p.emulateMedia({ media: "print" });
  assert(await p.locator("nav").isHidden());
  assert((await p.pdf()).length > 1000);
  await p.emulateMedia({ media: "screen" });
  assert.equal(posts, before);
  const { checkProjects } = await import("./projects.mjs");
  await checkProjects(p);
  assert.equal(posts, before);
  await btn("Model lab").click();
  await see("60.68%");
  await see("36.25%");
  assert.equal(await p.locator(".matrix").first().locator("td").count(), 144);
  await capture("model-lab");
  for (const width of [820, 390]) {
    await p.setViewportSize({ width, height: 844 });
    for (const page of [
      "Workspace",
      "Requirements",
      "Clarifications",
      "Final brief",
      "Model lab",
      "Project history",
      "Classifier",
      "Quality cockpit",
      "Acceptance criteria",
      "Requirement map",
      "Impact analyzer",
      "Test Case Studio",
      "Traceability matrix",
    ]) {
      await btn("Toggle navigation").click();
      await p.locator("nav .links").getByRole("button", { name: page }).click();
      await sleep(250);
      await capture(width + "-" + page.replace(" ", "-"));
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
}
try {
  await checkBrowser();
} finally {
  await browser?.close();
  await server?.close();
  backend.stdin.end();
  await stopped;
}
assert.equal(backend.exitCode, 0, "API shutdown");
