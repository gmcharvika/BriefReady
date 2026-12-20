import { build } from "esbuild";
const bundle = await build({
  stdin: {
    contents:
      'export * from "./src/experience"; export * from "./src/report"; export * from "./src/matrix"; export * from "./src/cases"; export * from "./src/impact"; export * from "./src/graph"; export * from "./src/criteria"; export * from "./src/guidance"; export * from "./src/quality"; export * from "./src/intake"; export * from "./src/project"; export * from "./src/trace"; export {setDemoCode} from "./src/api";',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  define: { "import.meta.env.PROD": "true" },
});
export const adapter = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

// Exercise the real domain API without exposing test controls in the UI.
export function populated(project) {
  let p = project;
  const index = adapter.traceIndex(p);
  const [a, b] = p.identities.map(({ uuid }) => ({
    uuid,
    versionId: index.requirements.get(uuid),
  }));
  function add(requirements, content) {
    p = adapter.createEntity(
      p,
      { requirements, content, origin: "suggestion" },
      "ProjectOnlyMarker",
    );
    const ref = {
      uuid: p.history.at(-1).change.uuid,
      versionId: p.headRevisionId,
    };
    p = adapter.reviewEntity(
      p,
      { ...ref, state: "approved" },
      "Reviewed locally",
    );
    return ref;
  }
  const criterion = add([b], {
    kind: "criterion",
    answerIds: [],
    condition: "ProjectOnlyMarker",
    expected: "Timely response",
    threshold: "2",
    units: "s",
  });
  add([b], {
    kind: "test",
    criteria: [criterion],
    given: "Account",
    when: "Search",
    then: "Timely response",
  });
  add([a, b], {
    kind: "relationship",
    relation: "depends-on",
    rationale: "ProjectOnlyMarker",
  });
  add([b], {
    kind: "impact",
    operation: "preview",
    baseline: p.headRevisionId,
    proposed: "Change target",
    rationale: "ProjectOnlyMarker",
  });
  return p;
}
