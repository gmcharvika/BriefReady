import { useWords } from "./language";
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
  const w = useWords();
  const { rows, questions } = useMemo(
    () => quality(project),
    [project.brief, project.history, project.dismissals],
  );
  const pending = rows.filter((r) => r.review === "pending").length;
  const uncovered = rows.filter((r) => !r.covered).length;
  return (
    <section aria-label={w("Current brief readiness")} className="readiness">
      <strong>
        {w("Current brief ·")} {rows.length} requirements
      </strong>
      <button onClick={() => go(2, "open")}>
        {questions.length} open{" "}
        {questions.length === 1 ? "question" : "questions"}
      </button>
      <button onClick={() => go(7, "#pending")}>
        {pending} {w("awaiting review")}
      </button>
      <button onClick={() => go(7, "#coverage")}>
        {uncovered} {w("without test coverage")}
      </button>
    </section>
  );
}
