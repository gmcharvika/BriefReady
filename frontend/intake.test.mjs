import assert from "node:assert/strict";

export async function checkIntake(
  api,
  { populated, read, first, analyze, draft },
) {
  const {
    serialize,
    startDiscovery,
    describe,
    suggestions,
    needsReview,
    steps,
    accept,
  } = api;
  const legacy = structuredClone(populated);
  legacy.schemaVersion = 3;
  delete legacy.report;
  delete legacy.dismissals;
  delete legacy.document;
  delete legacy.discovery;
  for (const event of legacy.history) {
    delete event.intake;
    if (event.change?.content?.kind === "impact")
      delete event.change.content.operation;
    if (event.change?.content?.kind === "criterion")
      delete event.change.content.answerIds;
  }
  const migrated = await read(JSON.stringify(legacy));
  assert.deepEqual(migrated, {
    ...populated,
    history: populated.history.map((e) => ({ ...e, intake: null })),
  });
  assert.deepEqual(await read(serialize(migrated)), migrated);
  assert.deepEqual(api.coverage(migrated), api.coverage(populated));
  const d = startDiscovery();
  assert.equal(describe(d.answers), "");
  assert(!suggestions("features", d.answers).includes("Book appointments"));
  d.answers.kind.selected = ["Booking service"];
  assert(suggestions("features", d.answers).includes("Book appointments"));
  assert(!describe(d.answers).includes("appointments"));
  d.answers.features.selected = ["Check availability", "Reschedule visits"];
  d.answers.kind.selected = ["Team workspace"];
  assert(suggestions("features", d.answers).includes("Reschedule visits"));
  d.answers.constraints.custom = "  Run locally.  ";
  const generated = describe(d.answers);
  assert.equal(
    generated,
    "Project type — Team workspace.\nCore features — Check availability, Reschedule visits.\nConstraints — Run locally.",
  );
  d.edit = { generated, text: first.original_description };
  const guided = { ...draft, discovery: d };
  assert.throws(() => accept(guided, guided, analyze, first));
  d.step = steps.length;
  d.answers.constraints.custom = "Different";
  assert(needsReview(d));
  assert.throws(() => accept(guided, guided, analyze, first));
  d.answers.constraints.custom = "Run locally.";
  const saved = accept(guided, guided, analyze, first);
  d.answers.features.selected = [];
  assert.equal(saved.history[0].intake.answers.features.selected.length, 2);
  assert(Object.isFrozen(saved.history[0].intake.answers));
  assert.deepEqual(await read(serialize(saved)), saved);
  const direct = { ...saved, discovery: { ...d, active: false } };
  const next = accept(direct, direct, analyze, first);
  assert.deepEqual(next.history.at(-1).intake, {
    method: "direct",
    description: first.original_description,
    answers: null,
  });
  assert.deepEqual(next.history[0], saved.history[0]);
  for (const corrupt of [
    (p) => (p.discovery.step = -1),
    (p) => (p.discovery.step = steps.length + 1),
    (p) => (p.discovery.answers.users.selected = ["Invented"]),
    (p) => (p.discovery.answers.users.selected = ["Staff", "Staff"]),
    (p) =>
      (p.discovery.answers.kind.selected = ["Online shop", "Booking service"]),
    (p) => (p.discovery.answers.design.custom = "a".repeat(601)),
    (p) => (p.discovery.answers.unknown = {}),
    (p) => (p.discovery.edit.text = "Bearer " + "z".repeat(20)),
    (p) => (p.history[0].intake.method = "direct"),
    (p) => (p.history[0].intake.answers.kind.selected = ["Invalid"]),
    (p) => (p.history.at(-1).intake.description = "Another description"),
    (p) => (p.schemaVersion = 3),
  ]) {
    const bad = structuredClone(next);
    corrupt(bad);
    await assert.rejects(read(JSON.stringify(bad)));
    assert.throws(() => serialize(bad));
  }
  const large = startDiscovery();
  for (const [key, a] of Object.entries(large.answers)) {
    a.custom = "X".repeat(600);
    a.selected = suggestions(key, large.answers).slice(
      0,
      key === "kind" ? 1 : 6,
    );
  }
  assert(describe(large.answers).length < 12000);
  console.log(
    "PASS: populated v3 migration, deterministic discovery, edit guard, immutable intake, limits, invalid drafts and provenance",
  );
  return { ...populated, discovery: d };
}
