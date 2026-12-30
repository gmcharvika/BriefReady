import { useWords } from "./language";
import { useRef, useSyncExternalStore } from "react";
import {
  FilePenLine,
  FolderOpen,
  ArrowRight,
  SlidersHorizontal,
  X,
  BookOpen,
} from "lucide-react";
import { littleOven, samples, type Example } from "./samples";
import { modes, type Mode, type Health } from "./api";
import { Progress, Questions, AnswerList, Reconcile } from "./Discovery";
import {
  startDiscovery,
  steps,
  describe,
  reviewText,
  needsReview,
} from "./intake";
import { DocumentInput } from "./DocumentInput";
import type { Draft, Discovery, DocumentDraft } from "./projectTypes";
const stacked = window.matchMedia("(max-width: 730px)");
function watchLayout(update: () => void) {
  stacked.addEventListener("change", update);
  return () => stacked.removeEventListener("change", update);
}

export function Workspace({
  practicing,
  startPractice,
  guided,
  health,
  draft,
  discovery,
  setDiscovery,
  documentDraft,
  setDocument,
  confirm,
  set,
  sample,
  openWorked,
  live,
  ready,
  analyze,
  existing,
}: {
  practicing: boolean;
  startPractice: () => void;
  guided: boolean;
  health?: Health;
  draft: Draft;
  discovery: Discovery | null;
  documentDraft: DocumentDraft | null;
  setDocument: (d: DocumentDraft) => void;
  confirm: (message: string, proceed: () => void) => void;
  setDiscovery: (d: Discovery) => void;
  sample: (d: Draft) => void;
  openWorked: (file: Blob) => void;
  set: (d: Draft) => void;
  live: boolean;
  ready: boolean;
  analyze: (text: string) => void;
  existing: boolean;
}) {
  const w = useWords();
  const { name, mode } = draft;
  const narrow = useSyncExternalStore(watchLayout, () => stacked.matches);
  const browser = useRef<HTMLDialogElement>(null);
  function load(example: Example) {
    browser.current?.close();
    sample({
      name: example.name,
      text: example.text,
      mode: example.mode ?? mode,
    });
  }
  const doc = documentDraft?.active ? documentDraft : null;
  const guide = discovery?.active ? discovery : null;
  const inline = narrow && (!doc || !!doc.preview);
  const modeSelector = (
    <div className="mode" data-walk="mode">
      <label>
        <SlidersHorizontal /> {w("Analysis mode")}
        <select
          disabled={practicing}
          value={mode}
          onChange={(e) => set({ ...draft, mode: e.target.value as Mode })}
        >
          {(Object.keys(modes) as Mode[]).map((m) => (
            <option key={m} disabled={m === "live" && !live} value={m}>
              {modes[m]}
              {m === "live" && !live ? " · unavailable" : ""}
            </option>
          ))}
        </select>
      </label>
      {guided ? (
        <>
          <p>
            {mode === "demo"
              ? "Offline Demo uses rules to find needs and questions. A trained model suggests a type for each need."
              : mode === "ml_only"
                ? "ML Only uses machine learning to suggest a type for each sentence. It skips follow-up questions."
                : "Live AI sends your text to Google after confirmation. Its AI, Gemini, suggests needs and types for you to check."}
          </p>
          <details className="mode-guide">
            <summary>{w("Compare modes")}</summary>
            {mode !== "demo" && (
              <p>
                <b>Offline Demo</b> finds needs using rules, then suggests
                types.
              </p>
            )}
            {mode !== "ml_only" && (
              <p>
                <b>ML Only</b> suggests types without asking questions.
              </p>
            )}
            {mode !== "live" && (
              <p>
                <b>Live AI</b> sends project text to Google for Gemini
                suggestions after confirmation.
              </p>
            )}
          </details>
        </>
      ) : (
        <p>
          {mode === "demo"
            ? "The demo simulates finding requirements with fixed rules. A trained model sorts them."
            : mode === "ml_only"
              ? "A machine learning model sorts each sentence. No follow-up questions."
              : "Project text and refinements will be sent to Gemini."}
        </p>
      )}
      {mode === "live" && <p>Keep personal, confidential and sensitive information out of Live AI submissions.</p>}
      {health && (guided || mode === "live") && (
        <p className="service-state">
          {guided
            ? ready
              ? "Trained model ready. "
              : "Trained model unavailable. "
            : ready
              ? "ML ready. "
              : "ML unavailable. "}
          {!health.live_gemini_enabled
            ? "Live AI disabled."
            : !health.gemini_configured
              ? "Gemini is not configured."
              : "Gemini configured. Availability is only known when you submit."}
        </p>
      )}
    </div>
  );
  const text = guide ? reviewText(guide) : draft.text;
  const unresolved = guide && needsReview(guide);
  const valid =
    name.trim() &&
    text.trim().length >= 10 &&
    text.length <= 12000 &&
    !unresolved;
  return (
    <>
      <header className={!guide && !doc ? "direct-heading" : undefined}>
        {!guide && !doc && !practicing ? (
          <div className="walk-entry">
            <h1>{w("Project workspace")}</h1>
            <button data-start-walk onClick={startPractice}>
              <BookOpen aria-hidden="true" />
              Start Walkthrough
            </button>
          </div>
        ) : (
          <h1>{practicing ? "Little Oven practice" : "Project workspace"}</h1>
        )}
        {!practicing && (
          <div
            className="intake-switch"
            role="group"
            aria-label="Description method"
          >
            <button
              type="button"
              aria-pressed={!guide && !doc}
              onClick={() =>
                doc
                  ? setDocument({ ...doc, active: false })
                  : guide && setDiscovery({ ...guide, active: false })
              }
            >
              {w("Direct input")}
            </button>
            <button
              type="button"
              aria-pressed={!!guide}
              onClick={() =>
                !guide &&
                setDiscovery(
                  discovery ? { ...discovery, active: true } : startDiscovery(),
                )
              }
            >
              {w("Guided discovery")}
            </button>
            <button
              type="button"
              aria-pressed={!!doc}
              onClick={() =>
                !doc &&
                setDocument({
                  active: true,
                  preview: documentDraft?.preview ?? null,
                })
              }
            >
              {w("Import document")}
            </button>
          </div>
        )}
        {doc && (
          <p>
            Text extraction runs in your browser. Only the reviewed text is sent
            when you confirm analysis.
          </p>
        )}
        {!practicing && !guided && !guide && !doc && (
          <p>
            Name your project and describe what people need to do in your own
            words.
          </p>
        )}
      </header>
      {guide && guide.step < steps.length ? (
        <Questions d={guide} set={setDiscovery} />
      ) : (
        <form
          className={guide || doc ? "columns" : "columns direct-input"}
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && ready && (mode !== "live" || live) && !guide && !doc)
              analyze(text);
          }}
        >
          {doc ? (
            <DocumentInput
              modeSelector={inline && modeSelector}
              draft={draft}
              set={set}
              preview={doc.preview}
              update={(preview) => setDocument({ active: true, preview })}
              ready={ready && (mode !== "live" || live)}
              analyze={analyze}
              confirm={confirm}
            />
          ) : (
            <section className="editor">
              {guide && (
                <>
                  <Progress d={guide} set={setDiscovery} />
                  <Reconcile d={guide} set={setDiscovery} />
                </>
              )}
              <label>
                Project name
                <input
                  required
                  maxLength={100}
                  readOnly={practicing}
                  value={name}
                  placeholder="e.g. Campus library portal"
                  onChange={(e) => set({ ...draft, name: e.target.value })}
                />
              </label>
              <div className="description-field">
                <div className="description-heading">
                  <label htmlFor="project-description">
                    {w("Project description")}
                  </label>
                  {!guide && !practicing && (
                    <button
                      type="button"
                      className="browse-examples"
                      aria-haspopup="dialog"
                      onClick={() => browser.current?.showModal()}
                    >
                      <BookOpen aria-hidden="true" /> Browse Examples
                    </button>
                  )}
                </div>
                <div className="paper">
                  <textarea
                    data-walk="description"
                    readOnly={practicing}
                    id="project-description"
                    value={text}
                    required
                    maxLength={12000}
                    placeholder="What are you building? Describe who will use it, what they need to do, and any constraints such as performance or security."
                    aria-label={w("Project description")}
                    onChange={(e) => {
                      const text = e.target.value;
                      if (!guide) return set({ ...draft, text });
                      const generated = describe(guide.answers);
                      setDiscovery({
                        ...guide,
                        edit:
                          text === generated
                            ? null
                            : {
                                generated: guide.edit?.generated ?? generated,
                                text,
                              },
                      });
                    }}
                  />
                  <footer>
                    {!guide && (
                      <button
                        type="button"
                        data-walk="sample"
                        disabled={practicing && !!text}
                        className="try-example"
                        onClick={() => load(littleOven)}
                      >
                        Try {littleOven.name} <FilePenLine aria-hidden="true" />
                      </button>
                    )}
                    {(guide || (text && text.trim().length < 10)) && (
                      <span>
                        {text && text.trim().length < 10
                          ? "Enter at least 10 characters"
                          : guide?.edit
                            ? "Edited description"
                            : text
                              ? "From your answers"
                              : "No answers yet. Add text or edit a step."}
                      </span>
                    )}
                    <span>{text.length.toLocaleString("en-US")} / 12,000</span>
                  </footer>
                </div>
              </div>
              {inline && modeSelector}
              <div className="actions">
                <span id="intake-status" role="status">
                  {!ready
                    ? health
                      ? w("The ML model is unavailable.")
                      : "Connect to the analysis service to continue."
                    : !name.trim()
                      ? "Enter a project name to continue."
                      : !text.trim()
                        ? "Describe the project in at least 10 characters."
                        : unresolved
                          ? "Review your edited description before analysis."
                          : existing
                            ? "A new analysis replaces the current brief."
                            : guided
                              ? "Ready to analyze."
                              : "Save project from Project files · No autosave"}
                </span>
                <button
                  data-walk="analyze"
                  aria-describedby="intake-status"
                  type={guide ? "button" : "submit"}
                  onClick={guide ? () => analyze(text) : undefined}
                  className="primary"
                  disabled={
                    !valid ||
                    !ready ||
                    (practicing && existing) ||
                    (mode === "live" && !live)
                  }
                >
                  {w("Analyze Requirements")} <ArrowRight />
                </button>
              </div>
            </section>
          )}
          <aside>
            {!inline && modeSelector}
            {guided && !doc && (
              <p className="plain-help">
                Use <b>Project files</b> then <b>Save project</b> to download an
                editable copy. Changes are not saved automatically.
              </p>
            )}
            {doc ? (
              <div className="document-tips">
                <h3>Before you analyze</h3>
                <p>
                  Review the reading order and remove sensitive details. The
                  analysis limit is 12,000 characters.
                </p>
                <p>
                  PDFs need selectable text. Word imports include the main text
                  and tables. Images, headers and footers are excluded.
                </p>
                <p>
                  Save project keeps the original extraction and edits in plain
                  text. The file itself is excluded.
                </p>
              </div>
            ) : guide ? (
              <AnswerList d={guide} set={setDiscovery} />
            ) : null}
          </aside>
        </form>
      )}
      {!guide && !doc && (
        <dialog
          ref={browser}
          className="sample-browser"
          aria-labelledby="sample-title"
        >
          <div className="sample-heading">
            <h2 id="sample-title">Browse Examples</h2>
            <button
              type="button"
              aria-label="Close examples"
              onClick={() => browser.current?.close()}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <h3>{w("Editable examples")}</h3>
          <p>Load a description, edit it, then choose when to analyze it.</p>
          {samples.editable.map((item) => (
            <button
              type="button"
              className="sample-row"
              key={item.id}
              onClick={() => load(item)}
            >
              <span>
                {item.name}
                <small>{item.description}</small>
              </span>
              <FilePenLine aria-hidden="true" />
            </button>
          ))}
          <h3>{w("Worked project")}</h3>
          {samples.worked.map((item) => (
            <button
              type="button"
              className="sample-row"
              key={item.id}
              onClick={() => {
                browser.current?.close();
                openWorked(
                  new Blob([item.contents], { type: "application/json" }),
                );
              }}
            >
              <span>
                {item.name}
                <small>{item.description}</small>
              </span>
              <FolderOpen aria-hidden="true" />
            </button>
          ))}
        </dialog>
      )}
    </>
  );
}
