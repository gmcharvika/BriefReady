import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";
import { modes, type Mode } from "./api";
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
const examples = [
  {
    name: "Campus library",
    icon: BookOpen,
    kind: "Education",
    text: "Students should be able to search the library catalogue and reserve available books. Librarians must be able to manage returns. The search should be fast. Student records must be secure. The service must handle 500 concurrent users during exams.",
  },
  {
    name: "Clinic scheduler",
    icon: CalendarDays,
    kind: "Healthcare",
    text: "Patients can book or reschedule appointments with a doctor. Send a reminder 24 hours before each visit. Access to patient notes must be secure. The booking page should be easy to use on mobile devices.",
  },
  {
    name: "Local marketplace",
    icon: ShoppingBag,
    kind: "Commerce",
    text: "Local makers can publish products and track orders. Buyers must receive an email after payment. The store should be scalable and reliable. Pages must load in under two seconds on a mobile connection.",
  },
];
export function Workspace({
  draft,
  discovery,
  setDiscovery,
  documentDraft,
  setDocument,
  confirm,
  set,
  sample,
  live,
  ready,
  analyze,
  existing,
}: {
  draft: Draft;
  discovery: Discovery | null;
  documentDraft: DocumentDraft | null;
  setDocument: (d: DocumentDraft) => void;
  confirm: (message: string, proceed: () => void) => void;
  setDiscovery: (d: Discovery) => void;
  sample: (d: Draft) => void;
  set: (d: Draft) => void;
  live: boolean;
  ready: boolean;
  analyze: (text: string) => void;
  existing: boolean;
}) {
  const { name, mode } = draft;
  const doc = documentDraft?.active ? documentDraft : null;
  const guide = discovery?.active ? discovery : null;
  const text = guide ? reviewText(guide) : draft.text;
  const unresolved = guide && needsReview(guide);
  const valid =
    name.trim() &&
    text.trim().length >= 10 &&
    text.length <= 12000 &&
    !unresolved;
  return (
    <>
      <header>
        <h1>Project workspace</h1>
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
            Direct input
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
            Guided discovery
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
            Import document
          </button>
        </div>
        {doc && (
          <p>
            Text extraction runs in your browser. Only the reviewed text is sent
            when you confirm analysis.
          </p>
        )}
        {!guide && !doc && (
          <p>
            Name your project and describe what people need to do. Try an
            editable example or switch methods without losing your text.
          </p>
        )}
      </header>
      {guide && guide.step < steps.length ? (
        <Questions d={guide} set={setDiscovery} />
      ) : (
        <form
          className="columns"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && ready && (mode !== "live" || live) && !guide && !doc)
              analyze(text);
          }}
        >
          {doc ? (
            <DocumentInput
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
                  value={name}
                  placeholder="e.g. Campus library portal"
                  onChange={(e) => set({ ...draft, name: e.target.value })}
                />
              </label>
              <label>
                Project description
                <div className="paper">
                  <textarea
                    value={text}
                    required
                    maxLength={12000}
                    placeholder="What are you building? Describe who will use it, what they need to do, and any constraints such as performance or security."
                    aria-label="Project description"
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
                    <span>
                      {text && text.trim().length < 10
                        ? "Enter at least 10 characters"
                        : guide
                          ? guide.edit
                            ? "Edited description"
                            : text
                              ? "From your answers"
                              : "No answers yet. Add text or edit a step."
                          : "Plain text"}
                    </span>
                    <span>{text.length.toLocaleString("en-US")} / 12,000</span>
                  </footer>
                </div>
              </label>
              <div className="actions">
                <span id="intake-status" role="status">
                  {!ready
                    ? "Connect to the analysis service to continue."
                    : !name.trim()
                      ? "Enter a project name to continue."
                      : !text.trim()
                        ? "Describe the project in at least 10 characters."
                        : unresolved
                          ? "Review your edited description before analysis."
                          : existing
                            ? "A new analysis replaces the current brief."
                            : "Save project from Project files · No autosave"}
                </span>
                <button
                  aria-describedby="intake-status"
                  type={guide ? "button" : "submit"}
                  onClick={guide ? () => analyze(text) : undefined}
                  className="primary"
                  disabled={!valid || !ready || (mode === "live" && !live)}
                >
                  Analyze Requirements <ArrowRight />
                </button>
              </div>
            </section>
          )}
          <aside>
            <div className="mode">
              <label>
                <SlidersHorizontal /> Analysis mode
                <select
                  value={mode}
                  onChange={(e) =>
                    set({ ...draft, mode: e.target.value as Mode })
                  }
                >
                  {(Object.keys(modes) as Mode[]).map((m) => (
                    <option key={m} disabled={m === "live" && !live} value={m}>
                      {modes[m]}
                      {m === "live" && !live ? " · unavailable" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                {mode === "demo"
                  ? "The demo simulates finding requirements with fixed rules. A trained model sorts them."
                  : mode === "ml_only"
                    ? "A machine learning model sorts each sentence. No follow-up questions."
                    : "Project text and refinements will be sent to Gemini."}
              </p>
            </div>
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
            ) : (
              <>
                <h3>Try a sample project</h3>
                <p className="example-hint">
                  Load an example to edit before analysis.
                </p>
                {examples.map((x) => (
                  <button
                    type="button"
                    key={x.name}
                    className="example"
                    onClick={() => {
                      sample({ mode, name: x.name, text: x.text });
                    }}
                  >
                    <i>
                      <x.icon />
                    </i>
                    <span>
                      {x.name}
                      <sub>{x.kind}</sub>
                    </span>
                    <ArrowUpRight />
                  </button>
                ))}
              </>
            )}
          </aside>
        </form>
      )}
    </>
  );
}
