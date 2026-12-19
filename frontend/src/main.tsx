import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelsTopLeft,
  ListChecks,
  MessagesSquare,
  FileText,
  ChartNoAxesColumn,
  Menu,
  X,
  LoaderCircle,
} from "lucide-react";
import {
  api,
  clarification,
  modes,
  modeOf,
  type Health,
  type Model,
  type Brief,
  type Analyze,
  type Clarify,
} from "./api";
import { Workspace, type Draft } from "./Workspace";
import { Review } from "./Review";
import { Questions } from "./Questions";
import { Document } from "./Document";
import { Lab } from "./Lab";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/newsreader/index.css";
import "./style.css";

const pages = [
  "Workspace",
  "Requirements",
  "Clarifications",
  "Final brief",
  "Model lab",
];
const icons = [
  PanelsTopLeft,
  ListChecks,
  MessagesSquare,
  FileText,
  ChartNoAxesColumn,
];
function App() {
  const [prompt, ask] = useState<{ message: string; proceed: () => void }>();
  const [page, P] = useState(0),
    [menu, M] = useState(false);
  const [draft, D] = useState<Draft>({ name: "", text: "", mode: "demo" });
  const [name, N] = useState(""),
    [brief, B] = useState<Brief>(),
    [approved, A] = useState<string[]>([]);
  const [notes, T] = useState<Record<string, string | null>>({});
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
  function go(i: number) {
    P(i);
    M(false);
    E("");
    window.scrollTo(0, 0);
    main.current?.focus();
  }
  useEffect(() => {
    const c = new AbortController();
    Promise.all([api.health(c.signal), api.model(c.signal)])
      .then(([h, m]) => {
        if (!c.signal.aborted) {
          H(h);
          L(m);
          if (!h.model_loaded) E("Model unavailable.");
        }
      })
      .catch(() => {
        if (!c.signal.aborted)
          E("Cannot connect to BriefReady. Check the local API server.");
      });
    return () => c.abort();
  }, [attempt]);
  async function send(data: Analyze | Clarify, confirmed = false) {
    if (controller.current) return;
    const update = "brief_id" in data;
    if (data.mode === "live" && !live) {
      E("Live AI is unavailable.");
      return;
    }
    const message = [
      !update && brief
        ? "A successful analysis replaces the existing brief, answers and approvals."
        : "",
      data.mode === "live"
        ? "This sends the project and included review history to Gemini."
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (message && !confirmed) {
      ask({ message, proceed: () => send(data, true) });
      return;
    }
    const c = (controller.current = new AbortController());
    W(update ? "Updating brief" : "Analyzing requirements");
    E("");
    try {
      const result = await api.submit(c.signal, data);
      if (c.signal.aborted) return;
      if (
        !result.requirements?.length ||
        result.original_description !== data.project_description ||
        modeOf(result) !== data.mode
      )
        throw Error("Incomplete analysis. Previous state preserved.");
      if (
        update &&
        brief &&
        (result.brief_id !== brief.brief_id ||
          brief.requirements.some(
            (r) => !result.requirements.some((x) => x.id === r.id),
          ) ||
          brief.clarification_questions.some(
            (q) => !result.clarification_questions.some((x) => x.id === q.id),
          ))
      )
        throw Error("Incomplete refinement. Previous brief preserved.");
      if (!update) {
        N(draft.name.trim());
        T({});
        A([]);
        go(1);
      } else {
        if (data.answers.length) T({});
        A((ids) =>
          ids.filter(
            (id) =>
              JSON.stringify(brief?.requirements.find((r) => r.id === id)) ===
              JSON.stringify(result.requirements.find((r) => r.id === id)),
          ),
        );
      }
      B(result);
    } catch (e) {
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
  return (
    <div
      className="shell"
      onKeyDown={(e) => {
        if (e.key === "Escape") M(false);
      }}
    >
      <nav className={menu ? "open" : ""}>
        <div className="brand">
          <img src="/mark.svg" alt="" />
          BriefReady
          <button
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => M(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
        <div className="links">
          <small>Project</small>
          {pages.map((label, i) => {
            const Icon = icons[i];
            return (
              <button
                key={label}
                disabled={i > 0 && i < 4 && !brief}
                aria-current={page === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                <Icon />
                {label}
                {i === 2 && !!brief?.unresolved_questions_count && (
                  <b>{brief.unresolved_questions_count}</b>
                )}
              </button>
            );
          })}
        </div>
        <div className="signature">
          <div className="lines" />
          <small>BriefReady {health && " / v" + health.version}</small>
          <sub>Requirements analysis</sub>
        </div>
      </nav>
      <main ref={main} tabIndex={-1}>
        <div className="top">
          <span>
            {page === 4 ? "Evaluation" : page === 0 ? "Project space" : name}{" "}
            &nbsp; / &nbsp; <b>{pages[page]}</b>
          </span>
          <span className={ready ? "online" : ""}>
            {ready
              ? "API connected"
              : error
                ? "API unavailable"
                : "Connecting…"}
          </span>
        </div>
        <div className="content" key={page}>
          {error && (
            <div
              ref={(el) => el?.scrollIntoView({ block: "nearest" })}
              className="alert"
              role="alert"
            >
              {error}{" "}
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
          {page > 0 && page < 4 && (
            <div className="notice">
              {modes[mode]} ·{" "}
              {mode === "demo"
                ? "Simulated extraction / trained ML"
                : mode === "live"
                  ? "Gemini / trained ML"
                  : "Local classifier"}
              {answers.length > 0 &&
                " · Pending answers excluded until submitted"}
            </div>
          )}
          {page === 0 && (
            <Workspace
              draft={draft}
              set={D}
              sample={(newDraft) => {
                if (!draft.name && !draft.text) D(newDraft);
                else
                  ask({
                    message:
                      "Replace the editor contents with this sample? Your current brief stays available.",
                    proceed: () => D(newDraft),
                  });
              }}
              live={live}
              ready={ready}
              existing={!!brief}
              analyze={() => send({ project_description: draft.text, mode })}
            />
          )}
          {brief && model && page === 1 && (
            <Review
              brief={brief}
              model={model}
              approved={approved}
              toggle={(id) =>
                A(
                  approved.includes(id)
                    ? approved.filter((x) => x !== id)
                    : [...approved, id],
                )
              }
              correct={(c) => send(clarification(brief, [], [c]))}
              next={() => go(2)}
            />
          )}
          {brief && page === 2 && (
            <Questions
              brief={brief}
              notes={notes}
              set={T}
              save={() => send(clarification(brief, answers, []))}
              next={() => go(3)}
            />
          )}
          {brief && page === 3 && (
            <Document brief={brief} name={name} approved={approved} />
          )}
          {page === 4 &&
            (model ? <Lab model={model} /> : <p>Model metadata required.</p>)}
        </div>
      </main>
      {prompt && (
        <dialog
          aria-labelledby="confirm-title"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => ask(undefined)}
        >
          <small>BriefReady / Workspace</small>
          <h2 id="confirm-title">Confirm changes</h2>
          <p>{prompt.message}</p>
          <div className="actions">
            <button onClick={() => ask(undefined)}>Cancel</button>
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
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => controller.current?.abort()}
        >
          <LoaderCircle />
          {busy}…{" "}
          <button onClick={() => controller.current?.abort()}>Cancel</button>
        </dialog>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
