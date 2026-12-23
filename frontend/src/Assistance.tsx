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
            ...searchIndex(project),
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
}: {
  project: Project;
  page: number;
  guide: boolean;
  go: Go;
}) {
  const next = useMemo(
    () =>
      project.brief && (guide || page === 0)
        ? recommendation(project, guide)
        : undefined,
    [project.brief, project.history, project.notes, page, guide],
  );
  if (!guide && !next) return null;
  return (
    <div className="guidance-strip">
      {guide && (
        <span>
          <Compass />{" "}
          {page === 0 && project.document?.active
            ? "Choose a text-based file. Review the extracted text and remove sensitive information before you confirm."
            : page === 0 && project.discovery?.active
              ? "Choose only what you know. Skip uncertain details, then edit the description before analysis."
              : page === 1 && next?.page === 1
                ? "A requirement describes what the product must do or how well it must work. Check pending rows against the source. You can open Clarifications whenever you need more detail."
                : tips[page]}
        </span>
      )}
      {next && next.page !== page && (
        <button onClick={() => go(next.page, next.target)}>
          Next · {next.label} <ArrowRight />
        </button>
      )}
    </div>
  );
}
