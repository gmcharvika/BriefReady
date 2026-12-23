import type { Project, ClarificationQuestion, GapIssue } from "./projectTypes";
import { quality, rules, type QualityRow } from "./quality";
import { traceIndex } from "./trace";

export const priorities = ["High", "Medium", "Low"] as const;
export const incomplete = (text?: string | null) =>
  !!text && /[⟦⟧]/u.test(text);

export const notificationQuestion = (text: string) =>
  /\b(notif\w*|alerts?|messages?)\b/i.test(text) &&
  /\b(how|channel|method|sms|email|whatsapp)\b/i.test(text);

function suggestion(
  q: ClarificationQuestion,
  rows: QualityRow[],
  gaps: GapIssue[],
  flags: Set<keyof typeof rules>,
) {
  if (notificationQuestion(q.question))
    return "Send notifications by \u27e6chosen method\u27e7.";
  if (
    /\b(pric\w*|costs?)\b/i.test(q.question) &&
    /\b(rules?|size|design|formula)\b/i.test(q.question)
  )
    return "The starting price is \u27e6amount and currency\u27e7. It changes by \u27e6rule for each option\u27e7.";
  if (/\bcustomi[sz]ation options\b/i.test(q.question))
    return "Customers can choose \u27e6available options\u27e7.";
  const topic = q.question + " " + gaps.map((g) => g.description).join(" ");
  function specific(text: string) {
    if (/\b(uptime|availability|downtime)\b/i.test(text))
      return "Availability should be at least ⟦percentage⟧ over ⟦period⟧, excluding ⟦agreed exceptions⟧.";
    if (/\b(concurrent|capacity|simultaneous|scale|scalability)\b/i.test(text))
      return "Support ⟦number⟧ simultaneous users performing ⟦task⟧ under ⟦conditions⟧.";
    if (
      /\b(fast|quickly|response time|latency|seconds|performance|how long|speed)\b/i.test(
        text,
      )
    )
      return "For ⟦task⟧, return results within ⟦time and unit⟧ under ⟦expected load⟧.";
    if (
      /\b(secure|security|access|permissions?|authori[sz]ed|privacy)\b/i.test(
        text,
      )
    )
      return "Allow ⟦role⟧ to ⟦action⟧ on ⟦data⟧ only when ⟦condition⟧.";
    if (/\b(who|actor|role|responsible)\b/i.test(text))
      return "⟦Person or service⟧ performs ⟦action⟧ when ⟦trigger⟧.";
    if (/\b(easy|intuitive|usability|user-friendly)\b/i.test(text))
      return "⟦User group⟧ can complete ⟦task⟧ with ⟦measurable limit on help, time or errors⟧.";
    if (/\b(platforms?|devices?|browsers?)\b/i.test(text))
      return "Support ⟦platforms and versions⟧ for ⟦users or tasks⟧.";
  }
  if (gaps.some((g) => g.kind === "contradiction") || flags.has("conflict"))
    return "Use ⟦chosen rule⟧ when ⟦condition⟧. The exception is ⟦exception, if any⟧.";
  return (
    specific(q.question) ??
    specific(topic) ??
    (rows.length === 1 ? specific(rows[0].r.text) : undefined) ??
    "My choice is \u27e6your decision\u27e7. It applies to \u27e6who or what this affects\u27e7."
  );
}

export function guidance(p: Project) {
  const b = p.brief;
  if (!b) return [];
  const { rows } = quality(p);
  const graph = traceIndex(p);
  const conflicts = new Set(
    [...graph.entities.values()].flatMap((e) =>
      !e.stale &&
      e.review === "approved" &&
      e.content.kind === "relationship" &&
      e.content.relation === "conflicts-with"
        ? e.requirements.map((r) => r.uuid)
        : [],
    ),
  );
  return b.clarification_questions
    .map((q) => {
      const gaps = b.gaps.filter((g) => q.related_gap_ids.includes(g.id));
      const links = [
        ...gaps,
        ...p.resolvedGaps.filter((g) => q.related_gap_ids.includes(g.id)),
      ];
      const related = rows.filter(
        (x) =>
          q.related_requirement_ids.includes(x.r.id) ||
          links.some((g) => g.related_requirement_ids.includes(x.r.id)),
      );
      const paths = graph.walk(related.map((x) => x.subject.uuid));
      const downstream = rows.filter(
        (x) => paths.has(x.subject.uuid) && !related.includes(x),
      );
      const flags = new Set(
        related.flatMap((x) =>
          x.findings.filter((f) => !f.dismissed).map((f) => f.record.rule),
        ),
      );
      const explicitConflict = related.some((x) =>
        conflicts.has(x.subject.uuid),
      );
      const severe = gaps.filter(
        (g) => g.severity === "high" || g.kind === "contradiction",
      );
      const medium = gaps.filter((g) => g.severity === "medium");
      const high =
        explicitConflict ||
        !!severe.length ||
        flags.has("conflict") ||
        downstream.length >= 2;
      const moderate =
        !!medium.length ||
        related.length > 1 ||
        downstream.length > 0 ||
        [...flags].some((k) => k !== "criteria");
      const priority = priorities[high ? 0 : moderate ? 1 : 2];
      const reasons: string[] = [];
      if (severe.length)
        reasons.push(
          "High severity or conflicting gap " +
            severe.map((g) => g.id).join(", "),
        );
      else if (medium.length)
        reasons.push(
          "Medium severity gap " + medium.map((g) => g.id).join(", "),
        );
      if (explicitConflict)
        reasons.push("An approved link identifies a conflict");
      if (related.length > 1)
        reasons.push("Shared by " + related.length + " requirements");
      if (downstream.length)
        reasons.push("Approved links reach " + downstream.length + " more");
      if (flags.size)
        reasons.push([...flags].map((k) => rules[k][0]).join(", "));
      if (priority === "Low")
        reasons.unshift(
          "No major gap, shared decision or wider impact detected",
        );
      return {
        q,
        related,
        downstream,
        priority,
        impact:
          explicitConflict ||
          flags.has("conflict") ||
          gaps.some((g) => g.kind === "contradiction")
            ? "Resolve the conflicting expectations before deciding what to test."
            : downstream.length
              ? "A change here could affect linked work. Check the related requirements before answering."
              : related.length > 1
                ? "One answer applies to several requirements. Check whether they need different exceptions."
                : flags.has("target")
                  ? "A measurable limit lets testers decide whether the result passes."
                  : related.length
                    ? "Clarify the expected behavior so it can be checked against the linked requirement."
                    : "Set the scope of this project decision before relying on it.",
        why: reasons.join(" · "),
        suggestion: suggestion(q, related, gaps, flags),
      };
    })
    .sort(
      (a, b) => priorities.indexOf(a.priority) - priorities.indexOf(b.priority),
    );
}
