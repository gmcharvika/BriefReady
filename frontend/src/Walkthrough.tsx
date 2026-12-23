import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, ArrowUpRight, RotateCcw } from "lucide-react";
import { useWords } from "./language";
import { littleOven } from "./samples";
import { caseData, suggestCase } from "./cases";
import { incomplete } from "./guidance";
import type { Project } from "./projectTypes";
import "./walkthrough.css";

export function practiceTarget(p: Project, page: number) {
  const rows = p.brief?.requirements;
  if (page === 1) return rows?.find((r) => /phones/i.test(r.text))?.id ?? "";
  if (page === 8) {
    const order = rows?.find((r) => /order customized/i.test(r.text));
    return p.identities.find((i) => i.apiId === order?.id)?.uuid ?? "";
  }
  if (page === 2) return "/" + (p.brief?.clarification_questions[0]?.id ?? "");
  return "";
}

type Stop = {
  phase: number;
  page: number;
  anchor: string;
  title: string;
  text: string;
  wait?: boolean;
};
function stops(
  p: Project,
  ready: boolean,
  step: number,
  w: (label: string) => string,
): Stop[] {
  const loaded = p.draft.text === littleOven.text;
  const b = p.brief;
  const q = b?.clarification_questions[0];

  const saved = q?.status === "answered";
  const reviewed = p.identities.some((i) => i.review !== "pending");
  const cases = step === 7 || step === 8 ? caseData(p) : undefined;
  const criterion = cases?.available[0];
  const canSuggest =
    cases &&
    criterion &&
    suggestCase(
      criterion.content,
      cases.evidence(criterion.requirements[0]).version.requirement.text,
    );
  return [
    {
      phase: 1,
      page: 0,
      anchor: loaded ? "description" : "sample",
      title: loaded ? "Read the bakery’s request" : "Try Little Oven",
      wait: !loaded,
      text: loaded
        ? "Look for what the baker needs. Customers want to order cakes, and the baker sometimes needs to pause orders."
        : "Choose Try Little Oven to load a bakery’s request. This temporary practice project keeps your workspace safe. Exit restores it.",
    },
    {
      phase: 2,
      page: 0,
      anchor: "mode",
      title: "Check the analysis mode",
      text: "Offline Demo uses rules to find requirements and a trained model to predict categories. Practice stays offline.",
    },
    {
      phase: 2,
      page: 0,
      anchor: "analyze",
      title: "Extract requirements",
      wait: !b,
      text: b
        ? "Your analysis is already here. Next returns to its results."
        : ready
          ? "Select " +
            w("Analyze Requirements") +
            ". This breaks the description into individual statements you can check."
          : "Reconnect to the local backend to analyze. Your workspace is still safe.",
    },
    {
      phase: 3,
      page: 1,
      anchor: "prediction",
      title: "Check a prediction",
      text: "Ordering cakes is a Functional Requirement (an action). Ease of use is a Non-Functional Requirement (a quality). Compare the trained model\u2019s suggestion with the original words. Matching labels can still be wrong.",
    },
    {
      phase: 3,
      page: 1,
      anchor: "review",
      title: reviewed ? "Review recorded" : "Make your own decision",
      wait: !reviewed,
      text: reviewed
        ? "Reviewed means checked. Approval is a separate decision. Later changes may require another review."
        : "For ease of use, consider US (Usability). To change a label, use " +
          w("Correct category") +
          " and " +
          w("Apply correction") +
          ". Select " +
          w("Mark reviewed") +
          " once checked. Approval is separate.",
    },
    {
      phase: 4,
      page: 2,
      anchor: "question",
      title: "Read " + (q?.id ?? "the question"),
      text: "A clarification asks about a missing detail. Consider who should see a customer’s cake order. That’s an example. Decide what matters to this bakery.",
    },
    {
      phase: 4,
      page: 2,
      anchor: saved ? "question" : "answer",
      title: saved ? "Answer recorded" : "Write your own answer",
      wait: !saved,
      text: saved
        ? "Your answer is now part of the brief. Check affected requirements again if the answer changes their meaning."
        : "Type your decision, then select Submit answers. Replace any marked parts of a suggestion. You can skip this step to leave the question open.",
    },
    {
      phase: 5,
      page: 8,
      anchor: "criterion",
      title: "Define success",
      text: canSuggest
        ? "A saved acceptance criterion describes what to check. Next opens " +
          w("Test Case Studio") +
          "."
        : "An acceptance criterion says when a requirement is met. Try " +
          w("Generate draft") +
          ". Fill in " +
          w("Condition") +
          ", check " +
          w("Expected result") +
          " and save the draft.",
    },
    {
      phase: 5,
      page: 11,
      anchor: "test",
      title: "Design a test case",
      text: canSuggest
        ? "A test describes a starting point (Given), action (When) and expected result (Then). Try Suggest to inspect the steps. Saving a draft doesn’t run a test."
        : "A test checks a rule using Given, When and Then. Go Back and save a complete criterion to try a suggestion, or continue to the brief.",
    },
    {
      phase: 6,
      page: 3,
      anchor: "preview",
      title: "Preview the SRS",
      text: "The Software Requirements Specification (SRS) brings your requirements and decisions together. Check open questions and pending approvals before sharing a draft.",
    },
    {
      phase: 6,
      page: 3,
      anchor: "exports",
      title: "Share the brief",
      text: "Choose a format to export the preview if you like. Use Save project for an editable copy. Exiting discards practice changes and restores your workspace.",
    },
  ];
}

type Props = {
  project: Project;
  step: number;
  page: number;
  ready: boolean;
  move: (index: number, page: number) => void;
  exit: () => void;
  restart: () => void;
};

function reveal(target: HTMLElement, focus: boolean) {
  if (focus) {
    if (target.tabIndex < 0 && !target.hasAttribute("tabindex"))
      target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  target.scrollIntoView({
    block: target.offsetHeight > innerHeight * 0.45 ? "start" : "center",
    behavior: "instant",
  });
}

export function Walkthrough({
  project,
  step,
  page,
  ready,
  move,
  exit,
  restart,
}: Props) {
  const panel = useRef<HTMLElement>(null);
  const [missing, setMissing] = useState(false);
  const w = useWords();
  const list = stops(project, ready, step, w);
  const current = list[step];
  const anchor = current?.anchor;
  const away = current && page !== current.page;

  const jump = (index: number) => move(index, list[index]?.page ?? page);

  useLayoutEffect(() => {
    const card = panel.current!;
    const size = () =>
      document.documentElement.style.setProperty(
        "--walk-height",
        card.offsetHeight + 36 + "px",
      );
    size();
    const observer = new ResizeObserver(size);
    observer.observe(card);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--walk-height");
    };
  }, []);
  useLayoutEffect(() => {
    const card = panel.current!;
    card.focus({ preventScroll: true });
    card.scrollTop = 0;
    if (!anchor || away) return;
    let active: HTMLElement | null = null;
    function refresh() {
      const target = document.querySelector<HTMLElement>(
        '[data-walk="' + anchor + '"]',
      );
      setMissing(!target);
      if (target === active) return;
      active?.classList.remove("walk-highlight");
      active = target;
      if (active) {
        active.classList.add("walk-highlight");
        reveal(active, false);
      }
    }
    refresh();
    const observer = new MutationObserver(refresh);
    observer.observe(document.getElementById("work")!, {
      childList: true,
      subtree: true,
    });
    return () => {
      observer.disconnect();
      active?.classList.remove("walk-highlight");
    };
  }, [step, anchor, away]);

  const blocked = away || missing;
  const early =
    (step === 0 && !project.draft.text) || (step === 2 && !project.brief);
  const reviewing = page === 1 && !blocked && current;
  const Arrow = reviewing ? ArrowUpRight : ArrowUp;
  const answer =
    project.notes[project.brief?.clarification_questions[0]?.id ?? ""];
  const submit = anchor === "answer" && answer?.trim() && !incomplete(answer);
  function show() {
    const el = document.querySelector<HTMLElement>(
      '[data-walk="' + (submit ? "submit" : anchor) + '"]',
    );
    if (el) reveal(el, true);
    else jump(step);
  }
  return (
    <aside
      aria-label="Little Oven walkthrough"
      className={reviewing ? "walk-card beside-review" : "walk-card"}
      tabIndex={-1}
      ref={panel}
    >
      <div className="walk-head">
        <strong>
          {current ? "Step " + current.phase + " of 6" : "Little Oven"}
        </strong>
        <button onClick={restart} title="Restart practice">
          <RotateCcw />
          Restart
        </button>
        <button onClick={exit}>Exit</button>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <h2>{current?.title ?? "Walkthrough complete"}</h2>
        <p>
          {!current
            ? "You’ve reached the end. Skipped items remain open. Exit to return to your workspace or restart with a fresh example."
            : blocked
              ? "The highlighted control isn’t available here. Return to this step to reset the view, or skip it."
              : current.text}
        </p>
      </div>
      {current ? (
        <div className="walk-controls">
          <button disabled={!step} onClick={() => jump(step - 1)}>
            Back
          </button>
          <button
            title={
              early
                ? "Skip the walkthrough and return to your workspace"
                : "Skip this step"
            }
            onClick={() => (early ? exit() : jump(step + 1))}
          >
            {early ? "Skip tour" : "Skip"}
          </button>
          {blocked ? (
            <button className="primary" onClick={() => jump(step)}>
              Return to step
            </button>
          ) : (
            <>
              <button
                onClick={show}
                aria-label={
                  submit ? "Show submit answers" : "Show highlighted control"
                }
              >
                <Arrow />
                {submit ? "Show submit" : "Show"}
              </button>
              <button
                className="primary"
                disabled={current.wait}
                onClick={() => jump(step + 1)}
              >
                {step === list.length - 1 ? "Finish" : "Next"}
              </button>
            </>
          )}
        </div>
      ) : (
        <button className="primary" onClick={exit}>
          Return to workspace
        </button>
      )}
    </aside>
  );
}
