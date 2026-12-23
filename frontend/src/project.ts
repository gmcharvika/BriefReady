import {
  containsDemoCode,
  modeOf,
  type Analyze,
  type Brief,
  type Clarify,
} from "./api";
import {
  record,
  checkHistory,
  restoreSnapshot,
  freezeHistory,
} from "./revisions";
import { incomplete } from "./guidance";
import { validAnswers, steps, needsReview, reviewText } from "./intake";
import { plainText, validDocument } from "./documentSource";
import { validDismissals } from "./quality";
import schema from "./project.schema.json";
import type { EntityEdit, EntityReview, TestResult } from "./projectTypes";
import { names, type Project, type VerifiedRequirement } from "./projectTypes";

export const fileLimit = 4 * 1024 * 1024;
const invalid = "Invalid project data. Check the file or use an earlier copy.";
const oversized =
  "This change would exceed the 4 MiB project limit. No history was removed. Keep your existing copy or start a separate project.";
const stale =
  "The project changed during the request. Your current work is unchanged.";
function check(ok: unknown, message = invalid): asserts ok {
  if (!ok) throw Error(message);
}

// Interpret only the closed, generated schema vocabulary. No runtime code generation.
type Rule = {
  $ref?: string;
  type?: string;
  const?: unknown;
  enum?: string[];
  anyOf?: Rule[];
  properties?: Record<string, Rule>;
  additionalProperties?: Rule | false;
  items?: Rule;
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  maxProperties?: number;
};
const defs: Record<string, Rule> = schema.$defs as Record<string, Rule>;
const safeKey = (key: string) =>
  !Object.hasOwn(Object.prototype, key) && key !== "prototype";
function matches(value: unknown, rule: Rule): boolean {
  if (rule.$ref) return matches(value, defs[rule.$ref.slice(8)]);
  if (rule.anyOf) return rule.anyOf.some((r) => matches(value, r));
  if ("const" in rule) return value === rule.const;
  switch (rule.type) {
    case "null":
      return value === null;
    case "boolean":
      return typeof value === "boolean";
    case "integer":
      return Number.isSafeInteger(value);
    case "string": {
      if (typeof value !== "string" || value.length > 24000) return false;
      const n = Array.from(value).length;
      return (
        n >= (rule.minLength ?? 0) &&
        n <= (rule.maxLength ?? 12000) &&
        (!rule.enum || rule.enum.includes(value)) &&
        (!rule.pattern || new RegExp(rule.pattern, "u").test(value))
      );
    }
    case "array":
      return (
        Array.isArray(value) &&
        value.length >= (rule.minItems ?? 0) &&
        value.length <= (rule.maxItems ?? 100) &&
        !!rule.items &&
        value.every((v) => matches(v, rule.items!))
      );
    case "object": {
      if (!value || typeof value !== "object" || Array.isArray(value))
        return false;
      const entries = Object.entries(value);
      const props = rule.properties;
      if (props)
        return (
          entries.length === Object.keys(props).length &&
          entries.every(
            ([k, v]) => Object.hasOwn(props, k) && matches(v, props[k]),
          )
        );
      const extra = rule.additionalProperties;
      return (
        !!extra &&
        entries.length <= (rule.maxProperties ?? 100) &&
        entries.every(([k, v]) => safeKey(k) && matches(v, extra))
      );
    }
    default:
      return false;
  }
}

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const display = (n: number) => "REQ-" + String(n).padStart(3, "0");
function unique(ids: string[]) {
  const values = new Set(ids);
  check(
    values.size === ids.length &&
      ids.every(
        (id) =>
          safeKey(id) &&
          !/\s/u.test(id) &&
          [...id].every((ch) => ch.charCodeAt(0) >= 32),
      ),
  );
  return values;
}
function links(ids: string[], valid: Set<string>) {
  unique(ids);
  check(ids.every((id) => valid.has(id)));
}

function provenance(r: VerifiedRequirement, mode: Brief["mode"]) {
  const ml = r.ml_prediction.predicted_label;
  const ai = r.gemini_suggested_category;
  const user = r.user_corrected_category;
  check(
    (mode === "live_gemini") === !!ai &&
      (mode === "offline_demo") === !!r.demo_suggested_category,
  );
  check(
    r.ml_prediction.predicted_name === names[ml] &&
      r.gemini_suggested_category_name === (ai ? names[ai] : null) &&
      r.effective_category === (user ?? ml) &&
      r.effective_category_name === names[r.effective_category],
  );
  check(
    r.agreement_status ===
      (user
        ? "user_override"
        : !ai
          ? "ml_only"
          : ml === ai
            ? "agree"
            : "disagree"),
  );
  check(
    r.needs_review ===
      (r.status === "needs_clarification" || (!user && ai !== ml)),
  );
}

function validateBrief(b: Brief, archived: Brief["gaps"] = []) {
  check(
    b.original_description.trim().length >= 10 &&
      b.brief_id.trim() &&
      b.is_simulated === (b.mode === "offline_demo") &&
      (b.mode === "live_gemini"
        ? b.ai_provider_model?.trim()
        : b.ai_provider_model === null),
  );
  const req = unique(b.requirements.map((r) => r.id));
  const gaps = [...b.gaps, ...archived];
  const gapIds = unique(gaps.map((g) => g.id));
  const questions = unique(b.clarification_questions.map((q) => q.id));
  for (const g of gaps) links(g.related_requirement_ids, req);
  const latest = new Map<string, string>();
  for (const a of b.confirmed_answers) {
    check(questions.has(a.question_id) && a.answer.trim());
    latest.set(a.question_id, a.answer);
  }
  for (const q of b.clarification_questions) {
    links(q.related_requirement_ids, req);
    links(q.related_gap_ids, gapIds);
    check(
      q.user_answer === (latest.get(q.id) ?? null) &&
        (q.status === "answered") === latest.has(q.id),
    );
  }
  links(
    b.user_corrections.map((c) => c.requirement_id),
    req,
  );
  const counts = new Map<string, number>();
  for (const r of b.requirements) {
    provenance(r, b.mode);
    const correction = b.user_corrections.find(
      (c) => c.requirement_id === r.id,
    );
    check(
      (correction?.corrected_category ?? null) === r.user_corrected_category &&
        (correction?.reason ?? null) === r.user_correction_reason,
    );
    counts.set(
      r.effective_category,
      (counts.get(r.effective_category) ?? 0) + 1,
    );
  }
  const s = b.summary;
  check(
    s.total_requirements === req.size &&
      s.gap_count === b.gaps.length &&
      s.answered_questions_count === latest.size &&
      s.open_questions_count === questions.size - latest.size &&
      b.unresolved_questions_count === s.open_questions_count &&
      s.user_override_count === b.user_corrections.length &&
      s.disagreement_count ===
        b.requirements.filter((r) => r.agreement_status === "disagree")
          .length &&
      s.needs_review_count ===
        b.requirements.filter((r) => r.needs_review).length &&
      counts.size === Object.keys(s.by_effective_category).length &&
      [...counts].every(([code, n]) => s.by_effective_category[code] === n),
  );
}

export function emptyProject(): Project {
  const now = new Date().toISOString();
  return {
    format: "BriefReady Project",
    schemaVersion: 9,
    report: null,
    dismissals: [],
    document: null,
    discovery: null,
    history: [],
    headRevisionId: null,
    projectId: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    name: "",
    draft: { name: "", text: "", mode: "demo" },
    brief: null,
    initial: null,
    addedOriginals: [],
    resolvedGaps: [],
    nextNumber: 1,
    identities: [],
    notes: {},
    corrections: {},
  };
}

function sameSource(first: Brief, current: Brief) {
  check(
    first.brief_id === current.brief_id &&
      first.mode === current.mode &&
      first.original_description === current.original_description,
  );
  for (const old of first.requirements)
    check(
      current.requirements.find((r) => r.id === old.id)?.source_excerpt ===
        old.source_excerpt,
    );
  for (const old of first.clarification_questions) {
    const q = current.clarification_questions.find((v) => v.id === old.id);
    check(
      q &&
        q.question === old.question &&
        q.reason === old.reason &&
        JSON.stringify(q.related_requirement_ids) ===
          JSON.stringify(old.related_requirement_ids) &&
        JSON.stringify(q.related_gap_ids) ===
          JSON.stringify(old.related_gap_ids),
    );
  }
}

export function validate(value: unknown): asserts value is Project {
  check(matches(value, schema as Rule));
  const p = value as Project;
  validateBase(p);
  checkHistory(p, provenance);
  check(validDismissals(p));
}

function validateBase(p: Project) {
  if (p.report)
    check(new Set(p.report.sections).size === p.report.sections.length);
  if (p.document) {
    const { active, preview } = p.document;
    check(!(active && p.discovery?.active));
    if (preview)
      check(validDocument(preview.source) && plainText(preview.text));
  }
  if (p.discovery) {
    const { step, answers } = p.discovery;
    check(step >= 0 && step <= steps.length && validAnswers(answers));
  }
  check(
    [p.createdAt, p.updatedAt].every(
      (t) => Number.isFinite(Date.parse(t)) && new Date(t).toISOString() === t,
    ),
  );
  const uuids = [p.projectId, ...p.identities.map((r) => r.uuid)];
  unique(uuids);
  check(
    uuids.every((id) => uuid.test(id)) &&
      p.nextNumber > p.identities.length &&
      p.nextNumber < 1e9,
  );
  const req = unique(p.identities.map((i) => i.apiId));
  p.identities.forEach((i, j) =>
    check(i.displayId === display(p.nextNumber - req.size + j)),
  );
  links(Object.keys(p.corrections), req);
  links(
    Object.keys(p.notes),
    new Set(p.brief?.clarification_questions.map((q) => q.id)),
  );
  if (!p.brief) {
    check(
      !p.initial &&
        !req.size &&
        !p.addedOriginals.length &&
        !p.resolvedGaps.length &&
        !p.name &&
        p.nextNumber === 1,
    );
    return;
  }
  const b = p.brief;
  check(p.initial && p.name.trim());
  validateBrief(p.initial);
  validateBrief(b, p.resolvedGaps);
  sameSource(p.initial, b);
  const knownGaps = new Set([...p.resolvedGaps, ...b.gaps].map((g) => g.id));
  links(
    p.initial.gaps.map((g) => g.id),
    knownGaps,
  );
  const first = [...p.initial.requirements, ...p.addedOriginals];
  check(req.size === b.requirements.length && first.length === req.size);
  links(
    first.map((r) => r.id),
    req,
  );
  for (const r of first) {
    provenance(r, b.mode);
    check(
      b.requirements.find((v) => v.id === r.id)?.source_excerpt ===
        r.source_excerpt,
    );
  }
  check(
    !p.initial.confirmed_answers.length && !p.initial.user_corrections.length,
  );
}

export function checkSafeText(text: string) {
  check(
    !containsDemoCode(text) &&
      !/AIza[\w-]{35}|Bearer\s+[\w.-]{16,}|(?:api[_-]?key|access[_-]?token)\s*[:=]\s*[\w.-]{12,}/i.test(
        text,
      ),
    "Possible credential in project text. Remove it before saving.",
  );
}

function checkedText(p: Project) {
  const text = JSON.stringify(p);
  checkSafeText(text);
  check(new Blob([text]).size <= fileLimit, oversized);
  return text;
}

export function serialize(p: Project) {
  validate(p);
  return checkedText(p);
}

// Validate the original file and revision chain before changing the active brief.
// Keep incomplete answers in the original revisions, never in provider history.
function reopenIncomplete(p: Project): Project {
  if (!p.brief?.confirmed_answers.some((a) => incomplete(a.answer))) return p;
  const b = structuredClone(p.brief);
  const notes = { ...p.notes };
  const reopened = new Set<string>();
  const gaps = new Set<string>();
  for (const q of b.clarification_questions) {
    if (!incomplete(q.user_answer)) continue;
    if (!(q.id in notes)) notes[q.id] = q.user_answer;
    reopened.add(q.id);
    q.related_gap_ids.forEach((id) => gaps.add(id));
    q.user_answer = null;
    q.status = "open";
  }
  // The API activates the last entry per question. Never silently reactivate
  // an older decision when the latest one is incomplete.
  b.confirmed_answers = b.confirmed_answers.filter(
    (a) => !reopened.has(a.question_id) && !incomplete(a.answer),
  );
  if (!reopened.size) return { ...p, brief: b };
  // Keep overflow evidence archived if the brief is already at the API limit.
  const restored = p.resolvedGaps
    .filter((g) => gaps.has(g.id))
    .slice(0, 100 - b.gaps.length);
  b.gaps.push(...restored);
  b.summary.gap_count = b.gaps.length;
  b.unresolved_questions_count = b.summary.open_questions_count =
    b.clarification_questions.filter((q) => q.status === "open").length;
  b.summary.answered_questions_count =
    b.clarification_questions.length - b.unresolved_questions_count;
  return record(
    p,
    {
      ...p,
      brief: b,
      notes,
      resolvedGaps: p.resolvedGaps.filter((g) => !restored.includes(g)),
    },
    "clarification",
    "Reopened incomplete answers with unresolved placeholders. Original answers remain in history.",
  );
}

export async function openFile(
  file: Blob,
  onReopened?: () => void,
): Promise<Project> {
  const original = await readProject(file);
  const project = reopenIncomplete(original);
  if (project !== original) validate(project);
  if (project.headRevisionId !== original.headRevisionId) onReopened?.();
  return project;
}

async function readProject(file: Blob): Promise<Project> {
  check(file.size <= fileLimit, oversized);
  let value: unknown;
  try {
    value = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      ),
    );
  } catch {
    throw Error(
      "Cannot read this file. Choose a valid BriefReady project JSON file.",
    );
  }
  check(
    value &&
      typeof value === "object" &&
      "format" in value &&
      value.format === "BriefReady Project",
    "Choose a .briefready.json project. A final brief export cannot restore your workspace.",
  );
  check(
    "schemaVersion" in value &&
      (value.schemaVersion === 1 ||
        value.schemaVersion === 2 ||
        value.schemaVersion === 3 ||
        value.schemaVersion === 4 ||
        value.schemaVersion === 5 ||
        value.schemaVersion === 6 ||
        value.schemaVersion === 7 ||
        value.schemaVersion === 8 ||
        value.schemaVersion === 9),
    "Unsupported project version. Open it with a compatible version of BriefReady.",
  );
  // Earlier files cannot claim answer provenance. Only upgrade the parsed copy.
  if (
    value.schemaVersion < 8 &&
    "history" in value &&
    Array.isArray(value.history)
  ) {
    for (const event of value.history) {
      const c = event?.change?.content;
      check(
        event?.source !== "application" && event?.change?.action !== "apply",
      );
      if (c?.kind === "impact") {
        check(!("operation" in c));
        c.operation = "preview";
      }
      if (value.schemaVersion < 7 && c?.kind === "criterion") {
        check(!("answerIds" in c));
        c.answerIds = [];
      }
    }
  }
  if (value.schemaVersion < 9) check(!("report" in value));
  if (value.schemaVersion < 6) check(!("dismissals" in value));
  if (value.schemaVersion < 5) check(!("document" in value));
  if (value.schemaVersion < 4) check(!("discovery" in value));
  if (value.schemaVersion === 1) {
    // Stage 8B had exactly these fields, without the two history keys.
    const properties: Record<string, Rule> = {
      ...(schema.properties as Record<string, Rule>),
      schemaVersion: { const: 1 },
    };
    delete properties.report;
    delete properties.dismissals;
    delete properties.document;
    delete properties.discovery;
    delete properties.history;
    delete properties.headRevisionId;
    check(matches(value, { type: "object", properties }));
    const legacy = value as unknown as Omit<
      Project,
      | "report"
      | "dismissals"
      | "schemaVersion"
      | "history"
      | "headRevisionId"
      | "discovery"
      | "document"
    >;
    const base: Project = {
      ...legacy,
      schemaVersion: 9,
      report: null,
      dismissals: [],
      document: null,
      discovery: null,
      headRevisionId: null,
      history: [],
    };
    validateBase(base);
    const migrated = record(
      base,
      base,
      "import",
      "Imported version 1 state. Earlier changes and review dates were not recorded.",
      undefined,
      base.brief?.confirmed_answers,
    );
    serialize(migrated);
    return migrated;
  }
  if (value.schemaVersion === 2 || value.schemaVersion === 3) {
    const v2 = value.schemaVersion === 2;
    check("history" in value && Array.isArray(value.history));
    const history = value.history.map((entry: unknown) => {
      check(
        entry &&
          typeof entry === "object" &&
          !Array.isArray(entry) &&
          !("intake" in entry) &&
          (!v2 ||
            (!("change" in entry) &&
              "source" in entry &&
              entry.source !== "trace")),
      );
      return { ...entry, ...(v2 ? { change: null } : {}), intake: null };
    });
    const migrated = {
      ...value,
      history,
      schemaVersion: 9,
      report: null,
      dismissals: [],
      document: null,
      discovery: null,
    };
    validate(migrated);
    checkedText(migrated);
    freezeHistory(migrated.history);
    return migrated;
  }
  if (value.schemaVersion === 4) {
    const migrated = {
      ...value,
      schemaVersion: 9,
      report: null,
      dismissals: [],
      document: null,
    };
    validate(migrated);
    check(!migrated.history.some((e) => e.intake?.method === "document"));
    checkedText(migrated);
    freezeHistory(migrated.history);
    return migrated;
  }
  const current =
    value.schemaVersion === 5
      ? { ...value, schemaVersion: 9, report: null, dismissals: [] }
      : value.schemaVersion < 9
        ? { ...value, schemaVersion: 9, report: null }
        : value;
  validate(current);
  checkedText(current);
  freezeHistory(current.history);
  return current;
}

export function decide(
  p: Project,
  apiId: string,
  state: Project["identities"][number]["review"],
) {
  const item = p.identities.find((i) => i.apiId === apiId);
  check(item);
  if (item.review === state) return p;
  const identities = p.identities.map((i) =>
    i === item ? { ...i, review: state } : i,
  );
  const action =
    state === "approved"
      ? "Approved by user"
      : state === "pending"
        ? "Review withdrawn"
        : item.review === "approved"
          ? "Approval revoked"
          : "Marked reviewed";
  const updated = record(p, { ...p, identities }, "review", action);
  serialize(updated);
  return updated;
}

// Replacement payloads include all links, so relinking is a versioned edit.
// Creation always allocates an ID. Updates and reviews pin their exact target.
function commitChange(
  p: Project,
  change: EntityEdit | EntityReview | TestResult,
  reason: string,
) {
  check(p.brief && p.headRevisionId);
  const next = record(p, p, "trace", reason, undefined, [], change);
  serialize(next);
  return next;
}

export function createEntity(
  p: Project,
  data: Omit<EntityEdit, "uuid" | "previous">,
  reason: string,
) {
  return commitChange(
    p,
    { ...data, uuid: crypto.randomUUID(), previous: null },
    reason,
  );
}

export function editEntity(p: Project, data: EntityEdit, reason: string) {
  check(data.previous);
  return commitChange(p, data, reason);
}

export function reviewEntity(
  p: Project,
  decision: EntityReview,
  reason: string,
) {
  check("state" in decision);
  return commitChange(p, decision, reason);
}

export function recordTestResult(p: Project, result: TestResult) {
  check("outcome" in result);
  return commitChange(p, result, "Test execution recorded.");
}

export function restore(p: Project, eventId: string, uuid: string) {
  const next = reopenIncomplete(restoreSnapshot(p, eventId, uuid));
  serialize(next);
  return next;
}

// Each edit replaces the immutable project object. Never merge into a later head.
export function accept(
  current: Project,
  submitted: Project,
  data: Analyze | Clarify,
  result: Brief,
): Project {
  check(current === submitted, stale);
  check(
    matches(result, defs.BriefResponse),
    "Incomplete response. Your previous work is unchanged.",
  );
  check(
    result.original_description === data.project_description &&
      modeOf(result) === data.mode,
    stale,
  );
  const update = "brief_id" in data;
  if (!update && current.document?.active)
    check(
      current.document.preview?.text === data.project_description &&
        data.project_description.length <= 12000,
      stale,
    );
  if (!update && current.discovery?.active) {
    const d = current.discovery;
    check(
      d.step === steps.length &&
        !needsReview(d) &&
        reviewText(d) === data.project_description,
      stale,
    );
  }
  const prior = update ? current.brief : null;
  const notes = update ? { ...current.notes } : {};
  const corrections = update ? { ...current.corrections } : {};
  const archived = update ? [...current.resolvedGaps] : [];
  if (update) {
    check(prior && prior.brief_id === data.brief_id, stale);
    sameSource(prior, result);
    const history = [...prior.confirmed_answers, ...data.answers];
    check(
      history.length === result.confirmed_answers.length &&
        history.every(
          (a, i) =>
            a.question_id === result.confirmed_answers[i].question_id &&
            a.answer.trim() === result.confirmed_answers[i].answer,
        ),
      stale,
    );
    const expected = new Map(
      [...prior.user_corrections, ...data.corrections].map((c) => [
        c.requirement_id,
        c,
      ]),
    );
    check(
      expected.size === result.user_corrections.length &&
        result.user_corrections.every(
          (c) =>
            expected.get(c.requirement_id)?.corrected_category ===
              c.corrected_category &&
            expected.get(c.requirement_id)?.reason === c.reason,
        ),
      stale,
    );
    for (const a of data.answers) delete notes[a.question_id];
    for (const c of data.corrections) delete corrections[c.requirement_id];
    archived.push(
      ...prior.gaps.filter((g) => !result.gaps.some((v) => v.id === g.id)),
    );
  }
  let nextNumber = current.nextNumber;
  const identities = prior ? [...current.identities] : [];
  const addedOriginals = prior ? [...current.addedOriginals] : [];
  for (const r of result.requirements) {
    if (identities.some((item) => item.apiId === r.id)) continue;
    identities.push({
      apiId: r.id,
      displayId: display(nextNumber++),
      uuid: crypto.randomUUID(),
      review: "pending",
    });
    if (prior) addedOriginals.push(r);
  }
  const next: Project = {
    ...current,
    name: prior ? current.name : current.draft.name.trim(),
    brief: result,
    initial: prior ? current.initial : result,
    identities,
    nextNumber,
    notes,
    corrections,
    resolvedGaps: archived,
    addedOriginals,
  };
  const recorded = record(
    current,
    next,
    !update ? "analysis" : data.answers.length ? "clarification" : "correction",
    !update
      ? "Requirements extracted from the project description."
      : data.answers.length
        ? "source_model" in data ? "Answers recorded without changing requirement wording or closing gaps." : "Confirmed clarification answers applied."
        : data.corrections[0]?.reason || "Category corrected by user.",
    undefined,
    update ? data.answers : [],
  );
  serialize(recorded);
  return recorded;
}
