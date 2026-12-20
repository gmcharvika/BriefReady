import assert from "node:assert/strict";

export async function checkTrace(
  api,
  { project, changed, analyze, first, request, next, read },
) {
  const {
    accept,
    decide,
    restore,
    serialize,
    traceIndex,
    previewImpact,
    coverage,
    createEntity,
    reviewEntity,
    editEntity,
    recordTestResult,
  } = api;
  const legacy = {
    ...changed,
    schemaVersion: 2,
    history: changed.history.map(({ change, intake, ...event }) => event),
  };
  delete legacy.report;
  delete legacy.dismissals;
  delete legacy.document;
  delete legacy.discovery;
  const migrated = await read(JSON.stringify(legacy));
  assert.deepEqual(migrated, {
    ...changed,
    history: changed.history.map((e) => ({ ...e, intake: null })),
  });
  assert.deepEqual(await read(JSON.stringify(legacy)), migrated);
  await assert.rejects(read(JSON.stringify({ ...changed, schemaVersion: 2 })));
  const [a, b, c] = project.identities.map(({ uuid }) => ({
    uuid,
    versionId: project.headRevisionId,
  }));
  let p = project;
  const current = (ref, at = p) => traceIndex(at).entities.get(ref.uuid);
  const create = (requirements, content, origin = "user") => {
    p = createEntity(p, { requirements, content, origin }, "Create record");
    return { uuid: p.history.at(-1).change.uuid, versionId: p.headRevisionId };
  };
  const approve = (ref) => {
    p = reviewEntity(
      p,
      { ...ref, state: "approved" },
      "Checked against evidence",
    );
    return ref;
  };
  const edge = (a, b, relation = "depends-on") =>
    create([a, b], {
      kind: "relationship",
      relation,
      rationale: "Integration",
    });
  const advice = (at) =>
    api.guidance({
      ...at,
      brief: {
        ...at.brief,
        clarification_questions: [
          {
            ...at.brief.clarification_questions[0],
            related_requirement_ids: [at.identities[0].apiId],
            related_gap_ids: [],
          },
        ],
      },
    })[0];
  const dep = edge(b, a);
  assert.equal(advice(p).downstream.length, 0);
  assert.equal(previewImpact(p, a.uuid).paths.size, 1);
  approve(dep);
  assert.equal(advice(p).downstream.length, 1);
  assert.equal(advice(p).priority, "Medium");
  assert.equal(previewImpact(p, b.uuid).paths.size, 1);
  const refinement = approve(edge(c, b, "refines"));
  approve(edge(a, c));
  assert.equal(advice(p).downstream.length, 2);
  assert.equal(advice(p).priority, "High");
  const preview = previewImpact(p, a.uuid);
  assert.equal(preview.paths.size, 3);
  assert.deepEqual(preview.paths.get(c.uuid), {
    ...c,
    from: b.uuid,
    via: refinement,
  });
  assert.equal(p.headRevisionId, preview.head);
  assert.throws(() => edge(a, a));
  assert.throws(() => edge(b, a));
  approve(edge(c, a, "conflicts-with"));
  assert.match(advice(p).why, /approved link identifies a conflict/);
  assert.throws(() => edge(a, c, "conflicts-with"));
  assert.equal(previewImpact(p, a.uuid).paths.get(c.uuid).from, a.uuid);
  assert.equal(previewImpact(p, c.uuid).paths.get(a.uuid).from, c.uuid);
  assert.throws(() => previewImpact(p, crypto.randomUUID()));
  assert.throws(() => previewImpact(p, a.uuid, crypto.randomUUID()));
  const criterion = {
    kind: "criterion",
    answerIds: [],
    condition: "Search submitted",
    expected: "Results returned",
    threshold: "2",
    units: "s",
  };
  for (const i of p.identities) p = decide(p, i.apiId, "approved");
  const ac = create([a, b], criterion, "suggestion");
  assert.equal(current(ac).review, "pending");
  assert.equal(coverage(p)[0].criteria.length, 0);
  assert(p.identities.every((i) => i.review === "approved"));
  const testData = {
    kind: "test",
    given: "Enrolled",
    when: "Search",
    then: "Results in 2 s",
    criteria: [ac],
  };
  const second = approve(create([a], criterion, "import"));
  const test = create([b], testData);
  assert.throws(() => approve(test));
  assert.throws(() => create([c], testData));
  assert.throws(() => create([a], { ...testData, criteria: [ac, ac] }));
  assert.throws(() => create([a, a], criterion));
  assert.throws(() => create([a], { ...criterion, expected: " " }));
  assert.throws(
    () => create([a], { ...criterion, condition: "Bearer " + "z".repeat(20) }),
    /credential/,
  );
  for (const i of p.identities) p = decide(p, i.apiId, "approved");
  approve(ac);
  assert(p.identities.every((i) => i.review === "pending"));
  assert.equal(p.history.at(-1).decisions.length, 3);
  const invalid = structuredClone(p);
  invalid.history.at(-1).decisions.pop();
  invalid.identities.at(-1).review = "approved";
  await assert.rejects(read(JSON.stringify(invalid)));
  approve(test);

  assert.deepEqual(
    coverage(p).map((x) => x.covered),
    [false, true, false],
  );
  const shared = approve(
    create([a, b], { ...testData, criteria: [ac, second] }),
  );
  const outcome = {
    ...shared,
    outcome: "failed",
    evidence: "Measured 3 seconds",
  };
  p = recordTestResult(p, outcome);
  assert.deepEqual(current(shared).result, outcome);
  assert.throws(() => recordTestResult(p, { ...outcome, ...ac }));
  assert.deepEqual(
    coverage(p).map((x) => x.covered),
    [true, true, false],
  );
  const baseline = p.headRevisionId;
  const proposal = {
    kind: "impact",
    operation: "preview",
    baseline,
    proposed: "Change response target",
    rationale: "New service level",
  };
  const impact = approve(create([a], proposal));
  assert.throws(() => create([a], proposal));
  assert.deepEqual(p.brief, project.brief);
  assert.deepEqual(await read(serialize(p)), p);
  assert(Object.isFrozen(p.history.at(-1).change));
  const complete = p;
  const update = {
    uuid: ac.uuid,
    previous: ac.versionId,
    requirements: [a],
    origin: "user",
    content: { ...criterion, threshold: "1" },
  };
  p = editEntity(p, update, "Tighten threshold and relink");
  assert.throws(() => editEntity(p, update, "Stale edit"));
  assert.throws(() => approve(ac));
  assert.equal(current(ac).review, "pending");
  assert.equal(current(ac).origin, "user");
  assert.equal(current(ac).requirements.length, 1);
  for (const ref of [test, shared, impact]) {
    assert(current(ref).stale);
    assert.throws(() => approve(ref));
  }
  assert(!coverage(p).some((r) => r.covered));
  assert.deepEqual(coverage(p, baseline), coverage(complete));
  assert.deepEqual(await read(serialize(p)), p);
  const revoked = reviewEntity(
    complete,
    { ...ac, state: "rejected" },
    "Wrong target",
  );
  assert(current(shared, revoked).stale);
  assert(!coverage(revoked).some((r) => r.covered));
  for (const mutate of [
    (e) => (e.change.requirements[0].versionId = e.id),
    (e) => (e.change.previous = e.id),
    (e) => (e.change.origin = "approved"),
    (e) => (e.change.approved = true),
    (e) => (e.change.uuid = a.uuid),
    (e) => (e.change.requirements[0].uuid = crypto.randomUUID()),
    (e) => (e.source = "review"),
    (e) => (e.change.content.kind = "test"),
  ]) {
    const bad = structuredClone(p);
    mutate(bad.history.at(-1));
    await assert.rejects(read(JSON.stringify(bad)));
  }
  console.log(
    "PASS: v2 migration, typed cycles, proposal baselines, review invalidation, execution, coverage and corrupt links",
  );
  p = complete;
  for (const i of p.identities) p = decide(p, i.apiId, "approved");
  const revised = accept(p, p, request, next);
  assert(revised.identities.every((i) => i.review === "pending"));
  assert(!coverage(revised).some((r) => r.covered));
  for (const ref of [dep, ac, shared, impact])
    assert(current(ref, revised).stale);
  assert.equal(previewImpact(revised, a.uuid, baseline).paths.size, 3);
  assert.throws(() => recordTestResult(revised, outcome));
  assert.throws(() =>
    createEntity(
      revised,
      { requirements: [a], content: criterion, origin: "user" },
      "Stale pin",
    ),
  );
  p = revised;
  const updated = {
    uuid: a.uuid,
    versionId: traceIndex(p).requirements.get(a.uuid),
  };
  const fresh = approve(create([updated], criterion));
  p = decide(p, p.identities[0].apiId, "approved");
  const restored = restore(p, a.versionId, a.uuid);
  assert.equal(restored.identities[0].review, "pending");
  assert.equal(advice(restored).downstream.length, 0);
  assert(current(fresh, restored).stale && current(ac, restored).stale);
  assert.deepEqual(await read(serialize(restored)), restored);
  const forged = structuredClone(restored);
  forged.history.at(-1).restoredFrom = revised.headRevisionId;
  await assert.rejects(read(JSON.stringify(forged)));
  const replaced = accept(complete, complete, analyze, first);
  assert([...traceIndex(replaced).entities.values()].every((e) => e.stale));
  assert.throws(() => previewImpact(replaced, a.uuid));
  assert.throws(() => restore(replaced, a.versionId, a.uuid));
  assert.deepEqual(await read(serialize(replaced)), replaced);
  assert.deepEqual(coverage(replaced, baseline), coverage(complete));
  const replacement = {
    uuid: replaced.identities[0].uuid,
    versionId: replaced.headRevisionId,
  };
  assert.throws(() =>
    editEntity(
      replaced,
      { ...update, requirements: [replacement] },
      "Revive archived identity",
    ),
  );

  // Isolate one revision without a dependency edge. A test linked only to B
  // still depends on A via its shared criterion. An unrelated test stays valid.
  p = project;
  const multi = approve(create([a, b], criterion));
  const independent = approve(create([c], criterion));
  const isolated = approve(
    create([c], { ...testData, criteria: [independent] }),
  );
  const branch = approve(create([b], { ...testData, criteria: [multi] }));
  for (const i of p.identities) p = decide(p, i.apiId, "approved");
  const before = serialize(p);
  const plan = previewImpact(p, a.uuid);
  assert.deepEqual(plan.reopen, [a]);
  assert.deepEqual(
    plan.affected.map((e) => e.uuid),
    [multi.uuid, branch.uuid],
  );
  assert.equal(serialize(p), before);
  const single = structuredClone(first);
  single.requirements[0].text += " Revised.";
  const singleRequest = { ...request, answers: [], corrections: [] };
  const resulting = accept(p, p, singleRequest, single);
  assert.deepEqual(
    resulting.identities.map((i) => i.review),
    ["pending", "approved", "approved"],
  );
  assert(current(branch, resulting).stale);
  assert(!current(isolated, resulting).stale);
  assert(coverage(resulting)[2].covered);
  assert.equal(
    coverage(resulting)[2].source,
    first.requirements[2].source_excerpt,
  );
  assert.throws(() =>
    reviewEntity(resulting, { ...branch, state: "reviewed" }, "Outdated test"),
  );
  p = resulting;
  const repin = { uuid: a.uuid, versionId: p.headRevisionId };
  p = editEntity(
    p,
    {
      ...update,
      uuid: multi.uuid,
      previous: multi.versionId,
      requirements: [repin, b],
    },
    "Revalidate after revision",
  );
  const refreshed = approve({ uuid: multi.uuid, versionId: p.headRevisionId });
  p = editEntity(
    p,
    {
      uuid: branch.uuid,
      previous: branch.versionId,
      origin: "user",
      requirements: [b],
      content: { ...testData, criteria: [refreshed] },
    },
    "Update criterion link",
  );
  approve({ uuid: branch.uuid, versionId: p.headRevisionId });
  assert(coverage(p)[1].covered);
  assert.deepEqual(await read(serialize(p)), p);
  console.log(
    "PASS: preview parity, shared criterion, isolated approvals, stale repair and source coverage",
  );
  console.log(
    "PASS: pinned history after reorder, clarification, restore and replacement analysis",
  );
  return complete;
}
