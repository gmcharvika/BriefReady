import assert from "node:assert/strict";
import { adapter as api } from "./test-adapter.mjs";
export async function checkGraph(project, read) {
  const original = api.serialize(project);
  let p = project;
  const graph = () => api.graphData(p);
  const pins = graph().nodes.map(({ uuid, versionId }) => ({
    uuid,
    versionId,
  }));
  assert.equal(graph().links.length, 0);
  function link(a, b, relation) {
    p = api.createEntity(
      p,
      {
        origin: "suggestion",
        content: { kind: "relationship", relation, rationale: "Fixture" },
        requirements: [pins[a], pins[b]],
      },
      "Suggested relationship",
    );
    const e = graph().links.at(-1);
    assert.equal(api.linkState(e), "Suggested");
    p = api.reviewEntity(
      p,
      { uuid: e.uuid, versionId: e.versionId, state: "approved" },
      "Explicit confirmation",
    );
  }
  link(0, 1, "depends-on");
  assert.deepEqual(
    [...api.traceIndex(p).walk([pins[1].uuid]).keys()],
    [pins[1].uuid, pins[0].uuid],
  );
  assert.equal(api.traceIndex(p).walk([pins[0].uuid]).size, 1);
  link(1, 2, "refines");
  link(2, 0, "depends-on");
  link(0, 1, "conflicts-with");
  assert.throws(() => link(1, 0, "conflicts-with"));
  const { nodes, links } = graph();
  assert.equal(links.length, 4);
  assert(links.every((e) => api.linkState(e) === "Confirmed"));
  assert.equal(api.arrange(nodes.slice(0, 2), links, 1).edges.length, 2);
  const restored = api.graphData(await read(api.serialize(p)));
  assert.deepEqual(restored.nodes, nodes);
  assert.deepEqual(restored.links, links);
  assert.equal(api.serialize(project), original);
  const many = Array.from({ length: 100 }, (_, i) => ({
    ...nodes[0],
    uuid: String(i),
  }));
  const dense = many.flatMap(({ uuid }, i) =>
    [1, 10, 21].map((distance) => ({
      ...links[0],
      uuid: uuid + "/" + distance,
      requirements: [{ uuid }, { uuid: String((i + distance) % 100) }],
    })),
  );
  for (const count of [1, 2, 3, 10]) {
    const layout = api.arrange(many, dense, count);
    assert.equal(
      new Set([...layout.points.values()].map((x) => JSON.stringify(x))).size,
      100,
    );
    assert.equal(layout.edges.length, 300);
    for (const edge of dense) {
      const [a, b] = edge.requirements.map((ref) =>
        layout.points.get(ref.uuid),
      );
      assert(
        a.x >= 0 &&
          a.x + api.box.w <= layout.width &&
          a.y >= 0 &&
          a.y + api.box.h <= layout.height,
      );
      for (const relation of Object.keys(api.types)) {
        const path = api.connector(a, b, {
          ...edge,
          content: { ...edge.content, relation },
        });
        assert(!/NaN|Infinity/.test(path));
        for (const [, axis, value] of path.matchAll(/([HV])(-?[\d.]+)/g)) {
          assert(
            Number(value) > 0 &&
              Number(value) < (axis === "H" ? layout.width : layout.height),
            path,
          );
        }
      }
    }
  }
  const omitted = links.map((e, i) =>
    i % 2 ? { ...e, stale: true } : { ...e, review: "rejected" },
  );
  assert.equal(api.arrange(nodes, omitted, 2).edges.length, 0);
  console.log(
    "PASS: map direction, suggestion states, cycle, symmetric conflicts, filters, excluded stale/rejected links, reopening, 100 nodes and 300 routed edges",
  );
}
