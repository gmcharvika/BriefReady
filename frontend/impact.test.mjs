import assert from "node:assert/strict";
import { adapter as api, populated } from "./test-adapter.mjs";
export async function checkImpact(project, read) {
  let p = populated(project);
  const [a, b, c] = api.graphData(p).nodes;
  const legacy = structuredClone(p);
  legacy.schemaVersion = 7;
  delete legacy.report;
  for (const e of legacy.history)
    if (e.change?.content) delete e.change.content.operation;
  assert.deepEqual(await read(JSON.stringify(legacy)), p);
  const latest = () => api.proposals(p).at(-1);
  const apply = (s = latest()) => api.applyProposal(p, s, p.headRevisionId);
  assert.throws(() => apply(), /Only/);
  const report = (n = b) => api.impactReport(p, n.uuid);
  assert.equal(report(a).paths.size, 1);
  function link(x, y) {
    p = api.createEntity(
      p,
      {
        origin: "suggestion",
        requirements: [x, y].map(({ uuid, versionId }) => ({
          uuid,
          versionId,
        })),
        content: {
          kind: "relationship",
          relation: "refines",
          rationale: "Detail",
        },
      },
      "Add link",
    );
    return {
      uuid: p.history.at(-1).change.uuid,
      versionId: p.headRevisionId,
      state: "approved",
    };
  }
  const edge = link(c, a);
  for (const n of [a, b, c]) p = api.decide(p, n.apiId, "approved");
  const before = api.serialize(p);
  assert.equal(report().paths.size, 2);
  assert.equal(report().evidence.length, 2);
  assert.equal(report().reopen.length, 2);
  assert.equal(api.serialize(p), before);
  const save = (old, operation = "wording") => {
    p = api.saveProposal(
      p,
      b.uuid,
      operation,
      "Students search within a minute.",
      "Needs timing",
      old,
    );
  };
  save(undefined, "deletion");
  assert.throws(() => apply(), /Only/);
  const deletion = latest();
  save(deletion);
  assert.throws(() => apply(deletion));
  const pending = latest();
  assert.throws(() => api.applyProposal(p, pending, project.headRevisionId));
  const applied = apply();
  assert.deepEqual(
    applied.identities.map((i) => i.review),
    ["pending", "pending", "approved"],
  );
  assert.deepEqual(
    applied.brief.requirements,
    p.brief.requirements.map((r) =>
      r.id === b.apiId ? { ...r, text: pending.content.proposed } : r,
    ),
  );
  assert.equal(applied.history.at(-1).versions.length, 1);
  assert.deepEqual(applied.history.slice(0, -1), p.history);
  assert.deepEqual(await read(api.serialize(applied)), applied);
  const restored = api.restore(applied, b.versionId, b.uuid);
  assert.equal(api.graphData(restored).byId.get(b.uuid).r.text, b.r.text);
  assert.equal(api.graphData(restored).byId.get(b.uuid).review, "pending");
  assert.deepEqual(restored.history.slice(0, -1), applied.history);
  assert.deepEqual(await read(api.serialize(restored)), restored);
  assert.throws(() =>
    api.applyProposal(restored, pending, restored.headRevisionId),
  );
  const forged = structuredClone(applied);
  forged.history.at(-1).versions[0].requirement.text = "Unreviewed text";
  forged.brief.requirements[1].text = "Unreviewed text";
  await assert.rejects(read(JSON.stringify(forged)));
  assert.throws(() =>
    api.applyProposal(applied, pending, applied.headRevisionId),
  );
  for (const { entity } of report().evidence)
    assert(api.traceIndex(applied).entities.get(entity.uuid).stale);
  const fake = structuredClone(applied);
  fake.history.at(-1).change.versionId = deletion.versionId;
  await assert.rejects(read(JSON.stringify(fake)));
  p = api.decide(p, a.apiId, "reviewed");
  assert(latest().stale);
  assert.throws(() => apply());
  save(latest());
  p = api.reviewEntity(p, edge, "Confirmed");
  assert.throws(() => apply());
  const cycle = link(b, c);
  p = api.reviewEntity(p, cycle, "Cycle");
  assert.deepEqual(
    report().routes.map((r) => r.level),
    ["Selected", "Direct", "Indirect"],
  );
  assert.equal(report().via.size, 2);
  const cyclic = p;
  save(latest());
  const indirect = apply();
  assert(indirect.identities.every((i) => i.review === "pending"));
  assert.deepEqual(await read(api.serialize(indirect)), indirect);
  p = cyclic;
  p = api.discardProposal(p, latest());
  assert(!api.proposals(p).some((s) => s.uuid === pending.uuid));
  assert.deepEqual(await read(api.serialize(p)), p);
  console.log(
    "PASS: isolated impact paths, cycle, suggestions, v7 migration, stale guards, discard, atomic application, history and restoration",
  );
}
