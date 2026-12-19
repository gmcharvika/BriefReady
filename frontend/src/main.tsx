import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  ListChecks,
  MessagesSquare,
  FileText,
  FlaskConical,
  Folder,
  ChevronRight,
  Menu,
  X,
  LoaderCircle,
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
import "./atelier.css";

const pages = [
  "Workspace",
  "Requirements",
  "Clarifications",
  "Final brief",
  "Model lab",
];
const icons = [House, ListChecks, MessagesSquare, FileText, FlaskConical];
function App() {
  const [locked, lock] = useState(false);
  const [prompt, ask] = useState<{ message: string; proceed: () => void }>();
  const [page, P] = useState(0),
    [menu, M] = useState(false);
  const [draft, D] = useState<Draft>({ name: "", text: "", mode: "demo" });
  const [name, N] = useState(""),
    [brief, B] = useState<Brief>(),
    [approved, A] = useState<string[]>([]);
  const [reviewed, setReviewed] = useState<string[]>([]);
  const [original, setOriginal] = useState<Brief>();
  const [notice, setNotice] = useState("");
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
    setNotice("");
    M(false);
    if (ready) E("");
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
      .catch((err) => {
        if (c.signal.aborted) return;
        if (err instanceof AccessRequired) lock(true);
        else E(import.meta.env.PROD && err instanceof Error && !(err instanceof TypeError)
          ? err.message : "Cannot connect to BriefReady. Check the API server.");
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
        setReviewed([]);
        setOriginal(result);
        go(1);
      } else {
        setOriginal((initial) =>
          initial
            ? {
                ...initial,
                requirements: [
                  ...initial.requirements,
                  ...result.requirements.filter(
                    (r) => !initial.requirements.some((x) => x.id === r.id),
                  ),
                ],
              }
            : result,
        );
        const saved = data.answers.map((a) => a.question_id);
        T((prev) =>
          Object.fromEntries(
            Object.entries(prev).filter(([id]) => !saved.includes(id)),
          ),
        );
        const unchanged = (id: string) => {
          const version = (b: Brief | undefined) =>
            JSON.stringify([
              b?.requirements.find((r) => r.id === id),
              b?.clarification_questions.filter((q) =>
                q.related_requirement_ids.includes(id),
              ),
            ]);
          return version(brief) === version(result);
        };
        A((ids) => ids.filter(unchanged));
        setReviewed((ids) => ids.filter(unchanged));
        setNotice(
          (saved.length
            ? saved.length +
              " answer" +
              (saved.length === 1 ? "" : "s") +
              " saved"
            : "Correction saved") + ". Your brief has been updated.",
        );
      }
      B(result);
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
          <div className="project">
            <Folder />
            {name || draft.name || "New project"}
          </div>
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
      </nav>
      <main ref={main} tabIndex={-1}>
        <div className="top">
          <span>
            {page === 4 ? "Evaluation" : page === 0 ? "Project space" : name}{" "}
            <ChevronRight /> <b>{pages[page]}</b>
          </span>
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
                  Export brief
                </button>
              )}
            </div>
          ) : (
            <span className={ready ? "online" : ""}>
              {ready
                ? "API connected"
                : error
                  ? "API unavailable"
                  : "Connecting…"}
            </span>
          )}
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
          {notice && (
            <div
              role="status"
              className="saved"
              ref={(el) => el?.scrollIntoView({ block: "nearest" })}
            >
              {notice} <button onClick={() => go(3)}>View updated brief</button>
              <button aria-label="Dismiss" onClick={() => setNotice("")}>
                <X />
              </button>
            </div>
          )}
          {answers.length > 0 && page > 0 && page < 4 && (
            <p>Pending answers excluded until submitted.</p>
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
              reviewed={reviewed}
              mark={(id) =>
                setReviewed((ids) =>
                  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
                )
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
              toggle={(id) => {
                setReviewed((ids) => (ids.includes(id) ? ids : [...ids, id]));
                A(
                  approved.includes(id)
                    ? approved.filter((x) => x !== id)
                    : [...approved, id],
                );
              }}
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
            />
          )}
          {brief && page === 3 && (
            <Document
              original={original || brief}
              reviewed={reviewed}
              brief={brief}
              name={name}
              approved={approved}
            />
          )}
          {page === 4 &&
            (model ? <Lab model={model} /> : <p>Model metadata required.</p>)}
        </div>
      </main>
      {locked && (
        <dialog
          aria-labelledby="demo-title"
          ref={(el) => { if (el && !el.open) el.showModal(); }}
          onCancel={(e) => e.preventDefault()}
        >
          <form onSubmit={(e) => {
            e.preventDefault();
            setDemoCode(String(new FormData(e.currentTarget).get("code")).trim());
            lock(false);
            E("");
            R(attempt + 1);
          }}>
            <h2 id="demo-title">BriefReady private demo</h2>
            {attempt > 0 && <p role="alert">Check your code and try again.</p>}
            <label>Demo code
              <input name="code" type="password" required autoComplete="off" maxLength={43} />
            </label>
            <button className="primary" type="submit">Open workspace</button>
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
