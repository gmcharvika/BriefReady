import { validDocument, plainText } from "./documentSource";
import { validAnswers } from "./intake";
import { TraceIndex, traceIndex } from "./trace";
import type {
  BriefResponse as Brief,
  Identity,
  Project,
  ProjectEvent,
  RequirementVersion,
} from "./projectTypes";

type Source = ProjectEvent["source"];
type State = {
  version: RequirementVersion;
  versionId: string;
  review: Identity["review"];
  recorded: ProjectEvent;
};
export type Entry = {
  event: ProjectEvent;
  before?: State;
  after: State;
};

// Compare by value across JSON round trips, even if object keys were reordered.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : item,
  );
}
const equal = (a: unknown, b: unknown) => canonical(a) === canonical(b);
const byId = (a: { id: string }, b: { id: string }) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const general = (b: Brief) =>
  b.clarification_questions
    .filter((q) => !q.related_requirement_ids.length)
    .sort(byId);

function snapshot(b: Brief, item: Identity): RequirementVersion {
  const requirement = b.requirements.find((r) => r.id === item.apiId);
  if (!requirement)
    throw Error("Missing requirement. Your project is unchanged.");
  return {
    uuid: item.uuid,
    displayId: item.displayId,
    requirement,
    questions: b.clarification_questions
      .filter((q) => q.related_requirement_ids.includes(item.apiId))
      .sort(byId),
    gapIds: b.gaps
      .filter((g) => g.related_requirement_ids.includes(item.apiId))
      .map((g) => g.id)
      .sort(),
  };
}

// A content event creates versions only for changed requirements. A review
// references an existing (requirement UUID, event ID) pair without copying it.
export function timeline(history: ProjectEvent[]) {
  const heads = new Map<string, State>();
  const entries: Entry[] = [];
  for (const event of history) {
    const versions = new Map(event.versions.map((v) => [v.uuid, v]));
    for (const d of event.decisions) {
      const before = heads.get(d.uuid);
      const version = versions.get(d.uuid) ?? before?.version;
      if (!version) throw Error("Missing version in project history.");
      const after = {
        version,
        versionId: d.versionId,
        review: d.state,
        recorded: event,
      };
      entries.push({ event, before, after });
      heads.set(d.uuid, after);
    }
  }
  return { heads, entries };
}

// Only recorded data is frozen. Drafts and the working brief remain editable.
export function freezeHistory<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeHistory(child);
    Object.freeze(value);
  }
  return value;
}

export function record(
  previous: Project,
  next: Project,
  source: Source,
  reason: string,
  target?: { eventId: string; uuid: string },
  answers: Brief["confirmed_answers"] = [],
  change: ProjectEvent["change"] = null,
): Project {
  const b = next.brief;
  if (!b) return next;
  const { heads } = timeline(previous.history);
  const imported = source === "import";
  const event: ProjectEvent = {
    intake:
      source === "analysis"
        ? next.document?.active && next.document.preview
          ? {
              method: "document",
              description: b.original_description,
              source: next.document.preview.source,
            }
          : {
              method: next.discovery?.active ? "guided" : "direct",
              description: b.original_description,
              answers: next.discovery?.active ? next.discovery.answers : null,
            }
        : null,
    change,
    id: imported ? next.projectId : crypto.randomUUID(),
    parentId: previous.headRevisionId,
    at: imported ? null : new Date().toISOString(),
    source,
    reason,
    briefId: b.brief_id,
    mode: b.mode,
    restoredFrom: target?.eventId ?? null,
    restoredUuid: target?.uuid ?? null,
    versions: [],
    decisions: [],
    answers: [],
    generalQuestions: [],
  };
  const identities = next.identities.map((item) => {
    const prior = heads.get(item.uuid);
    const version = snapshot(b, item);
    const changed = !prior || !equal(prior.version, version);
    if (!changed && prior.review === item.review) return item;
    if (changed) event.versions.push(version);
    const state = changed && !imported ? "pending" : item.review;
    event.decisions.push({
      uuid: item.uuid,
      versionId: changed ? event.id : prior.versionId,
      state,
    });
    return { ...item, review: state };
  });
  const questions = general(b);
  if (
    source === "analysis" ||
    imported ||
    !previous.brief ||
    !equal(questions, general(previous.brief))
  )
    event.generalQuestions = questions;
  if (!change && !event.decisions.length && !event.generalQuestions.length)
    return next;
  const affected = traceIndex(previous).apply(event);
  for (const item of identities) {
    if (!affected.has(item.uuid) || item.review === "pending") continue;
    const prior = heads.get(item.uuid)!;
    event.decisions.push({
      uuid: item.uuid,
      versionId: prior.versionId,
      state: "pending",
    });
  }
  event.answers = answers;
  return {
    ...next,
    identities: identities.map((item) =>
      affected.has(item.uuid) ? { ...item, review: "pending" } : item,
    ),
    headRevisionId: event.id,
    history: freezeHistory([...previous.history, structuredClone(event)]),
    updatedAt: event.at ?? next.updatedAt,
  };
}

export function checkHistory(
  p: Project,
  provenance: (
    r: RequirementVersion["requirement"],
    mode: Brief["mode"],
  ) => void,
) {
  function verify(ok: unknown): asserts ok {
    if (!ok)
      throw Error(
        "Invalid project history. Open an intact copy of this project.",
      );
  }
  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const trace = new TraceIndex(p.projectId);
  const events = new Map<string, ProjectEvent>();
  const heads = new Map<string, State>();
  const aliases = new Set<string>();
  const active = new Map<string, string>();
  const questions = new Map<string, Brief["clarification_questions"][number]>();
  let parent: ProjectEvent | undefined;
  let intake: ProjectEvent["intake"] = null;
  for (const event of p.history) {
    const imported = event.source === "import";
    const start = imported || event.source === "analysis";
    verify(
      uuid.test(event.id) &&
        !events.has(event.id) &&
        event.parentId === (parent?.id ?? null),
    );
    verify(
      imported
        ? !parent && event.id === p.projectId && event.at === null
        : event.at &&
            Number.isFinite(Date.parse(event.at)) &&
            new Date(event.at).toISOString() === event.at,
    );
    verify(
      event.reason.trim() &&
        (event.change ||
          event.decisions.length ||
          event.generalQuestions.length),
    );
    if (event.intake) {
      verify(
        event.source === "analysis" &&
          event.intake.description.trim().length >= 10 &&
          (event.intake.method === "document"
            ? validDocument(event.intake.source) &&
              plainText(event.intake.description) &&
              event.intake.description.length <= 12000
            : event.intake.method === "guided"
              ? event.intake.answers && validAnswers(event.intake.answers)
              : event.intake.answers === null),
      );
    }
    if (start) {
      intake = event.intake;
      active.clear();
      questions.clear();
      verify(event.versions.length);
    } else
      verify(
        parent &&
          parent.briefId === event.briefId &&
          parent.mode === event.mode,
      );
    if (event.source === "restore") {
      const target = event.restoredFrom && events.get(event.restoredFrom);
      const original =
        target && target.versions.find((v) => v.uuid === event.restoredUuid);
      const restored = event.versions.find(
        (v) => v.uuid === event.restoredUuid,
      );
      verify(
        original &&
          restored &&
          equal(original.requirement, restored.requirement) &&
          original.questions.every((q) =>
            restored.questions.some(
              (r) => r.id === q.id && r.user_answer === q.user_answer,
            ),
          ),
      );
    } else verify(event.restoredFrom === null && event.restoredUuid === null);
    const versions = new Map(event.versions.map((v) => [v.uuid, v]));
    verify(
      versions.size === event.versions.length &&
        new Set(event.decisions.map((d) => d.uuid)).size ===
          event.decisions.length,
    );
    if (event.source === "application") {
      const v = event.versions[0];
      const previous = v && heads.get(v.uuid)?.version;
      verify(
        previous &&
          event.versions.length === 1 &&
          previous.requirement.text !== v.requirement.text &&
          equal(v, {
            ...previous,
            requirement: { ...previous.requirement, text: v.requirement.text },
          }),
      );
    }
    if (event.source === "review")
      verify(
        !versions.size &&
          event.decisions.length === 1 &&
          !event.answers.length &&
          !event.generalQuestions.length,
      );
    for (const v of event.versions) {
      const prior = heads.get(v.uuid)?.version;
      const r = v.requirement;
      provenance(r, event.mode);
      verify(
        uuid.test(v.uuid) &&
          /^REQ-\d{3,}$/.test(v.displayId) &&
          event.decisions.some((d) => d.uuid === v.uuid) &&
          new Set(v.gapIds).size === v.gapIds.length,
      );
      if (prior) {
        verify(
          !start &&
            active.get(r.id) === v.uuid &&
            prior.displayId === v.displayId &&
            prior.requirement.source_excerpt === r.source_excerpt &&
            !equal(prior, v),
        );
      } else {
        verify(!active.has(r.id) && !aliases.has(v.displayId));
        active.set(r.id, v.uuid);
        aliases.add(v.displayId);
      }
    }
    const seen = new Map<string, Brief["clarification_questions"][number]>();
    for (const v of event.versions) {
      verify(new Set(v.questions.map((q) => q.id)).size === v.questions.length);
      for (const q of v.questions) {
        verify(
          q.related_requirement_ids.includes(v.requirement.id) &&
            (!seen.has(q.id) || equal(seen.get(q.id), q)),
        );
        seen.set(q.id, q);
      }
    }
    for (const q of event.generalQuestions) {
      verify(!q.related_requirement_ids.length && !seen.has(q.id));
      seen.set(q.id, q);
    }
    for (const q of seen.values()) {
      const old = questions.get(q.id);
      verify(
        q.related_requirement_ids.every((id) => active.has(id)) &&
          (!old ||
            (old.question === q.question &&
              equal(old.related_requirement_ids, q.related_requirement_ids))) &&
          (q.status === "answered") === (q.user_answer !== null),
      );
      questions.set(q.id, q);
    }
    const latestAnswers = new Map<string, string>();
    for (const a of event.answers) {
      verify(questions.has(a.question_id) && a.answer.trim());
      latestAnswers.set(a.question_id, a.answer);
    }
    for (const [id, answer] of latestAnswers)
      verify(questions.get(id)?.user_answer === answer);
    const affected = trace.apply(event);
    for (const id of affected)
      if (heads.get(id)?.review !== "pending")
        verify(
          event.decisions.some((d) => d.uuid === id && d.state === "pending"),
        );
    for (const d of event.decisions) {
      const prior = heads.get(d.uuid);
      const version = versions.get(d.uuid) ?? prior?.version;
      verify(version && active.get(version.requirement.id) === d.uuid);
      if (versions.has(d.uuid))
        verify(d.versionId === event.id && (imported || d.state === "pending"));
      else
        verify(
          (event.source === "review" ||
            (affected.has(d.uuid) && d.state === "pending")) &&
            d.versionId === prior?.versionId &&
            d.state !== prior.review,
        );
      heads.set(d.uuid, {
        version,
        versionId: d.versionId,
        review: d.state,
        recorded: event,
      });
    }
    parent = event;
    events.set(event.id, event);
  }
  verify((parent?.id ?? null) === p.headRevisionId);
  if (!p.brief) return verify(!parent);
  verify(
    (!intake || intake.description === p.brief.original_description) &&
      parent?.briefId === p.brief.brief_id &&
      parent.mode === p.brief.mode &&
      active.size === p.identities.length,
  );
  for (const item of p.identities) {
    const head = heads.get(item.uuid);
    verify(
      active.get(item.apiId) === item.uuid &&
        head?.review === item.review &&
        equal(head.version, snapshot(p.brief, item)),
    );
  }
  verify(
    questions.size === p.brief.clarification_questions.length &&
      p.brief.clarification_questions.every((q) =>
        equal(q, questions.get(q.id)),
      ),
  );
}

export function restoreSnapshot(
  p: Project,
  eventId: string,
  uuid: string,
): Project {
  const target = p.history
    .find((e) => e.id === eventId)
    ?.versions.find((v) => v.uuid === uuid);
  const item = p.identities.find((i) => i.uuid === uuid);
  if (!item || !target || !p.brief)
    throw Error("This version belongs to an earlier analysis.");
  const b = structuredClone(p.brief);
  const r = structuredClone(target.requirement);
  // Keep the comparison independent of edits to the cloned questions below.
  const prior = snapshot(p.brief, item);
  b.requirements = b.requirements.map((v) => (v.id === r.id ? r : v));
  const appended: Brief["confirmed_answers"] = [];
  const reopen = new Set<string>();
  const resolve = new Set<string>();
  for (const q of b.clarification_questions) {
    const old = target.questions.find((t) => t.id === q.id);
    if (!old || old.user_answer === q.user_answer) continue;
    q.user_answer = old.user_answer;
    q.status = old.status;
    if (q.user_answer !== null) {
      appended.push({ question_id: q.id, answer: q.user_answer });
      q.related_gap_ids.forEach((id) => resolve.add(id));
    } else {
      // The API uses the last answer as active. Earlier answers stay in the event log.
      b.confirmed_answers = b.confirmed_answers.filter(
        (a) => a.question_id !== q.id,
      );
      q.related_gap_ids.forEach((id) => reopen.add(id));
    }
  }
  b.confirmed_answers.push(...appended);
  if (b.confirmed_answers.length > 100)
    throw Error(
      "Restoring would exceed the API limit of 100 answers. Your history is unchanged.",
    );
  const allGaps = [...b.gaps, ...p.resolvedGaps];
  const active = new Set(b.gaps.map((g) => g.id));
  for (const id of resolve) {
    if (
      !b.clarification_questions.some(
        (q) => q.status === "open" && q.related_gap_ids.includes(id),
      )
    )
      active.delete(id);
  }
  for (const id of [...reopen, ...target.gapIds]) active.add(id);
  b.gaps = allGaps.filter((g) => active.has(g.id));
  if (b.gaps.length > 100)
    throw Error("Restoring would exceed the limit of 100 open gaps.");
  if (equal(prior, snapshot(b, item)))
    throw Error("This version already matches the current requirement.");
  b.user_corrections = b.user_corrections.filter(
    (c) => c.requirement_id !== r.id,
  );
  if (r.user_corrected_category)
    b.user_corrections.push({
      requirement_id: r.id,
      corrected_category: r.user_corrected_category,
      reason: r.user_correction_reason,
    });
  const s = b.summary;
  s.by_effective_category = {};
  for (const req of b.requirements) {
    const key = req.effective_category;
    s.by_effective_category[key] = (s.by_effective_category[key] ?? 0) + 1;
  }
  s.disagreement_count = b.requirements.filter(
    (v) => v.agreement_status === "disagree",
  ).length;
  s.needs_review_count = b.requirements.filter((v) => v.needs_review).length;
  s.user_override_count = b.user_corrections.length;
  s.gap_count = b.gaps.length;
  b.unresolved_questions_count = s.open_questions_count =
    b.clarification_questions.filter((q) => q.status === "open").length;
  s.answered_questions_count =
    b.clarification_questions.length - s.open_questions_count;
  const next = {
    ...p,
    brief: b,
    resolvedGaps: allGaps.filter((g) => !active.has(g.id)),
  };
  return record(
    p,
    next,
    "restore",
    `Restored ${item.displayId} from a previous version. Review required.`,
    { eventId, uuid },
    appended,
  );
}
