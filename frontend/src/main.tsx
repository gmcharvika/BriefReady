import { useEffectEvent, useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  ListChecks,
  MessagesSquare,
  FileText,
  FlaskConical,
  History,
  Folder,
  ChevronRight,
  Menu,
  X,
  LoaderCircle,
  Tags,
  ScanSearch,
  ClipboardCheck,
  Network,
} from "lucide-react";
import {
  api,
  AccessRequired,
  setDemoCode,
  clarification,
  modes,
  modeOf,
  type Health,
  type Model,
  type Code,
  type Analyze,
  type Clarify,
} from "./api";
import { accept, decide, emptyProject, openFile, serialize } from "./project";
import { names, type Project, type Draft } from "./projectTypes";
import { Workspace } from "./Workspace";
import { Review } from "./Review";
import { ProjectHistory } from "./History";
import { incomplete } from "./guidance";
import { Questions } from "./Questions";
import { Matrix } from "./Traceability";
import { TableProperties } from "lucide-react";
import { Document } from "./Document";
import { Analyzer, type Scenario } from "./Analyzer";
import { TestStudio } from "./TestStudio";
import { ListTodo, GitCompareArrows } from "lucide-react";
import { RequirementMap } from "./RequirementMap";
import { Readiness } from "./Readiness";
import { Studio } from "./Studio";
import { Quality } from "./Cockpit";
import { Classifier } from "./Classifier";
import type { Scratchpad } from "./classification";
import { Lab } from "./Lab";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/newsreader/index.css";
import "./style.css";
import "./atelier.css";
import "./discovery.css";

import "./experience.css";
import { Help, Guide, useGuidedExperience } from "./Assistance";
import { Walkthrough, practiceTarget } from "./Walkthrough";
import { littleOven } from "./samples";
import { Language } from "./language";
import { plain, professional } from "./vocabulary";
import { pages, groups } from "./experience";
const routes = pages.map(
  (label) => "#/" + label.toLowerCase().replaceAll(" ", "-"),
);
const flow = groups.flatMap(([, ids]) => ids);
const icons = [
  House,
  ListChecks,
  MessagesSquare,
  FileText,
  FlaskConical,
  History,
  Tags,
  ScanSearch,
  ClipboardCheck,
  Network,
  GitCompareArrows,
  ListTodo,
  TableProperties,
];
function App() {
  const { guide, toggle } = useGuidedExperience();
  const w = guide ? plain : professional;
  const [visit, revisit] = useState(0);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [locked, lock] = useState(false);
  const [disconnected, setDisconnected] = useState(false);
  const [prompt, ask] = useState<{ message: string; proceed: () => void }>();
  const [page, P] = useState(0),
    [menu, M] = useState(false);
  const [workspaceId, resetWorkspace] = useState(0);
  const [scratch, setScratch] = useState<Scratchpad>({
    input: "",
    results: [],
  });
  const [project, setProject] = useState(emptyProject);
  const current = useRef(project);
  const [scenario, scenarioSet] = useState<Scenario>();
  const [dirty, setDirty] = useState(false);
  const [fileMessage, notify] = useState("");
  const files = useRef<HTMLDetailsElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { draft, name, brief, notes, identities } = project;
  const displayIds = new Map(identities.map((i) => [i.apiId, i.displayId]));
  const reviewed = identities
    .filter((i) => i.review !== "pending")
    .map((i) => i.apiId);
  const approved = identities
    .filter((i) => i.review === "approved")
    .map((i) => i.apiId);
  const [step, setStep] = useState<number | null>(null);
  const resume = useRef<() => void>(() => {});
  const practicing = step !== null;
  const [notice, setNotice] = useState("");
  function replace(value: Project, changed: boolean) {
    current.current = value;
    setProject(value);
    setDirty(changed);
    notify("");
  }
  function change(patch: Partial<Project>) {
    replace(
      { ...current.current, ...patch, updatedAt: new Date().toISOString() },
      true,
    );
  }
  const D = (draft: Draft) => change({ draft });
  const T = (notes: Project["notes"]) => change({ notes });
  function review(id: string, next: Project["identities"][number]["review"]) {
    try {
      const updated = decide(project, id, next);
      if (updated !== project) replace(updated, true);
    } catch (err) {
      showFileError(err);
    }
  }
  useEffect(() => {
    if (!dirty && !scenario && !practicing) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, scenario, practicing]);
  const [health, H] = useState<Health>(),
    [model, L] = useState<Model>();
  const [error, E] = useState(""),
    [busy, W] = useState(""),
    [attempt, R] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const main = useRef<HTMLElement>(null);
  const live = !!(health?.gemini_configured && health.live_gemini_enabled);
  const ready = !!(health?.model_loaded && model);
  const answers = Object.entries(notes).flatMap(([question_id, v]) =>
    v?.trim() ? [{ question_id, answer: v.trim() }] : [],
  );
  function closeFiles() {
    if (files.current) files.current.open = false;
    M(false);
  }
  function showFileError(error: unknown) {
    closeFiles();
    notify("");
    E(
      error instanceof Error
        ? error.message
        : "File operation failed. Try another file.",
    );
  }
  function startPractice() {
    // Only launched from direct input. Keep the original immutable state in
    // this closure so practice edits and restarts never touch the workspace.
    if (!practicing) {
      const scroll = window.scrollY;
      resume.current = () => {
        setStep(null);
        replace(project, dirty);
        setScratch(scratch);
        scenarioSet(scenario);
        go(0);
        setNotice(notice);
        notify(fileMessage);
        E(error);
        requestAnimationFrame(() => {
          main.current
            ?.querySelector<HTMLButtonElement>("[data-start-walk]")
            ?.focus({ preventScroll: true });
          window.scrollTo(0, scroll);
        });
      };
    }
    replace(emptyProject(), false);
    setScratch({ input: "", results: [] });
    scenarioSet(undefined);
    go(0);
    setStep(0);
  }
  function leavePractice() {
    resume.current();
    resume.current = () => {};
  }
  function replaceWorkspace(value: Project, message: string, changed = false) {
    closeFiles();
    const proceed = () => {
      if (current.current !== project)
        return showFileError(Error("Project changed. Try again."));
      setScratch({ input: "", results: [] });
      scenarioSet(undefined);
      resetWorkspace((id) => id + 1);
      replace(value, changed);
      go(0);
      E("");
      notify(message);
    };
    if (dirty || scenario)
      ask({
        message:
          "Discard unsaved changes and replace this project? Cancel to save a copy first.",
        proceed,
      });
    else proceed();
  }
  async function importProject(file: Blob) {
    if (practicing) return E("Exit the walkthrough before opening a project.");
    try {
      let reopened = false;
      const opened = await openFile(file, () => {
        reopened = true;
      });
      replaceWorkspace(
        opened,
        reopened
          ? "Project opened. Incomplete answers were reopened. Review Clarifications and save a new copy. Original answers remain in history."
          : opened.history[0]?.source === "import"
            ? "Project opened. Earlier review decisions are preserved as imported state. Save a new copy to keep history."
            : "Project opened. Drafts, history and review decisions restored.",
        reopened,
      );
    } catch (err) {
      showFileError(err);
    }
  }
  function saveFile() {
    try {
      const text = serialize(project);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([text], { type: "application/json" }),
      );
      a.download =
        (draft.name.trim() || name || "Untitled").replace(
          /[^a-z0-9_-]+/gi,
          "-",
        ) + ".briefready.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      setDirty(false);
      setNotice("");
      E("");
      closeFiles();
      notify(
        "Project download started. Keep the .briefready.json file to reopen your work.",
      );
      main.current?.focus();
    } catch (err) {
      showFileError(err);
    }
  }
  const [target, focusRequirement] = useState("");
  const position = flow.filter((i) => brief || i === 0 || i > 3);
  const offset = position.indexOf(page);
  const entry = useRef(0);
  const returning = useRef(false);
  const restoreRoute = useEffectEvent(() => {
    const index = routes.indexOf(location.hash);
    const next = position.includes(index) ? index : 0;
    const saved = history.state;
    if (returning.current) {
      returning.current = false;
      return;
    }
    // A same-document history traversal does not fire beforeunload.
    const destination = Number.isInteger(saved?.entry)
      ? saved.entry
      : entry.current + 1;
    if (
      next !== page &&
      document.querySelector('dialog[open][data-unsaved="true"]') &&
      !window.confirm("Discard unsaved editor changes and leave this screen?")
    ) {
      if (entry.current !== destination) {
        returning.current = true;
        history.go(entry.current - destination);
      } else
        history.replaceState(
          { entry: entry.current, workspace: workspaceId, target },
          "",
          routes[page],
        );
      return;
    }
    entry.current = destination;
    go(
      next,
      saved?.workspace === workspaceId && typeof saved.target === "string"
        ? saved.target
        : "",
      true,
    );
    if (index > 0 && next === 0)
      notify(
        "Open a saved project or analyze a description to view " +
          pages[index] +
          ".",
      );
  });
  useEffect(() => {
    const restore = () => restoreRoute();
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  function go(i: number, targetId = "", restoring = false) {
    if (!restoring && location.hash !== routes[i]) entry.current++;
    const state = {
      entry: entry.current,
      workspace: workspaceId,
      target: targetId,
    };
    if (!restoring && location.hash !== routes[i])
      history.pushState(state, "", routes[i]);
    else if (restoring || targetId || i === 0)
      history.replaceState(state, "", routes[i]);
    if (!restoring && i === page && !targetId && i !== 0) return;
    if (targetId) revisit((v) => v + 1);
    focusRequirement(targetId);
    closeFiles();
    notify("");
    P(i);
    setNotice("");
    if (ready) E("");
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const c = new AbortController();
    Promise.all([
      api.health(c.signal),
      api.model(c.signal).catch((err) => {
        if (err instanceof AccessRequired) throw err;
        return undefined;
      }),
    ])
      .then(([h, m]) => {
        if (!c.signal.aborted) {
          setDisconnected(false);
          H(h);
          L(m);
          if (!h.model_loaded || !m)
            E(
              "Backend connected. The ML model or its metadata is unavailable.",
            );
        }
      })
      .catch((err) => {
        if (c.signal.aborted) return;
        if (err instanceof AccessRequired) lock(true);
        else {
          H(undefined);
          L(undefined);
          setDisconnected(true);
          E(
            import.meta.env.PROD &&
              err instanceof Error &&
              !(err instanceof TypeError)
              ? err.message
              : "Cannot connect to BriefReady. Check the API server.",
          );
        }
      });
    return () => c.abort();
  }, [attempt]);
  async function send(data: Analyze | Clarify, confirmed = false) {
    if (controller.current) return;
    if (
      practicing &&
      (data.mode !== "demo" || data.project_description !== littleOven.text)
    ) {
      E("The walkthrough only uses Little Oven in Offline Demo.");
      return;
    }
    if (!ready) {
      E(
        "Reconnect to the API to submit changes. You can still save your project.",
      );
      return;
    }
    const update = "brief_id" in data;
    if (update && data.answers.some((a) => incomplete(a.answer))) {
      E("Complete the suggested answer before submitting.");
      return;
    }
    const recordOnly = update && "source_model" in data;
    const usesAI = data.mode === "live" && !recordOnly;
    if (usesAI && !live) {
      E("Live AI is unavailable.");
      return;
    }
    const message = [
      !update && project.document?.active
        ? "Send the reviewed preview text for analysis? The file itself stays on this device."
        : "",
      !update && brief
        ? "A successful analysis starts a fresh brief. Earlier versions remain in " +
          w("Project history") +
          " for reference. Unsubmitted answers and corrections will be cleared."
        : "",
      usesAI
        ? "This sends the project and included review history to Gemini. Do not submit personal, confidential or sensitive information."
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (message && !confirmed) {
      ask({ message, proceed: () => send(data, true) });
      return;
    }
    const c = (controller.current = new AbortController());
    setNotice("");
    W(
      update
        ? data.answers.length
          ? "Saving answers and updating your brief"
          : "Applying correction"
        : "Analyzing requirements",
    );
    E("");
    try {
      const result = await api.submit(c.signal, data);
      if (c.signal.aborted) return;
      const updated = accept(current.current, project, data, result);
      change(updated);
      if (!update) {
        if (practicing) {
          setStep(3);
          go(1, practiceTarget(updated, 1));
          return;
        }
        go(1);
        setNotice(
          guide
            ? "Your list is ready. Check each suggestion, then answer the questions."
            : "Analysis complete. Select a statement to check its wording and category.",
        );
      } else {
        const saved = data.answers.length;
        setNotice(
          recordOnly && saved
            ? "Answers recorded in this project. Wording and missing details are unchanged. No AI revision was requested."
            : (saved
                ? saved + " answer" + (saved === 1 ? "" : "s") + " saved"
                : "Correction saved") + ". Your brief has been updated.",
        );
      }
    } catch (e) {
      if (e instanceof AccessRequired) lock(true);
      E(
        c.signal.aborted
          ? "Request cancelled locally. Server work may continue."
          : e instanceof TypeError
            ? "Connection lost. Check the backend. Nothing was resubmitted."
            : e instanceof Error
              ? e.message
              : "Request failed.",
      );
    } finally {
      controller.current = null;
      W("");
    }
  }
  const mode = page === 0 ? draft.mode : brief ? modeOf(brief) : "demo";
  const workspace = (
    <div
      data-guided={guide || undefined}
      className={practicing ? "shell practicing" : "shell"}
      onKeyDown={(e) => {
        if (
          practicing &&
          e.key === "Escape" &&
          !menu &&
          !e.defaultPrevented &&
          !document.querySelector("dialog[open]") &&
          e.target instanceof Element &&
          !e.target.closest("details")
        ) {
          document
            .querySelector<HTMLElement>(".walk-card")
            ?.focus({ preventScroll: true });
        }
        if (
          e.key === "Escape" &&
          menu &&
          !document.querySelector("dialog[open]")
        ) {
          M(false);
          menuButton.current?.focus();
        }
      }}
    >
      <a className="skip-link" href="#work">
        Skip to content
      </a>
      <nav
        aria-label="Workspace navigation"
        className={menu ? "open" : ""}
        onBlur={(e) => {
          if (
            menu &&
            e.relatedTarget &&
            !e.currentTarget.contains(e.relatedTarget)
          )
            M(false);
        }}
      >
        <div className="brand">
          <img src="/mark.svg" alt="" />
          BriefReady
          <button
            ref={menuButton}
            aria-controls="navigation"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => M(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
        <div className="links" id="navigation">
          <details
            className="project"
            ref={files}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
                e.stopPropagation();
              }
            }}
          >
            <summary>
              <Folder aria-hidden="true" />
              <span>
                {name || draft.name || "Untitled"}
                <small>Project files{dirty ? " (unsaved)" : ""}</small>
              </span>
              <ChevronRight />
            </summary>
            <button
              disabled={practicing}
              onClick={() =>
                replaceWorkspace(emptyProject(), "New project started.")
              }
            >
              New project
            </button>
            <button onClick={saveFile}>Save project</button>
            <button
              disabled={practicing}
              onClick={() => picker.current?.click()}
            >
              Open project
            </button>
            <input
              hidden
              type="file"
              ref={picker}
              accept=".json,application/json"
              aria-label="Choose a BriefReady project"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                await importProject(file);
              }}
            />
            <p>
              Save a reusable project with drafts and reviews. Final brief
              exports are for sharing.
            </p>
          </details>
          <div className="nav-groups">
            {groups.map(([group, ids]) => (
              <section key={group} aria-label={w(group)}>
                <h2>{w(group)}</h2>
                {ids.map((i) => {
                  const label = pages[i];
                  const Icon = icons[i];
                  return (
                    <button
                      key={label}
                      title={guide ? label : undefined}
                      disabled={i > 0 && i < 4 && !brief}
                      aria-current={page === i ? "page" : undefined}
                      onClick={() => go(i)}
                    >
                      <Icon />
                      <span>{w(label)}</span>
                      {i === 2 && !!brief?.unresolved_questions_count && (
                        <b>{brief.unresolved_questions_count}</b>
                      )}
                    </button>
                  );
                })}
              </section>
            ))}
          </div>
        </div>
      </nav>
      <main id="work" aria-label={w(pages[page])} ref={main} tabIndex={-1}>
        <div className="top">
          <span>
            {page === 6
              ? "Standalone"
              : page === 4
                ? "Evaluation"
                : page === 0
                  ? "Project space"
                  : name || "Project space"}{" "}
            <ChevronRight /> <b>{w(pages[page])}</b>
          </span>
          <Help
            guide={guide}
            toggle={toggle}
            project={project}
            go={go}
            save={saveFile}
            open={() =>
              practicing
                ? E("Exit the walkthrough before opening a project.")
                : picker.current?.click()
            }
          />
          {page > 0 && page < 4 ? (
            <div className="actions">
              <span className="modepill">
                {modes[mode]} ·{" "}
                {mode === "demo"
                  ? "Simulated"
                  : mode === "live"
                    ? "Gemini"
                    : "Local classifier"}
              </span>
              {page !== 3 && (
                <button className="primary" onClick={() => go(3)}>
                  {w("Export brief")}
                </button>
              )}
            </div>
          ) : (
            <span role="status" className={health ? "online" : ""}>
              {health
                ? ready
                  ? w("Backend connected")
                  : w("Backend connected - ML unavailable")
                : disconnected
                  ? w("Backend unavailable")
                  : "Connecting…"}
            </span>
          )}
        </div>
        <div className="content" key={page + "-" + visit}>
          <Guide
            practicing={practicing}
            project={project}
            page={page}
            guide={guide}
            go={go}
          />
          {(error || disconnected) && (
            <div
              ref={(el) => el?.scrollIntoView({ block: "nearest" })}
              className="alert"
              role="alert"
            >
              {w(error) ||
                w(
                  "API offline. You can still open, review and save projects.",
                )}{" "}
              {!ready && (
                <button
                  onClick={() => {
                    E("");
                    R(attempt + 1);
                  }}
                >
                  Reconnect
                </button>
              )}
            </div>
          )}
          {fileMessage && (
            <div
              role="status"
              className="saved"
              ref={(el) => el?.scrollIntoView({ block: "nearest" })}
            >
              {w(fileMessage)}
              <button
                aria-label="Dismiss file message"
                onClick={() => notify("")}
              >
                <X />
              </button>
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="saved"
              ref={(el) => el?.scrollIntoView({ block: "nearest" })}
            >
              {notice}{" "}
              {page === 2 && (
                <button onClick={() => go(3)}>{w("View updated brief")}</button>
              )}
              <button aria-label="Dismiss" onClick={() => setNotice("")}>
                <X />
              </button>
            </div>
          )}
          {answers.length > 0 && page > 0 && page < 4 && (
            <p>{w("Pending answers excluded until submitted.")}</p>
          )}
          {page === 0 && brief && <Readiness project={project} go={go} />}
          {page === 0 && (
            <Workspace
              practicing={practicing}
              startPractice={startPractice}
              health={health}
              guided={guide}
              key={workspaceId}
              draft={draft}
              documentDraft={project.document}
              setDocument={(document) =>
                change({
                  document,
                  discovery: project.discovery
                    ? { ...project.discovery, active: false }
                    : null,
                })
              }
              confirm={(message, proceed) => ask({ message, proceed })}
              discovery={project.discovery}
              setDiscovery={(discovery) =>
                change({
                  discovery,
                  document: project.document
                    ? { ...project.document, active: false }
                    : null,
                })
              }
              set={D}
              openWorked={importProject}
              sample={(newDraft) => {
                const loadSample = () => {
                  D(newDraft);
                  requestAnimationFrame(() =>
                    main.current
                      ?.querySelector<HTMLTextAreaElement>(".editor textarea")
                      ?.focus(),
                  );
                };
                if (!draft.name && !draft.text) loadSample();
                else
                  ask({
                    message:
                      "Replace the editor contents with this sample? Your current brief stays available.",
                    proceed: loadSample,
                  });
              }}
              live={live && !practicing}
              ready={ready}
              existing={!!brief}
              analyze={(text) => send({ project_description: text, mode })}
            />
          )}
          {brief &&
            [1, 3].includes(page) &&
            project.history.some(
              (e) =>
                e.source === "application" &&
                e.versions.some((v) =>
                  project.identities.some((i) => i.uuid === v.uuid),
                ),
            ) && (
              <p role="note">
                Manual wording changes retain earlier source excerpts and
                predictions. Review labels against the edited text.
              </p>
            )}
          {brief && page === 1 && (
            <Review
              guided={guide}
              initialId={target}
              remember={(id) =>
                history.replaceState(
                  { entry: entry.current, workspace: workspaceId, target: id },
                  "",
                )
              }
              brief={brief}
              model={
                model ?? {
                  class_labels: Object.keys(names) as Code[],
                  class_names: names,
                }
              }
              corrections={project.corrections}
              editCorrection={(id, value) => {
                const corrections = { ...project.corrections };
                if (value) corrections[id] = value;
                else delete corrections[id];
                change({ corrections });
              }}
              displayIds={displayIds}
              approved={approved}
              reviewed={reviewed}
              mark={(id) =>
                review(id, reviewed.includes(id) ? "pending" : "reviewed")
              }
              notes={notes}
              note={(id, v) => T({ ...notes, [id]: v })}
              save={(id) =>
                send(
                  clarification(
                    brief,
                    answers.filter((a) => a.question_id === id),
                    [],
                  ),
                )
              }
              toggle={(id) =>
                review(id, approved.includes(id) ? "reviewed" : "approved")
              }
              correct={(c) => send(clarification(brief, [], [c]))}
              next={() => go(2)}
            />
          )}
          {brief && page === 2 && (
            <Questions
              guided={guide}
              initialTarget={target}
              project={project}
              inspect={(uuid, cockpit) => {
                const identity = identities.find((i) => i.uuid === uuid);
                if (identity)
                  go(
                    cockpit ? 7 : 1,
                    cockpit ? identity.displayId : identity.apiId,
                  );
              }}
              set={T}
              save={() => send(clarification(brief, answers, []))}
              regenerate={
                brief.mode === "live_gemini" && live
                  ? () => send(clarification(brief, answers, [], true))
                  : undefined
              }
            />
          )}
          {brief && page === 3 && (
            <Document
              guided={guide}
              project={project}
              configure={(report) => change({ report })}
              go={go}
            />
          )}
          {page === 4 &&
            (model ? <Lab model={model} /> : <p>Model metadata required.</p>)}
          {page === 12 && <Matrix project={project} go={go} />}
          {page === 11 && (
            <TestStudio
              project={project}
              initial={target}
              update={(p) => replace(p, true)}
              go={go}
            />
          )}
          {page === 10 && (
            <Analyzer
              project={project}
              initial={target}
              draft={scenario}
              setDraft={scenarioSet}
              go={go}
              update={(before, next) => {
                if (current.current !== before)
                  throw Error("Project changed. Review again.");
                replace(next, true);
              }}
            />
          )}
          {page === 9 && (
            <RequirementMap
              initialRoot={target}
              project={project}
              go={go}
              update={(p) => replace(p, true)}
            />
          )}
          {page === 8 && (
            <Studio
              project={project}
              initialId={target}
              go={go}
              update={(p) => replace(p, true)}
            />
          )}
          {page === 7 && (
            <Quality
              tests={(id) => go(11, id)}
              criteria={(id) => go(8, id)}
              initialId={target}
              project={project}
              update={(p) => replace(p, true)}
              start={() => go(0)}
            />
          )}
          {page === 6 && (
            <Classifier
              value={scratch}
              save={setScratch}
              ready={ready}
              unlock={() => lock(true)}
              lab={() => go(4)}
            />
          )}
          {page === 5 && (
            <ProjectHistory
              initial={target}
              project={project}
              apply={(before, after) => {
                if (current.current !== before)
                  return E("The project changed. Reopen the restore preview.");
                replace(after, true);
                E("");
                notify(
                  "Version restored. Review required before approving again.",
                );
                main.current?.focus();
              }}
            />
          )}
          {!practicing && (
            <div role="group" aria-label="Workflow" className="workflow">
              {offset > 0 && (
                <button onClick={() => go(position[offset - 1])}>
                  Previous · {w(pages[position[offset - 1]])}
                </button>
              )}
              {offset + 1 < position.length && (brief || page !== 0) && (
                <button onClick={() => go(position[offset + 1])}>
                  Next · {w(pages[position[offset + 1]])}
                </button>
              )}
            </div>
          )}
        </div>
      </main>
      {step !== null && (
        <Walkthrough
          step={step}
          page={page}
          project={project}
          ready={ready}
          move={(index, pageId) => {
            setStep(index);
            if (pageId === page && step !== index) return;
            const id = practiceTarget(project, pageId);
            go(pageId, id);
            if (pageId === page && !id) revisit((v) => v + 1);
          }}
          exit={leavePractice}
          restart={startPractice}
        />
      )}
      {locked && (
        <dialog
          aria-labelledby="demo-title"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={(e) => e.preventDefault()}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDemoCode(
                String(new FormData(e.currentTarget).get("code")).trim(),
              );
              lock(false);
              E("");
              R(attempt + 1);
            }}
          >
            <h2 id="demo-title">BriefReady private demo</h2>
            {attempt > 0 && <p role="alert">Check your code and try again.</p>}
            <label>
              Demo code
              <input
                name="code"
                type="password"
                required
                autoComplete="off"
                maxLength={43}
              />
            </label>
            <button className="primary" type="submit">
              Open workspace
            </button>
          </form>
        </dialog>
      )}
      {prompt && (
        <dialog
          aria-labelledby="confirm-title"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => ask(undefined)}
        >
          <h2 id="confirm-title">Confirm changes</h2>
          <p>{w(prompt.message)}</p>
          <div className="actions">
            <button
              onClick={(event) => {
                event.currentTarget.closest("dialog")?.close();
                ask(undefined);
              }}
            >
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                ask(undefined);
                prompt.proceed();
              }}
            >
              Continue
            </button>
          </div>
        </dialog>
      )}
      {busy && (
        <dialog
          aria-label={busy}
          className="processing"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => controller.current?.abort()}
        >
          <LoaderCircle aria-hidden="true" className="busy-icon" />
          {busy}…{" "}
          <button onClick={() => controller.current?.abort()}>Cancel</button>
        </dialog>
      )}
    </div>
  );
  return <Language.Provider value={w}>{workspace}</Language.Provider>;
}
createRoot(document.getElementById("root")!).render(<App />);
