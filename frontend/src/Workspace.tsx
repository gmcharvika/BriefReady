import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";
import { modes, type Mode } from "./api";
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
export interface Draft {
  name: string;
  text: string;
  mode: Mode;
}
export function Workspace({
  draft,
  set,
  sample,
  live,
  ready,
  analyze,
  existing,
}: {
  draft: Draft;
  sample: (d: Draft) => void;
  set: (d: Draft) => void;
  live: boolean;
  ready: boolean;
  analyze: () => void;
  existing: boolean;
}) {
  const { name, text, mode } = draft;
  const valid = name.trim() && text.trim().length >= 10;
  return (
    <>
      <header>
        <small>01 / Project intake</small>
        <h1>Project workspace</h1>
        <p>
          Describe your software project to extract and classify its
          requirements.
        </p>
        <img className="art" src="/folio.svg" alt="" />
      </header>
      <form
        className="columns"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && ready) analyze();
        }}
      >
        <section className="editor">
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
                onChange={(e) => set({ ...draft, text: e.target.value })}
              />
              <footer>
                <span>
                  {text && text.trim().length < 10
                    ? "Enter at least 10 characters"
                    : "Plain text"}
                </span>
                <span>{text.length.toLocaleString("en-US")} / 12,000</span>
              </footer>
            </div>
          </label>
          <div className="actions">
            <span>
              {existing
                ? "A new analysis replaces the current brief."
                : "Session only · Export before closing"}
            </span>
            <button
              className="primary"
              disabled={!valid || !ready || (mode === "live" && !live)}
            >
              Analyze Requirements <ArrowRight />
            </button>
          </div>
        </section>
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
                ? "Simulated extraction with real classification by the trained ML model."
                : mode === "ml_only"
                  ? "Local sentence splitting and ML classification. No AI questions."
                  : "Project text and refinements will be sent to Gemini."}
            </p>
          </div>
          <h3>Try a sample project</h3>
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
        </aside>
      </form>
    </>
  );
}
