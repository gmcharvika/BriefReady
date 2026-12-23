import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Compass,
  ChevronDown,
  Check,
  Search,
  X,
  ArrowRight,
} from "lucide-react";
import { plain } from "./vocabulary";
import type { Project } from "./projectTypes";
import {
  glossary,
  tips,
  searchIndex,
  recommendation,
  type Hit,
} from "./experience";
const preference = "briefready.experience.v1";

export function useGuidedExperience() {
  const [guide, setGuide] = useState(() => {
    try {
      return localStorage.getItem(preference) === "guided";
    } catch {
      return false;
    }
  });
  function toggle() {
    setGuide(!guide);
    try {
      localStorage.setItem(preference, guide ? "professional" : "guided");
    } catch {
      // The React preference still works for this visit.
    }
  }
  return { guide, toggle };
}

function ExperienceSelector({
  guide,
  toggle,
}: {
  guide: boolean;
  toggle: () => void;
}) {
  const choices = useRef<HTMLDetailsElement>(null);
  function close() {
    const menu = choices.current!;
    menu.open = false;
    menu.querySelector("summary")?.focus({ preventScroll: true });
  }
  return (
    <details
      ref={choices}
      className="experience-picker"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <summary
        className={guide ? "guided" : undefined}
        aria-label={guide ? "Experience: Guided" : "Experience: Professional"}
      >
        <Compass aria-hidden="true" /> {guide ? "Guided" : "Professional"}{" "}
        <ChevronDown aria-hidden="true" />
      </summary>
      <div role="group" aria-label="Experience">
        {[false, true].map((guided) => (
          <button
            key={String(guided)}
            type="button"
            aria-pressed={guide === guided}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              close();
              if (guide !== guided) toggle();
            }}
          >
            <span>
              {guided ? "Guided" : "Professional"}
              <small>
                {guided
                  ? "See plain-language explanations and next steps."
                  : "Keep technical terms and concise guidance."}
              </small>
            </span>
            {guide === guided && <Check aria-hidden="true" />}
          </button>
        ))}
      </div>
    </details>
  );
}

type Go = (page: number, target?: string) => void;
export function Help({
  project,
  go,
  save,
  open,
  guide,
  toggle,
}: {
  project: Project;
  go: Go;
  save: () => void;
  open: () => void;
  guide: boolean;
  toggle: () => void;
}) {
  const [mode, set] = useState<"search" | "terms">();
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.key.toLowerCase() !== "k" ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      set("search");
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  return (
    <div className="help-tools">
      <button
        aria-label="Search project and commands"
        aria-keyshortcuts="Control+k Meta+k"
        title="Search project and commands (Ctrl or Command + K)"
        onClick={() => set("search")}
      >
        <Search />
        Search <kbd>⌘ / Ctrl K</kbd>
      </button>
      <ExperienceSelector guide={guide} toggle={toggle} />
      <button title="Look up a term" onClick={() => set("terms")}>
        <BookOpen />
        Glossary
      </button>
      {mode && (
        <Palette
          key={mode}
          project={project}
          terms={mode === "terms"}
          guide={guide}
          close={() => set(undefined)}
          run={(hit) => {
            if (hit.page === -1) save();
            else if (hit.page === -2) open();
            else if (hit.page === -3) toggle();
            else if (hit.page === -4) set("terms");
            else go(hit.page, hit.target);
          }}
        />
      )}
    </div>
  );
}
function Palette({
  project,
  terms,
  guide,
  close,
  run,
}: {
  project: Project;
  terms: boolean;
  guide: boolean;
  close: () => void;
  run: (hit: Hit) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, type] = useState(""),
    [index, move] = useState(0),
    [limit, more] = useState(30);
  const hits = useMemo(
    () =>
      terms
        ? []
        : [
            ...[
              "Save project",
              "Open project",
              guide ? "Switch to Professional" : "Switch to Guided",
              "Open glossary",
            ].map((label, i) => ({
              label,
              kind: "Action",
              page: -i - 1,
              detail: "",
            })),
            ...searchIndex(project).map((h) =>
              guide && h.kind === "Page"
                ? {
                    ...h,
                    label: plain(h.label),
                    detail: h.label + " " + h.detail,
                  }
                : h,
            ),
          ],
    [project, guide, terms],
  );
  const needle = query.trim().toLowerCase();
  const preferred: Hit[] = [],
    other: Hit[] = [];
  for (const hit of hits) {
    const label = hit.label.toLowerCase();
    if (needle && label.startsWith(needle)) preferred.push(hit);
    else if (
      !needle ||
      (label + " " + hit.kind + " " + hit.detail).toLowerCase().includes(needle)
    )
      other.push(hit);
  }
  const matches = preferred.concat(other);
  if (!needle && !terms) {
    const home = matches.findIndex((item) => item.page === 0);
    if (home > 0) matches.unshift(...matches.splice(home, 1));
  }
  const definitions = glossary.filter((pair) =>
    pair.join(" ").toLowerCase().includes(needle),
  );
  const count = terms ? definitions.length : matches.length;
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector("input")?.focus();
    return () => d.close();
  }, []);
  useEffect(() => {
    ref.current
      ?.querySelector("#hit-" + index)
      ?.scrollIntoView({ block: "nearest" });
  }, [index, query]);
  function dismiss() {
    ref.current?.close();
    close();
  }
  function choose(hit: Hit) {
    dismiss();
    run(hit);
  }
  return (
    <dialog
      ref={ref}
      className="palette"
      aria-labelledby="palette-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <div className="palette-top">
        <h2 id="palette-title">
          {terms ? "Glossary" : "Search project and commands"}
        </h2>
        <button aria-label="Close" onClick={dismiss}>
          <X />
        </button>
      </div>
      <input
        aria-label={
          terms ? "Find a term" : "Find a page, action or project record"
        }
        placeholder={
          terms ? "Try coverage or F1" : "Search by ID, wording or action"
        }
        autoComplete="off"
        value={query}
        onChange={(e) => {
          type(e.target.value);
          move(0);
          more(30);
          ref.current?.querySelector(".matches")?.scrollTo(0, 0);
        }}
        {...(!terms
          ? {
              role: "combobox",
              "aria-autocomplete": "list" as const,
              "aria-expanded": true,
              "aria-controls": "matches",
              "aria-activedescendant": count ? "hit-" + index : undefined,
            }
          : {})}
        onKeyDown={(e) => {
          if (terms || !count || e.nativeEvent.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            choose(matches[index]);
          }
          if (["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            const next = Math.max(
              0,
              Math.min(count - 1, index + (e.key === "ArrowDown" ? 1 : -1)),
            );
            if (next >= limit) more(limit + 30);
            move(next);
          }
        }}
      />
      <p role="status">
        {count
          ? count + " results" + (terms ? "" : " · ↑ ↓ to move · Enter to open")
          : "No matches. Try fewer words or clear the search."}
      </p>
      {terms ? (
        <dl className="matches" tabIndex={0}>
          {definitions.map(([key, text]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <>
          <div
            className="matches"
            id="matches"
            role="listbox"
            aria-label="Results"
          >
            {matches.slice(0, limit).map((h, i) => (
              <div
                id={"hit-" + i}
                key={i}
                role="option"
                aria-selected={i === index}
                onClick={() => choose(h)}
              >
                <small>{h.kind}</small>
                <div>
                  <strong>{h.label}</strong>
                  {h.detail && <span>{h.detail}</span>}
                </div>
              </div>
            ))}
          </div>
          {limit < count && (
            <button
              onClick={() => {
                more(limit + 30);
                move(limit);
                ref.current?.querySelector("input")?.focus();
              }}
            >
              Show more results
            </button>
          )}
        </>
      )}
    </dialog>
  );
}
export function Guide({
  project,
  page,
  guide,
  go,
  practicing,
}: {
  project: Project;
  page: number;
  guide: boolean;
  go: Go;
  practicing: boolean;
}) {
  const next = useMemo(
    () =>
      project.brief && (guide || page === 0)
        ? recommendation(project, guide, page)
        : undefined,
    [project, guide, page],
  );
  if (!guide && !next) return null;
  const b = project.brief;
  const pending = project.identities.filter(
    (i) => i.review === "pending",
  ).length;
  const open = b?.unresolved_questions_count ?? 0;
  const ready =
    project.draft.name.trim() &&
    project.draft.text.trim().length >= 10 &&
    project.draft.text.length <= 12000;
  const drafts = Object.keys(project.corrections).length;
  const stage =
    page === 0
      ? ready && !b && !project.document?.active && !project.discovery?.active
        ? 1
        : 0
      : page === 3
        ? 4
        : [8, 9, 10, 11, 12].includes(page)
          ? 3
          : [1, 2, 7].includes(page)
            ? 2
            : -1;
  const journey = [
    "Describe",
    "Analyze",
    "Check & answer" + (open ? " (" + open + " unanswered)" : ""),
    "Define success & plan tests",
    "Final document",
  ];
  const destination = [0, 0, open && !pending && !drafts ? 2 : 1, 8, 3];
  const local = next?.page === page;
  const help =
    page === 0
      ? project.document?.active
        ? "Choose a file and check the text before sending it for analysis."
        : project.discovery?.active
          ? "Answer what you know. Check the description we build from your replies."
          : b
            ? "You already have results. Continue checking them, or analyze again to replace the list."
            : "Write who needs what. Analyze my idea turns it into a list to check."
      : page === 1
        ? (drafts
            ? drafts +
              " draft " +
              (drafts === 1 ? "change" : "changes") +
              " to apply or discard. "
            : "") +
          pending +
          " still to check. Compare each suggestion with your own words. " +
          (open
            ? "Then answer " +
              open +
              (open === 1 ? " question." : " questions.")
            : "Then define how to check success.")
        : page === 2
          ? open
            ? open +
              " unanswered. Type what you know and submit your answers. You can leave others for later."
            : "Check submitted answers before planning tests."
          : page === 3
            ? "Check what is included. Preview the document below, then choose how to share it."
            : page === 8
              ? "Pick one need. Describe when it applies and what success looks like. Save the check to plan a test."
              : page === 11
                ? "Choose a saved check, then plan the steps. Accepting a plan does not mean the test passed."
                : page === 12
                  ? "Follow a need from its original words to its checks and test plans. Coverage does not tell you whether a test passed."
                  : page === 7
                    ? "Select a count to find possible problems. Read the original words before dismissing a suggestion."
                    : page === 4
                      ? "These results show how often our trained model got earlier examples right. They cannot verify your own project."
                      : tips[page];
  return (
    <>
      {guide && !practicing && (
        <div className="journey" role="group" aria-label="Project steps">
          {journey.map((name, i) => (
            <button
              key={name}
              aria-current={stage === i ? "step" : undefined}
              disabled={!b && i > 1}
              onClick={() => {
                if (i === 0 && page === 0) {
                  const input = document.querySelector<HTMLTextAreaElement>(
                    "#project-description",
                  );
                  if (input) {
                    input.focus();
                    return;
                  }
                }
                if (i === 1 && page === 0) {
                  const action =
                    document.querySelector<HTMLButtonElement>(
                      '[data-walk="analyze"]:enabled',
                    ) ??
                    document.querySelector<HTMLElement>(
                      '[data-walk="mode"] select',
                    );
                  if (action) {
                    action.scrollIntoView({ block: "center" });
                    action.focus({ preventScroll: true });
                    return;
                  }
                }
                go(destination[i]);
              }}
            >
              {i + 1}. {name}
            </button>
          ))}
        </div>
      )}
      <div className="guidance-strip">
        {guide && (
          <span>
            <Compass /> {help}
            {!b && page !== 0 && ![4, 6].includes(page)
              ? " Start by analyzing an idea."
              : ""}
          </span>
        )}
        {next &&
          (!local || (guide && page === 1 && !!drafts)) &&
          !(guide && page === 1 && next.page === 2 && open) &&
          (!guide || !practicing) && (
            <button onClick={() => go(next.page, next.target)}>
              Next {"\u00b7"} {next.label} <ArrowRight />
            </button>
          )}
      </div>
    </>
  );
}
