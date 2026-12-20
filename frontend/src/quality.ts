import type {
  Project,
  Pin,
  QualityDismissal,
  VerifiedRequirement,
} from "./projectTypes";
import { coverage } from "./trace";

export const rules = {
  vague: [
    "Subjective wording",
    "Replace the subjective wording with an observable condition or example.",
  ],
  target: [
    "Missing target",
    "Ask what threshold, unit and operating conditions would make this pass.",
  ],
  compound: [
    "Several actions",
    "Could one action fail while the other passes? Consider separate requirements.",
  ],
  actor: [
    "Unclear actor",
    "Name the person, service or component responsible for this action.",
  ],
  action: [
    "Unclear action",
    "Describe the observable result using a specific verb and object.",
  ],
  duplicate: [
    "Possible duplicate",
    "Compare scope and exceptions before deciding whether to merge.",
  ],
  conflict: [
    "Different constraints",
    "Confirm which limit or permission applies, and under what conditions.",
  ],
  source: [
    "Unverified source",
    "Compare the excerpt with the submitted description and confirm the original wording.",
  ],
  criteria: [
    "Acceptance criteria needed",
    "Define a condition, an action and the expected result, then review the criterion.",
  ],
} as const;
type Rule = keyof typeof rules;
type Finding = {
  record: QualityDismissal;
  reason: string;
  dismissed: boolean;
  relatedId?: string;
};
const pinKey = (p: Pin) => JSON.stringify([p.uuid, p.versionId]);
export const findingKey = (d: QualityDismissal) =>
  JSON.stringify([d.rule, pinKey(d.subject), d.peer && pinKey(d.peer)]);
export function validDismissals(p: Project) {
  if (!p.dismissals.length) return true;
  const spans = new Map<string, { start: number; end: number }>();
  const current = new Map<string, { start: number; end: number }>();
  p.history.forEach((e, i) => {
    if (e.source === "analysis" || e.source === "import") {
      for (const span of current.values()) span.end = i;
      current.clear();
    }
    for (const v of e.versions) {
      const old = current.get(v.uuid);
      if (old) old.end = i;
      const span = { start: i, end: Infinity };
      current.set(v.uuid, span);
      spans.set(pinKey({ uuid: v.uuid, versionId: e.id }), span);
    }
  });
  const seen = new Set<string>();
  return p.dismissals.every((d) => {
    const key = findingKey(d),
      a = spans.get(pinKey(d.subject));
    if (!a || seen.has(key)) return false;
    seen.add(key);
    if (d.rule !== "duplicate" && d.rule !== "conflict") return d.peer === null;
    if (!d.peer || d.peer.uuid <= d.subject.uuid) return false;
    const b = spans.get(pinKey(d.peer));
    return !!b && a.start < b.end && b.start < a.end;
  });
}

const normalize = (s: string) => s.toLowerCase().replace(/\s+/gu, " ").trim();
const measurable =
  /\b\d+(?:[.,]\d+)?\s*(?:%|(?:ms|milliseconds?|seconds?|secs?|minutes?|mins?|hours?|days?|weeks?|months?|years?|(?:(?:concurrent|simultaneous|active)\s+)?(?:users?|sessions?|connections?|requests?)|transactions?|[kmgt]?b|fps|rps|tps|s)\b)/i;
export function wording(
  text: string,
  code: VerifiedRequirement["effective_category"],
) {
  const reasons: Partial<Record<Rule, string>> = {};
  const vague = text.match(
    /\b(?:fast|quick(?:ly)?|easy|easily|user[- ]friendly|intuitive|seamless(?:ly)?|reasonable|appropriate|efficient(?:ly)?|adequate|robust|sufficient|as soon as possible|etc|as needed|when necessary|timely|simple|minimal|nice|flexible|regularly|secure|reliable|responsive|smoothly|sometimes|usually|often|some|various|as appropriate|if possible|as required)\b/gi,
  );
  if (vague)
    reasons.vague =
      "Meaning depends on the reader: " + [...new Set(vague)].join(", ") + ".";
  if (
    (["PE", "A", "SC"].includes(code) ||
      /\b(?:fast|quickly|responsive|response time|latency|uptime|concurrent users|scalable|high availability|low delay|high throughput)\b/i.test(
        text,
      )) &&
    !measurable.test(text)
  )
    reasons.target =
      "Performance, capacity or availability is suggested, but no numeric target with a recognised unit was found.";
  const join = text.match(
    /\b(?:and|or|then)\s+(?:(?:the\s+)?[\w-]+\s+)?(?:(?:must|shall|can|should|will)\s+)?(?:create|send|notify|save|delete|update|edit|view|download|upload|print|publish|store|generate|validate|log|display|search|export|import|approve|reject|allow|encrypt|archive|reset|manage|read|write|share|track|cancel|remove|email|retrieve|return|show|record|process|filter|sort|add|modify|submit|sign in|register|reserve|borrow|renew|authenticate|verify|pay|book)s?\b/i,
  );
  if (join)
    reasons.compound =
      "A conjunction introduces another possible action: “" + join[0] + "”.";
  if (
    /^(?:shall|must|should|can|it|they|this|these|there|allow|enable|provide|support|display|send|save|create|delete|update|manage|ensure|show|store|process|generate|return|validate|export|upload|download|notify|record|encrypt)\b/i.test(
      text,
    ) ||
    (/\b(?:be|is|are)\s+(?:[\w-]+(?:ed|en)|sent)\b/i.test(text) &&
      !/\bby\b/i.test(text))
  )
    reasons.actor =
      "The opening or passive wording leaves responsibility unclear.";
  if (
    /\b(?:handle|manage|process|support|do|deal with)(?:s)?\s+(?:it|things|stuff|data|tasks|everything|information|requests)\b/i.test(
      text,
    ) ||
    /\b(?:shall|should|must|will|can)\s*(?:be\s*)?[.!?]*$/i.test(text) ||
    (!/\b(?:can|shall|should|must|will|is|are|has|allows?|needs?|requires?|provides?|supports?)\b/i.test(
      text,
    ) &&
      text.trim().split(/\s+/).length < 3)
  )
    reasons.action =
      "The wording is a fragment or uses a broad action without a specific outcome.";
  return reasons;
}
function signature(text: string) {
  const exact = normalize(text)
    .replace(/[.!?]+$/, "")
    .replace(/\b(shall|must)\b/g, "must");
  const shape = exact
    .replace(/\b(?:not|never)\s+/g, "")
    .replace(/\b\d+(?:[.,]\d+)?\b/g, "#")
    .replace(
      /\b(?:at least|at most|more than|less than|within|under|over)\b/g,
      "~",
    );
  return { exact, shape };
}
export function compareText(left: string, right: string) {
  const a = signature(left),
    b = signature(right);
  if (!a.exact || !b.exact) return;
  if (a.exact === b.exact) return "duplicate";
  if (a.shape === b.shape) return "conflict";
}

export function quality(p: Project) {
  const b = p.brief;
  const description = normalize(b?.original_description ?? "");
  const dismissed = new Set(p.dismissals.map(findingKey));
  const questions =
    b?.clarification_questions.filter((q) => q.status === "open") ?? [];
  const rows = coverage(p).map(
    ({
      uuid,
      versionId,
      apiId,
      displayId,
      source,
      review,
      criteria,
      covered,
    }) => {
      const r = b!.requirements.find((r) => r.id === apiId)!;
      const linked = questions.filter(
        (q) =>
          q.related_requirement_ids.includes(apiId) ||
          b!.gaps.some(
            (g) =>
              q.related_gap_ids.includes(g.id) &&
              g.related_requirement_ids.includes(apiId),
          ),
      );
      const excerpt = normalize(source);
      const sourced = !!excerpt && description.includes(excerpt);
      const reasons = wording(r.text, r.effective_category);
      if (!sourced)
        reasons.source = excerpt
          ? "The excerpt could not be matched in the submitted description."
          : "No source excerpt is recorded.";
      if (!criteria.length)
        reasons.criteria =
          "No approved, current acceptance criterion links to this revision. Draft or stale links do not count.";
      const findings: Finding[] = [];
      const subject = { uuid, versionId };
      for (const rule of Object.keys(reasons) as Rule[]) {
        const record = { rule, subject, peer: null };
        findings.push({
          record,
          reason: reasons[rule]!,
          dismissed: dismissed.has(findingKey(record)),
        });
      }
      return {
        subject,
        displayId,
        r,
        source,
        review,
        criteria,
        covered,
        sourced,
        linked,
        findings,
      };
    },
  );
  for (const [i, a] of rows.entries())
    for (const b of rows.slice(i + 1)) {
      const rule = compareText(a.r.text, b.r.text);
      if (!rule) continue;
      const [subject, peer] =
        a.subject.uuid < b.subject.uuid
          ? [a.subject, b.subject]
          : [b.subject, a.subject];
      const record: QualityDismissal = { subject, peer, rule };
      for (const [row, other] of [
        [a, b],
        [b, a],
      ]) {
        row.findings.push({
          relatedId: other.displayId,
          record,
          dismissed: dismissed.has(findingKey(record)),
          reason:
            (rule === "duplicate"
              ? "Matching wording after normalisation"
              : "Same wording except for numbers, limits or negation") +
            " · " +
            other.displayId +
            " — “" +
            other.r.text +
            "”",
        });
      }
    }
  const unlinked = questions.filter(
    (q) => !rows.some((row) => row.linked.includes(q)),
  );
  return { rows, questions, unlinked };
}
export type QualityRow = ReturnType<typeof quality>["rows"][number];
