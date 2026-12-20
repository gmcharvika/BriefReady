import { useMemo } from "react";
import type { Project } from "./projectTypes";
import { quality } from "./quality";

export function Readiness({
  project,
  go,
}: {
  project: Project;
  go: (page: number, target?: string) => void;
}) {
  const { rows, questions } = useMemo(
    () => quality(project),
    [project.brief, project.history, project.dismissals],
  );
  const pending = rows.filter((r) => r.review === "pending").length;
  const uncovered = rows.filter((r) => !r.covered).length;
  return (
    <section aria-label="Current brief readiness" className="readiness">
      <strong>Current brief · {rows.length} requirements</strong>
      <button onClick={() => go(2, "open")}>
        {questions.length} open{" "}
        {questions.length === 1 ? "question" : "questions"}
      </button>
      <button onClick={() => go(7, "#pending")}>
        {pending} awaiting review
      </button>
      <button onClick={() => go(7, "#coverage")}>
        {uncovered} without test coverage
      </button>
    </section>
  );
}
