import assert from "node:assert/strict";
import { adapter as api, populated } from "./test-adapter.mjs";

export function checkExperience(project) {
  assert.deepEqual(
    api.groups.flatMap(([, pages]) => pages).sort((a, b) => a - b),
    api.pages.map((_, i) => i),
  );
  assert.equal(api.tips.length, api.pages.length);
  assert.equal(api.recommendation(api.emptyProject()).page, 0);
  assert(!api.searchIndex(api.emptyProject()).some((h) => h.page === 3));
  const p = populated(project);
  const before = api.serialize(p);
  assert.equal(new Set(api.guidedPages).size, 13);
  api.pages.forEach((page, i) => assert.notEqual(api.guidedPages[i], page));
  assert.equal(api.recommendation(p, true, 2).page, 2);
  assert.equal(api.recommendation(p, true, 3).page, 3);
  const change = p.identities.at(-1).apiId;
  const draft = {
    ...p,
    corrections: { [change]: { code: "PO", reason: "Test" } },
  };
  assert.equal(api.recommendation(draft, true, 0).target, change);
  assert.equal(api.recommendation(draft, true, 2).page, 2);
  const hits = api.searchIndex(p);
  assert.equal(api.recommendation(p).page, 2);
  assert.equal(api.recommendation(p, true).page, 1);
  assert.equal(
    api.recommendation(p, true).target,
    p.identities.find((i) => i.review === "pending").apiId,
  );
  for (const kind of [
    "Criterion",
    "Test",
    "Question",
    "Requirement",
    "History",
    "Link",
    "Proposal",
  ])
    assert(
      hits.some((h) => h.kind === kind),
      kind,
    );
  assert.equal(api.serialize(p), before);
  const deferred = {
    ...p,
    notes: Object.fromEntries(
      p.brief.clarification_questions.map((q) => [q.id, null]),
    ),
  };
  assert.equal(api.recommendation(deferred).page, 1);
  const reviewed = deferred.identities.reduce(
    (v, i) => api.decide(v, i.apiId, "reviewed"),
    deferred,
  );
  assert.equal(api.recommendation(reviewed).page, 8);
  assert.equal(
    api.recommendation({ ...reviewed, notes: p.notes }, true).page,
    2,
  );
  console.log(
    "PASS: navigation completeness, guide coverage, search entities, recommendation state, deferred questions and read-only behavior",
  );
}
