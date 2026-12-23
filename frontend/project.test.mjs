// Compile the same browser adapter in memory. All examples use the local model.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { adapter } from "./test-adapter.mjs";
import { fileURLToPath } from "node:url";

// Keep failures readable when the adapter runs from an in-memory module URL.
process.on("uncaughtException", (error) => {
  console.error(
    error.stack.replace(/data:text\/javascript;base64,[\w+/=]+/g, "adapter"),
  );
  process.exitCode = 1;
});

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
const {
  emptyProject,
  accept,
  decide,
  restore,
  serialize,
  openFile,
  setDemoCode,
  fileLimit,
} = adapter;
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
(await import("./experience.test.mjs")).checkExperience(project);
await (await import("./report.test.mjs")).checkReport(project, read);
await (await import("./cases.test.mjs")).checkCases(project, read);
await (await import("./impact.test.mjs")).checkImpact(project, read);
assert.equal(project.identities[0].displayId, "REQ-001");
assert.throws(() => accept({ ...project }, project, request, next), /changed/);
const q = request.answers[0].question_id;
const pending = decide(project, first.requirements[0].id, "approved");
pending.notes[q] = "Within 2 seconds.";
pending.corrections[first.requirements[0].id] = {
  code: "F",
  reason: "Reviewed",
};
assert.equal(pending.identities[0].review, "approved");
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
{
  // Only mutate in-memory copies. Include a saved project with linked evidence.
  const library = await readFile(
    new URL("../examples/library.briefready.json", import.meta.url),
    "utf8",
  );
  const original = await read(library);
  assert.deepEqual(original, JSON.parse(library));
  const placeholder = "Within \u27e6time and unit\u27e7.";
  const incompleteFile = library.replaceAll("Within 2 seconds.", placeholder);
  const repaired = await read(incompleteFile);
  assert.deepEqual(
    repaired.history.slice(0, -1),
    JSON.parse(incompleteFile).history,
  );
  assert.equal(repaired.notes["Q-001"], placeholder);
  assert.equal(repaired.brief.clarification_questions[0].status, "open");
  assert.equal(repaired.brief.clarification_questions[0].user_answer, null);
  assert.equal(repaired.brief.unresolved_questions_count, 2);
  assert.equal(repaired.brief.summary.open_questions_count, 2);
  assert.equal(repaired.brief.summary.answered_questions_count, 0);
  assert.deepEqual(repaired.brief.confirmed_answers, []);
  assert(repaired.brief.gaps.some((g) => g.id === "GAP-001"));
  assert.equal(
    repaired.identities.find((i) => i.apiId === "REQ-003").review,
    "pending",
  );
  assert.deepEqual(await read(serialize(repaired)), repaired);
  const output = adapter.report(repaired);
  assert.match(output.snapshot.cover.join(" "), /2 unresolved questions/);
  for (const content of [
    JSON.stringify(output.json),
    adapter.markdown(output.snapshot),
    adapter.reportCSV(output.snapshot),
  ])
    assert(!content.includes(placeholder));
  const existing = JSON.parse(incompleteFile);
  existing.notes["Q-001"] = "Existing draft";
  assert.equal(
    (await read(JSON.stringify(existing))).notes["Q-001"],
    "Existing draft",
  );
  // An incomplete earlier submission must not displace a valid latest decision.
  const mixed = JSON.parse(library);
  const stale = { question_id: "Q-001", answer: placeholder };
  mixed.brief.confirmed_answers.unshift(stale);
  mixed.history.find((e) => e.answers.length).answers.unshift(stale);
  const valid = await read(JSON.stringify(mixed));
  assert.deepEqual(valid.brief, original.brief);
  assert.deepEqual(valid.history, mixed.history);
  assert.deepEqual(valid.identities, original.identities);
  assert.deepEqual(await read(serialize(valid)), valid);
  const legacy = JSON.parse(incompleteFile);
  for (const key of [
    "history",
    "headRevisionId",
    "report",
    "document",
    "discovery",
    "dismissals",
  ])
    delete legacy[key];
  legacy.schemaVersion = 1;
  const migrated = await read(JSON.stringify(legacy));
  assert.equal(migrated.history[0].answers[0].answer, placeholder);
  assert.equal(migrated.brief.confirmed_answers.length, 0);
  assert.deepEqual(await read(serialize(migrated)), migrated);
  const historical = repaired.history.find((e) => e.answers.length);
  const linked = repaired.identities.find((i) => i.apiId === "REQ-003");
  const replay = restore(repaired, historical.id, linked.uuid);
  assert.equal(replay.brief.confirmed_answers.length, 0);
  assert.equal(replay.brief.unresolved_questions_count, 2);
  assert.deepEqual(await read(serialize(replay)), replay);
  for (const marker of ["\u27e6", "\u27e7"]) {
    const copy = await read(
      serialize(changed).replaceAll("Within 2 seconds.", marker),
    );
    assert.equal(copy.notes[q], marker);
    assert.equal(copy.brief.confirmed_answers.length, 0);
    const completed = accept(copy, copy, request, next);
    assert.deepEqual(completed.brief.confirmed_answers, request.answers);
    assert.deepEqual(await read(serialize(completed)), completed);
  }
  console.log(
    "PASS: incomplete imports, unchanged originals, revisions, drafts, counts, gaps, exports, restore and correction",
  );
}
assert.equal(project.history.length, 1);
assert.equal(pending.history.length, 2);
assert.equal(changed.history.length, 3);
assert.equal(pending.history[1].decisions[0].versionId, project.headRevisionId);
assert.equal(decide(pending, first.requirements[0].id, "approved"), pending);
assert.equal(changed.history[1].decisions[0].state, "approved");
assert.equal(changed.history[2].answers[0].answer, "Within 2 seconds.");
assert.throws(
  () => (changed.history[0].versions[0].requirement.text = "rewrite"),
);
const frozen = serialize(changed);
const firstId = project.identities[0].uuid;
const restored = restore(changed, project.headRevisionId, firstId);
const { checkGraph } = await import("./graph.test.mjs");
await checkGraph(project, read);
const { checkCriteria } = await import("./criteria.test.mjs");
await checkCriteria({ project, changed, read });
const { checkAdvice } = await import("./guidance.test.mjs");
await checkAdvice(project, changed, read);
const { checkQuality } = await import("./quality.test.mjs");
await checkQuality({ project, changed, pending, restored, read });
assert.equal(serialize(changed), frozen);
assert.deepEqual(restored.history.slice(0, -1), changed.history);
assert.equal(restored.history.at(-1).source, "restore");
assert.equal(restored.history.at(-1).parentId, changed.headRevisionId);
assert.equal(restored.identities[0].review, "pending");
assert.equal(restored.brief.user_corrections.length, 0);
assert.deepEqual(restored.initial, project.initial);
assert.deepEqual(await read(serialize(restored)), restored);
assert.throws(
  () => restore(restored, project.headRevisionId, firstId),
  /already matches/,
);
const questionId = first.clarification_questions[0].related_requirement_ids[0];
const answeredItem = changed.identities.find((i) => i.apiId === questionId);
const approvedAnswer = decide(changed, questionId, "approved");
const reopened = restore(
  approvedAnswer,
  project.headRevisionId,
  answeredItem.uuid,
);
assert.equal(reopened.brief.clarification_questions[0].status, "open");
assert.equal(
  reopened.identities.find((i) => i.uuid === answeredItem.uuid).review,
  "pending",
);
assert.equal(reopened.history[2].answers[0].answer, "Within 2 seconds.");
assert.deepEqual(await read(serialize(reopened)), reopened);
const revised = restore(reopened, changed.headRevisionId, answeredItem.uuid);
assert.equal(
  revised.brief.clarification_questions[0].user_answer,
  "Within 2 seconds.",
);
assert.deepEqual(await read(serialize(revised)), revised);
// A shared answer can change without changing the text or the classifier.
const shared = structuredClone(first);
const linked = first.requirements.slice(0, 2).map((r) => r.id);
shared.clarification_questions[0].related_requirement_ids = linked;
const initialShared = accept(draft, draft, analyze, shared);
const approveAll = (p) =>
  p.identities.reduce((value, i) => decide(value, i.apiId, "approved"), p);
const allApproved = approveAll(initialShared);
const answerOnly = structuredClone(shared);
answerOnly.confirmed_answers = request.answers;
answerOnly.clarification_questions[0].status = "answered";
answerOnly.clarification_questions[0].user_answer = request.answers[0].answer;
answerOnly.summary.open_questions_count--;
answerOnly.summary.answered_questions_count++;
answerOnly.unresolved_questions_count--;
const submitted = accept(
  allApproved,
  allApproved,
  { ...request, corrections: [] },
  answerOnly,
);
assert.deepEqual(
  submitted.identities.map((i) => i.review),
  ["pending", "pending", "approved"],
);
const restoredShared = restore(
  approveAll(submitted),
  initialShared.headRevisionId,
  initialShared.identities[0].uuid,
);
assert.deepEqual(
  restoredShared.identities.map((i) => i.review),
  ["pending", "pending", "approved"],
);
assert.equal(restoredShared.history.at(-1).versions.length, 2);
assert.deepEqual(await read(serialize(restoredShared)), restoredShared);
const generalBrief = structuredClone(first);
generalBrief.clarification_questions[0].related_requirement_ids = [];
const generalProject = accept(draft, draft, analyze, generalBrief);
assert.equal(generalProject.history[0].generalQuestions.length, 1);
assert.equal(
  accept(generalProject, generalProject, analyze, generalBrief).history.length,
  2,
);
const wordItem = changed.identities.find(
  (i) => i.apiId === next.requirements[0].id,
);
const oldText = restore(changed, project.headRevisionId, wordItem.uuid);
assert(!oldText.brief.requirements[0].text.endsWith(" Updated."));
assert.equal(
  oldText.brief.requirements[0].source_excerpt,
  next.requirements[0].source_excerpt,
);
const legacy = structuredClone(approvedAnswer);
delete legacy.dismissals;
delete legacy.document;
delete legacy.discovery;
delete legacy.history;
delete legacy.headRevisionId;
legacy.schemaVersion = 1;
delete legacy.report;
const migrated = await read(JSON.stringify(legacy));
assert.equal(migrated.schemaVersion, 9);
assert.equal(migrated.history.length, 1);
assert.equal(migrated.history[0].source, "import");
assert.equal(migrated.history[0].at, null);
for (const key of Object.keys(legacy).filter((k) => k !== "schemaVersion"))
  assert.deepEqual(migrated[key], legacy[key]);
assert.deepEqual(await read(serialize(migrated)), migrated);
await assert.rejects(read(JSON.stringify({ ...legacy, identities: [] })));
const unchanged = accept(
  changed,
  changed,
  { ...request, answers: [] },
  structuredClone(changed.brief),
);
assert.equal(unchanged.history.length, changed.history.length);
const nearLimit = structuredClone(legacy);
const sample = first.gaps[0];
const padding = { ...sample, id: "pad-0000", description: "p".repeat(1000) };
const count = Math.floor(
  (fileLimit - Buffer.byteLength(JSON.stringify(nearLimit))) /
    (Buffer.byteLength(JSON.stringify(padding)) + 1),
);
for (let i = 0; i < count; i++)
  nearLimit.resolvedGaps.push({
    ...padding,
    id: "pad-" + String(i).padStart(4, "0"),
  });
assert(Buffer.byteLength(JSON.stringify(nearLimit)) <= fileLimit);
await assert.rejects(read(JSON.stringify(nearLimit)), /4 MiB/);
const tooLarge = structuredClone(changed);
tooLarge.history[0].reason = "a".repeat(fileLimit);
assert.throws(() => serialize(tooLarge));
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
assert.deepEqual(replaced.history.slice(0, -1), changed.history);
assert.throws(() => restore(replaced, project.headRevisionId, firstId));
assert.deepEqual(await read(serialize(replaced)), replaced);
await assert.rejects(read("{"), /Cannot read/);
await assert.rejects(read(" ".repeat(fileLimit + 1)), /4 MiB/);
await assert.rejects(read(JSON.stringify({ brief: first })), /final brief/);
for (const corrupt of [
  (p) => (p.history[0].parentId = p.headRevisionId),
  (p) => (p.history[1].decisions[0].versionId = p.headRevisionId),
  (p) => (p.history[2].versions[0].requirement.source_excerpt = "changed"),
  (p) => (p.history[1].id = p.history[0].id),
  (p) => (p.headRevisionId = p.projectId),
  (p) => (p.history[2].decisions[0].state = "approved"),
  (p) => (p.history[0].at = "not-a-date"),
  (p) => (p.history[2].answers[0].answer = "Unrelated"),
  (p) => (p.schemaVersion = 10),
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
const { checkTrace } = await import("./trace.test.mjs");
const populated = await checkTrace(adapter, {
  project,
  changed,
  analyze,
  first,
  request,
  next,
  read,
});
const { checkIntake } = await import("./intake.test.mjs");
const withDiscovery = await checkIntake(adapter, {
  populated,
  read,
  first,
  analyze,
  draft,
});
const v4 = { ...structuredClone(withDiscovery), schemaVersion: 4 };
for (const e of v4.history)
  if (e.change?.content?.kind === "impact") delete e.change.content.operation;
for (const event of v4.history)
  if (event.change?.content?.kind === "criterion")
    delete event.change.content.answerIds;
delete v4.dismissals;
delete v4.report;
delete v4.document;
assert.deepEqual(await read(JSON.stringify(v4)), withDiscovery);
const source = {
  filename: "Library.pdf",
  format: "pdf",
  size: 4000,
  original: "Initial draft with source material.",
  pages: 3,
  blankPages: [2],
};
const documentProject = {
  ...withDiscovery,
  discovery: { ...withDiscovery.discovery, active: false },
  document: {
    active: true,
    preview: { source, text: first.original_description },
  },
};
assert.deepEqual(await read(serialize(documentProject)), documentProject);
const fromFile = accept(documentProject, documentProject, analyze, first);
const intake = fromFile.history.at(-1).intake;
assert.equal(intake.method, "document");
assert(Object.isFrozen(intake.source));
assert.deepEqual(intake.source, source);
assert.deepEqual(await read(serialize({ ...fromFile, document: null })), {
  ...fromFile,
  document: null,
});
const stalePreview = {
  ...documentProject,
  document: { active: true, preview: { source, text: "A different preview" } },
};
assert.throws(() => accept(stalePreview, stalePreview, analyze, first));
for (const mutate of [
  (p) => (p.document.preview.source.pages = 26),
  (p) => (p.document.preview.source.blankPages = [2, 2]),
  (p) => (p.document.preview.source.original = "X".repeat(20001)),
  (p) => (p.document.preview.source.original = "Bearer " + "x".repeat(20)),
  (p) => (p.document.preview.source.size = 3145729),
  (p) => (p.document.preview.source.filename = "../test.pdf"),
  (p) => (p.document.preview.source.format = "txt"),
  (p) => (p.document.preview.text = "a\0b"),
  (p) => (p.discovery.active = true),
  (p) => (p.history.at(-1).intake.source.filename = "fake.docx"),
  (p) => (p.history.at(-1).intake.source.bytes = "binary"),
  (p) => {
    p.schemaVersion = 4;
    delete p.dismissals;
    delete p.document;
  },
]) {
  const bad = structuredClone(fromFile);
  mutate(bad);
  await assert.rejects(read(JSON.stringify(bad)));
}
console.log(
  "PASS: v4 migration, original and edited text, stale preview, immutable provenance and invalid source rejection",
);
const pythonProject = execFileSync(
  python,
  [
    "-B",
    "-c",
    `
import sys
sys.path.insert(0,"scripts")
from test_offline import offline_guard
sys.addaudithook(offline_guard)
from project_schema import Project
p=Project.model_validate_json(sys.stdin.buffer.read(),strict=True)
sys.stdout.buffer.write(p.model_dump_json().encode("utf8"))
`,
  ],
  { cwd: root, input: serialize(fromFile), encoding: "utf8" },
);
assert.deepEqual(JSON.parse(pythonProject), fromFile);
console.log(
  "PASS: populated browser project round trips through strict Python schema",
);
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
