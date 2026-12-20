import type { Impact, Project, Pin } from "./projectTypes";
import { previewImpact, traceIndex, type Entity } from "./trace";
import { createEntity, editEntity, reviewEntity, serialize } from "./project";
import { record } from "./revisions";
import { graphData, types } from "./graph";

export type Proposal = Entity & { content: Impact };
export function proposals(p: Project) {
  const index = traceIndex(p);
  return [...index.entities.values()].filter(
    (e): e is Proposal =>
      e.content.kind === "impact" &&
      index.requirements.has(e.requirements[0].uuid) &&
      !e.applied &&
      e.review !== "rejected",
  );
}
function requireProposal(p: Project, ref: Pin) {
  const found = proposals(p).find(
    (e) => e.uuid === ref.uuid && e.versionId === ref.versionId,
  );
  if (!found)
    throw Error(
      "This proposal is no longer current. Open its latest revision.",
    );
  return found;
}
export function saveProposal(
  p: Project,
  root: string,
  operation: Impact["operation"],
  text: string,
  why: string,
  old?: Pin,
) {
  const baseline = p.headRevisionId;
  const node = graphData(p).byId.get(root);
  if (!node || !baseline) throw Error("Select a current requirement.");
  const rationale = why.trim(),
    proposed = text.trim();
  if (!rationale || !proposed)
    throw Error("Describe the change and explain why it matters.");
  if (
    operation === "wording" &&
    (proposed === node.r.text || Array.from(proposed).length > 1000)
  )
    throw Error("Enter different wording up to 1,000 characters.");
  const content: Impact = {
    kind: "impact",
    baseline,
    operation,
    proposed,
    rationale,
  };
  const value = {
    origin: "user" as const,
    requirements: [{ uuid: root, versionId: node.versionId }],
    content,
  };
  if (!old)
    return createEntity(
      p,
      value,
      "Saved a change proposal for " + node.displayId + ".",
    );
  const prior = requireProposal(p, old);
  if (prior.requirements[0].uuid !== root)
    throw Error("Start a new proposal to change another requirement.");
  return editEntity(
    p,
    { ...value, uuid: old.uuid, previous: old.versionId },
    "Revised proposal against the current brief.",
  );
}
export function discardProposal(p: Project, ref: Pin) {
  const { uuid, versionId } = requireProposal(p, ref);
  return reviewEntity(
    p,
    { uuid, versionId, state: "rejected" },
    "Discarded proposal. Requirement wording unchanged.",
  );
}

export function applyProposal(
  p: Project,
  ref: Pin,
  reviewedHead: string | null,
) {
  const proposal = requireProposal(p, ref);
  if (proposal.stale || !reviewedHead || reviewedHead !== p.headRevisionId)
    throw Error(
      "The project changed. Refresh and review the proposal before applying.",
    );
  if (proposal.content.operation !== "wording")
    throw Error("Only replacement wording can be applied.");
  const root = proposal.requirements[0],
    node = graphData(p).byId.get(root.uuid);
  if (!node || node.versionId !== root.versionId || !p.brief)
    throw Error("The selected revision is no longer current.");
  const text = proposal.content.proposed;
  if (text === node.r.text) throw Error("This wording is already current.");
  const brief = {
    ...p.brief,
    requirements: p.brief.requirements.map((r) =>
      r.id === node.apiId ? { ...r, text } : r,
    ),
  };
  const next = record(
    p,
    { ...p, brief },
    "application",
    "Applied reviewed wording to " +
      node.displayId +
      ". Saved predictions refer to earlier wording.",
    undefined,
    [],
    { uuid: proposal.uuid, versionId: proposal.versionId, action: "apply" },
  );
  serialize(next);
  return next;
}

export function impactReport(p: Project, root: string) {
  const graph = graphData(p);
  const { paths, affected, reopen } = previewImpact(p, root);
  const node = (id: string) => graph.byId.get(id)!;
  const labels = new Map<string, string>([[root, node(root).displayId]]);
  const via = new Set<string>();
  const routes = [...paths.values()].map((step) => {
    const parent = step.from;
    if (parent && step.via) {
      const edge = graph.links.find((e) => e.uuid === step.via!.uuid)!;
      via.add(edge.uuid);
      const why = types[edge.content.relation].label.toLowerCase();
      labels.set(
        step.uuid,
        node(step.uuid).displayId + " " + why + " " + labels.get(parent),
      );
    }
    return {
      node: node(step.uuid),
      level: !parent ? "Selected" : parent === root ? "Direct" : "Indirect",
      reason: labels.get(step.uuid)!,
    };
  });
  const coveredIds = new Set(routes.map((r) => r.node.apiId));
  const linked = (ids: string[]) =>
    ids
      .filter((id) => coveredIds.has(id))
      .map((id) => p.identities.find((i) => i.apiId === id)!.displayId);
  const questions = p.brief!.clarification_questions.flatMap((q) => {
    const related = linked([
      ...new Set([
        ...q.related_requirement_ids,
        ...[...p.brief!.gaps, ...p.resolvedGaps]
          .filter((g) => q.related_gap_ids.includes(g.id))
          .flatMap((g) => g.related_requirement_ids),
      ]),
    ]);
    return related.length ? [{ q, related }] : [];
  });
  const affectedIds = new Set(affected.map((x) => x.uuid));
  const evidence = affected
    .filter((e) => e.content.kind === "criterion" || e.content.kind === "test")
    .map((e) => {
      const direct = e.requirements
        .filter((r) => paths.has(r.uuid))
        .map((r) => node(r.uuid).displayId);
      const shared =
        e.content.kind === "test"
          ? e.content.criteria
              .filter((r) => affectedIds.has(r.uuid))
              .map((r) => r.uuid.slice(0, 8))
          : [];
      return {
        entity: e,
        reason: [
          direct.length ? "Linked to " + direct.join(", ") : "",
          shared.length ? "Uses affected criteria " + shared.join(", ") : "",
        ]
          .filter(Boolean)
          .join(". "),
      };
    });
  const relationships = graph.links
    .filter((e) => !e.stale && e.requirements.some((r) => paths.has(r.uuid)))
    .map((e) => ({
      link: e,
      reason: affectedIds.has(e.uuid)
        ? "Pins the changed revision and will become stale."
        : via.has(e.uuid)
          ? "Carries impact along a confirmed path. Both endpoint revisions stay current."
          : "Touches a dependent requirement. Neither endpoint changes.",
    }));
  return {
    graph,
    paths,
    routes,
    via,
    reopen,
    questions,
    evidence,
    relationships,
  };
}
