// Compile the same browser adapter in memory. All examples use the local model.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const python =
  process.platform === "win32"
    ? ".venv/Scripts/python.exe"
    : ".venv/bin/python";
const fixture = JSON.parse(
  execFileSync(
    python,
    [
      "-B",
      "-c",
      `
import sys,json
sys.path[:0]=['scripts','src']
from test_offline import offline_guard
sys.addaudithook(offline_guard)
from briefready.api.app import create_app
from briefready.config import Settings
from briefready.schemas import ClarifyRequest
app=create_app(Settings())
app.state.classifier.load()
engine=app.state.engine
text='Students search for courses. The search should be fast. Records must be secure.'
b=engine.analyze(text,'demo')
q=b.clarification_questions[0]
request=ClarifyRequest(brief_id=b.brief_id,project_description=text,mode='demo',
    requirements=b.requirements,gaps=b.gaps,clarification_questions=b.clarification_questions,
    answers=[dict(question_id=q.id,answer='Within 2 seconds.')],
    corrections=[dict(requirement_id=b.requirements[0].id,corrected_category='F',reason='Reviewed')])
print(json.dumps([b.model_dump(),request.model_dump(),engine.clarify(request).model_dump()]))
`,
    ],
    { cwd: root, encoding: "utf8" },
  ),
);
const bundle = await build({
  stdin: {
    contents:
      'export * from "./src/project"; export {setDemoCode} from "./src/api";',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  define: { "import.meta.env.PROD": "true" },
});
const { emptyProject, accept, serialize, openFile, setDemoCode, fileLimit } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(bundle.outputFiles[0].contents).toString("base64")
  );
const [first, request, next] = fixture;
const blank = emptyProject();
const read = (text) => openFile(new Blob([text]));
assert.deepEqual(await read(serialize(blank)), blank);
const draft = {
  ...blank,
  draft: { name: "Example", text: first.original_description, mode: "demo" },
};
const analyze = { project_description: draft.draft.text, mode: "demo" };
const project = accept(draft, draft, analyze, first);
assert.equal(project.identities[0].displayId, "REQ-001");
assert.throws(() => accept({ ...project }, project, request, next), /changed/);
const q = request.answers[0].question_id;
const pending = structuredClone(project);
pending.notes[q] = "Within 2 seconds.";
pending.corrections[first.requirements[0].id] = {
  code: "F",
  reason: "Reviewed",
};
pending.identities[0].review = "approved";
assert.deepEqual(await read(serialize(pending)), pending);
next.requirements.reverse();
next.requirements[0].text += " Updated.";
const changed = accept(pending, pending, request, next);
assert.deepEqual(
  changed.identities.map((i) => i.uuid),
  project.identities.map((i) => i.uuid),
);
assert.equal(changed.identities[0].review, "pending");
assert.deepEqual(changed.initial, first);
assert.deepEqual(changed.notes, {});
assert.deepEqual(changed.corrections, {});
assert.deepEqual(await read(serialize(changed)), changed);
assert.throws(() =>
  accept(pending, pending, request, { ...next, confirmed_answers: [] }),
);
assert.throws(() =>
  accept(pending, pending, request, { ...next, brief_id: "wrong" }),
);
assert.throws(() =>
  accept(pending, pending, request, { ...next, requirements: [] }),
);
const replaced = accept(changed, changed, analyze, first);
assert.equal(replaced.identities[0].displayId, "REQ-004");
assert.notEqual(replaced.identities[0].uuid, changed.identities[0].uuid);
await assert.rejects(read("{"), /Cannot read/);
await assert.rejects(read(" ".repeat(fileLimit + 1)), /4 MiB/);
await assert.rejects(read(JSON.stringify({ brief: first })), /final brief/);
for (const corrupt of [
  (p) => (p.schemaVersion = 2),
  (p) => (p.projectId = "bad"),
  (p) => (p.identities[0].uuid = p.identities[1].uuid),
  (p) => (p.identities[1].apiId = p.identities[0].apiId),
  (p) => (p.nextNumber = 1),
  (p) => (p.brief.requirements[0].id = p.brief.requirements[1].id),
  (p) =>
    (p.brief.clarification_questions[0].related_requirement_ids = ["unknown"]),
  (p) => (p.brief.clarification_questions[0].related_gap_ids = ["unknown"]),
  (p) => (p.brief.confirmed_answers[0].question_id = "unknown"),
  (p) => (p.notes.missing = "answer"),
  (p) => (p.brief.summary.total_requirements = 99),
  (p) => (p.brief.requirements[0].ml_prediction.predicted_label = "unknown"),
  (p) => (p.brief.requirements[0].source_excerpt = "unrelated"),
  (p) => (p.brief.diagnostics = {}),
  (p) => (p.apiKey = "placeholder"),
  (p) => (p.draft.token = "placeholder"),
]) {
  const bad = structuredClone(changed);
  corrupt(bad);
  await assert.rejects(read(JSON.stringify(bad)));
  assert.throws(() => serialize(bad));
}
setDemoCode("x".repeat(43));
assert(!serialize(changed).includes("x".repeat(43)));
assert.throws(
  () =>
    serialize({ ...blank, draft: { ...blank.draft, text: "x".repeat(43) } }),
  /credential/,
);
console.log(
  "PASS: project identity, adapters, round trips, drafts, history, stale responses, strict imports and credential exclusion",
);
