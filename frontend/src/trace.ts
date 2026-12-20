import type {
  Criterion,
  Decision,
  EntityEdit,
  EntityReview,
  Pin,
  Project,
  ProjectEvent,
  TestResult,
} from "./projectTypes";

export const unfinished = (c: Criterion) =>
  [c.condition, c.expected, c.threshold, c.units].some(
    (v) => v && /[\u27e6\u27e7]/u.test(v),
  );

export type Entity = EntityEdit & {
  versionId: string;
  review: EntityReview["state"];
  stale: boolean;
  applied?: boolean;
  result?: TestResult;
};

function ensure(ok: unknown): asserts ok {
  if (!ok)
    throw Error(
      "Invalid or outdated traceability record. Check its links and revision.",
    );
}
const key = (e: EntityEdit) => {
  if (e.content.kind !== "relationship") return;
  const ids = e.requirements.map((r) => r.uuid);
  if (e.content.relation === "conflicts-with") ids.sort();
  return [e.content.relation, ...ids].join("/");
};
type Step = Pin & { via: Pin | null; from: string | null };
const pin = ({ uuid, versionId }: Pin) => ({ uuid, versionId });
const approved = (e: Entity) => !e.stale && e.review === "approved";

// Rebuild from ordered events. Imports and local writes use the same transition
// rules. Derived flags, paths and coverage are never trusted from a file.
export class TraceIndex {
  readonly requirements = new Map<string, string>();
  readonly evidence = new Map<
    string,
    { displayId: string; apiId: string; source: string }
  >();
  private readonly answers = new Map<string, Set<string>>();
  readonly reviews = new Map<string, Decision["state"]>();
  readonly entities = new Map<string, Entity>();
  private readonly edges = new Map<string, Entity>();
  private readonly ids = new Set<string>();

  constructor(projectId: string) {
    this.ids.add(projectId);
  }

  private claim(id: string) {
    ensure(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        id,
      ) && !this.ids.has(id),
    );
    this.ids.add(id);
  }

  // If A depends on or refines B, changing B can affect A. Keep one shortest
  // explanation per node, including the exact edge revision used at the time.
  walk(roots: string[]) {
    const paths = new Map<string, Step>();
    const add = (uuid: string, from: string | null, via: Pin | null) => {
      const versionId = this.requirements.get(uuid);
      ensure(versionId);
      if (!paths.has(uuid)) paths.set(uuid, { uuid, versionId, from, via });
    };
    roots.forEach((id) => add(id, null, null));
    const adjacent = new Map<string, { to: string; edge: Entity }[]>();
    function link(from: string, to: string, edge: Entity) {
      const list = adjacent.get(from) ?? [];
      list.push({ to, edge });
      adjacent.set(from, list);
    }
    for (const e of this.edges.values()) {
      if (!approved(e) || e.content.kind !== "relationship") continue;
      const [a, b] = e.requirements;
      link(b.uuid, a.uuid, e);
      if (e.content.relation === "conflicts-with") link(a.uuid, b.uuid, e);
    }
    for (const id of paths.keys())
      for (const { to, edge } of adjacent.get(id) ?? []) add(to, id, pin(edge));
    return paths;
  }

  // Preview and commit must agree, even for tests that exercise only one
  // branch of a criterion shared by multiple requirements.
  dependents(affected: Set<string>, revised: Set<string>) {
    const records = new Set<Entity>();
    for (const e of this.entities.values()) {
      if (e.stale) continue;
      const related = e.content.kind === "relationship" ? revised : affected;
      if (
        e.content.kind === "impact" ||
        e.requirements.some((r) => related.has(r.uuid))
      )
        records.add(e);
    }
    for (const e of this.entities.values())
      if (
        !e.stale &&
        e.content.kind === "test" &&
        e.content.criteria.some((r) => records.has(this.entities.get(r.uuid)!))
      )
        records.add(e);
    return [...records];
  }

  private validateEdit(
    edit: EntityEdit,
    old: Entity | undefined,
    parent: string | null,
  ) {
    const { content: c, requirements: refs } = edit;
    ensure(
      edit.previous === (old?.versionId ?? null) &&
        (!old || c.kind === old.content.kind),
    );
    ensure(!old?.applied);
    if (!old) this.claim(edit.uuid);
    else ensure(old.requirements.every((r) => this.requirements.has(r.uuid)));
    const req = new Set(refs.map((r) => r.uuid));
    ensure(
      req.size === refs.length &&
        refs.every((r) => this.requirements.get(r.uuid) === r.versionId),
    );
    for (const value of Object.values(c))
      if (typeof value === "string") ensure(value.trim());
    switch (c.kind) {
      case "criterion":
        ensure(!c.units || c.threshold);
        ensure(
          new Set(c.answerIds).size === c.answerIds.length &&
            c.answerIds.every((id) =>
              refs.some((r) => this.answers.get(r.uuid)?.has(id)),
            ),
        );

        break;
      case "relationship": {
        const other = this.edges.get(key(edit)!);
        ensure(refs.length === 2 && (!other || other === old));
        break;
      }
      case "test": {
        ensure(
          new Set(c.criteria.map((r) => r.uuid)).size === c.criteria.length,
        );
        const covered = new Set<string>();
        for (const ref of c.criteria) {
          const criterion = this.entities.get(ref.uuid);
          ensure(
            criterion &&
              criterion.content.kind === "criterion" &&
              !criterion.stale &&
              criterion.review !== "rejected" &&
              criterion.versionId === ref.versionId,
          );
          const shared = criterion.requirements.filter((r) => req.has(r.uuid));
          ensure(shared.length);
          shared.forEach((r) => covered.add(r.uuid));
        }
        ensure(covered.size === req.size);
        break;
      }
      case "impact":
        ensure(c.baseline === parent && refs.length === 1);
        if (c.operation === "wording")
          ensure(
            c.proposed.trim() === c.proposed &&
              Array.from(c.proposed).length <= 1000,
          );
    }
  }

  private change(
    change: Exclude<NonNullable<ProjectEvent["change"]>, { action: "apply" }>,
    event: ProjectEvent,
  ) {
    const old = this.entities.get(change.uuid);
    let next: Entity;
    if ("content" in change) {
      this.validateEdit(change, old, event.parentId);
      next = {
        ...change,
        versionId: event.id,
        review: "pending",
        stale: false,
      };
    } else {
      const discard =
        "state" in change &&
        change.state === "rejected" &&
        old?.content.kind === "impact";
      ensure(
        old &&
          !old.applied &&
          (!old.stale || discard) &&
          old.versionId === change.versionId,
      );
      if ("outcome" in change) {
        ensure(
          old.content.kind === "test" &&
            approved(old) &&
            change.evidence.trim(),
        );
        old.result = change;
        return new Set<string>();
      }
      ensure(change.state !== old.review);
      if (old.content.kind === "criterion" && change.state === "approved")
        ensure(!unfinished(old.content));
      if (old.content.kind === "test" && change.state === "approved")
        ensure(
          old.content.criteria.every((r) =>
            approved(this.entities.get(r.uuid)!),
          ),
        );
      next = { ...old, review: change.state };
    }
    const roots = new Set<string>();
    if (next.content.kind === "criterion") {
      const wasApproved = old && approved(old);
      if (wasApproved || approved(next))
        next.requirements.forEach((r) => roots.add(r.uuid));
      if (wasApproved) old.requirements.forEach((r) => roots.add(r.uuid));
      if (
        old &&
        ("content" in change || wasApproved || next.review === "rejected")
      )
        for (const e of this.entities.values())
          if (
            e.content.kind === "test" &&
            e.content.criteria.some((r) => r.uuid === next.uuid)
          )
            e.stale = true;
    }
    if (next.content.kind === "relationship") {
      const k = key(next)!;
      if (old && this.edges.get(key(old)!) === old)
        this.edges.delete(key(old)!);
      if (next.review !== "rejected") {
        ensure(!this.edges.has(k));
        this.edges.set(k, next);
      }
      if ((old && approved(old)) || approved(next))
        for (const e of this.entities.values())
          if (e.content.kind === "impact") e.stale = true;
    }
    this.entities.set(next.uuid, next);
    if (!roots.size) return roots;
    const affected = new Set(this.walk([...roots]).keys());
    // Direct tests are versioned against specific criteria. Preserve unrelated
    // tests on the same requirement, but flag downstream dependencies.
    for (const e of this.entities.values())
      if (
        e.content.kind === "impact" ||
        (e.content.kind === "test" &&
          e.requirements.some(
            (r) => !roots.has(r.uuid) && affected.has(r.uuid),
          ))
      )
        e.stale = true;
    return affected;
  }

  apply(event: ProjectEvent): Set<string> {
    if (event.source !== "import") this.claim(event.id);
    const start = event.source === "analysis" || event.source === "import";
    if (start) {
      this.reviews.clear();
      this.evidence.clear();
      this.answers.clear();
    }
    for (const d of event.decisions) this.reviews.set(d.uuid, d.state);
    const change = event.change;
    const application = change && "action" in change;
    ensure((event.source === "application") === !!application);
    ensure((event.source === "trace" || !!application) === (change !== null));
    if (application) {
      const proposal = this.entities.get(change.uuid);
      const version = event.versions[0];
      ensure(
        proposal &&
          proposal.content.kind === "impact" &&
          proposal.content.operation === "wording" &&
          !proposal.stale &&
          !proposal.applied &&
          proposal.review !== "rejected" &&
          proposal.versionId === change.versionId &&
          event.versions.length === 1 &&
          !event.answers.length &&
          !event.generalQuestions.length &&
          proposal.requirements[0].uuid === version.uuid &&
          this.requirements.get(version.uuid) ===
            proposal.requirements[0].versionId &&
          version.requirement.text === proposal.content.proposed,
      );
      proposal.applied = true;
    }
    // Saved previews include dependent evidence and human decisions. Force
    // a fresh review if those inputs change, even without a wording edit.
    const proposalOnly =
      change &&
      ("content" in change
        ? change.content.kind === "impact"
        : this.entities.get(change.uuid)?.content.kind === "impact");
    if (!proposalOnly && !event.versions.length) {
      for (const proposal of this.entities.values()) {
        if (
          proposal.content.kind !== "impact" ||
          proposal.content.operation === "preview" ||
          proposal.stale
        )
          continue;
        if (
          change ||
          event.generalQuestions.length ||
          event.decisions.some((d) =>
            this.walk([proposal.requirements[0].uuid]).has(d.uuid),
          )
        )
          proposal.stale = true;
      }
    }
    if (change && !application) {
      ensure(
        event.parentId &&
          !event.versions.length &&
          !event.answers.length &&
          !event.generalQuestions.length,
      );
      return this.change(change, event);
    }
    if (!event.versions.length) return new Set();
    if (start) {
      this.requirements.clear();
      this.edges.clear();
      for (const e of this.entities.values()) e.stale = true;
    }
    const revised = new Set<string>();
    for (const v of event.versions) {
      if (!this.requirements.has(v.uuid)) this.claim(v.uuid);
      else revised.add(v.uuid);
    }
    const affected = new Set(this.walk([...revised]).keys());
    for (const e of this.dependents(affected, revised)) e.stale = true;
    for (const [k, e] of this.edges) if (e.stale) this.edges.delete(k);
    for (const v of event.versions)
      this.answers.set(
        v.uuid,
        new Set(
          v.questions
            .filter((q) => q.status === "answered" && q.user_answer?.trim())
            .map((q) => q.id),
        ),
      );
    for (const v of event.versions)
      this.evidence.set(v.uuid, {
        displayId: v.displayId,
        apiId: v.requirement.id,
        source: v.requirement.source_excerpt,
      });
    for (const v of event.versions) this.requirements.set(v.uuid, event.id);
    return affected;
  }
}

export function traceIndex(p: Project, head = p.headRevisionId) {
  const index = new TraceIndex(p.projectId);
  if (head === null) return index;
  for (const event of p.history) {
    index.apply(event);
    if (event.id === head) return index;
  }
  throw Error("Unknown project revision.");
}

export function previewImpact(
  p: Project,
  uuid: string,
  head = p.headRevisionId,
) {
  const index = traceIndex(p, head);
  const paths = index.walk([uuid]);
  const affected = index.dependents(new Set(paths.keys()), new Set([uuid]));
  const reopen = [...paths.values()]
    .filter((r) => index.reviews.get(r.uuid) !== "pending")
    .map(pin);
  return { head, paths, affected, reopen };
}

export function coverage(p: Project, head = p.headRevisionId) {
  const index = traceIndex(p, head);
  const active = [...index.entities.values()].filter(approved);
  return [...index.requirements].map(([uuid, versionId]) => {
    const linked = active.filter((e) =>
      e.requirements.some((r) => r.uuid === uuid),
    );
    const criteria = linked
      .filter((e) => e.content.kind === "criterion")
      .map((c) => ({
        criterion: pin(c),
        tests: linked
          .filter(
            (e) =>
              e.content.kind === "test" &&
              e.content.criteria.some((r) => r.uuid === c.uuid),
          )
          .map(pin),
      }));
    return {
      uuid,
      versionId,
      ...index.evidence.get(uuid)!,
      review: index.reviews.get(uuid)!,
      criteria,
      covered: criteria.length > 0 && criteria.every((c) => c.tests.length > 0),
    };
  });
}

export function traceEvents(p: Project) {
  const latest = new Map<string, EntityEdit>();
  const events = new Map<string, { edit: EntityEdit; label: string }>();
  for (const event of p.history) {
    const ch = event.change;
    if (!ch) continue;
    if ("content" in ch) latest.set(ch.uuid, ch);
    const edit = latest.get(ch.uuid);
    if (
      edit?.content.kind === "test" ||
      edit?.content.kind === "criterion" ||
      edit?.content.kind === "relationship" ||
      edit?.content.kind === "impact"
    )
      events.set(event.id, {
        edit,
        label:
          "outcome" in ch
            ? "execution " + ch.outcome
            : "action" in ch
              ? "applied"
              : "state" in ch
                ? ch.state
                : edit.previous
                  ? "edited"
                  : "created",
      });
  }
  return events;
}
