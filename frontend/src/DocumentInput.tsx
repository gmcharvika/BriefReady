import { useWords } from "./language";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, FileText, Upload, RotateCcw, X } from "lucide-react";
import { extract } from "./extract";
import { plainText, textLimit } from "./documentSource";
import { checkSafeText } from "./project";
import type { DocumentPreview, Draft } from "./projectTypes";
import "./documentInput.css";

export function DocumentInput({
  modeSelector,
  draft,
  set,
  preview,
  update,
  analyze,
  ready,
  confirm,
}: {
  modeSelector: React.ReactNode;
  draft: Draft;
  set: (d: Draft) => void;
  preview: DocumentPreview | null;
  update: (preview: DocumentPreview | null) => void;
  analyze: (text: string) => void;
  ready: boolean;
  confirm: (message: string, proceed: () => void) => void;
}) {
  const w = useWords();
  const picker = useRef<HTMLInputElement>(null);
  const run = useRef<AbortController | null>(null);
  const [message, status] = useState("");
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, hover] = useState(false);
  useEffect(
    () => () => {
      run.current?.abort();
      run.current = null;
    },
    [],
  );

  function stop(reason: string) {
    run.current?.abort();
    run.current = null;
    setBusy(false);
    status(reason);
  }
  async function load(file: File) {
    const task = new AbortController();
    run.current = task;
    setBusy(true);
    fail("");
    const timeout = setTimeout(() => {
      if (run.current !== task) return;
      stop("");
      fail(
        "Reading took more than 20 seconds. Try a smaller file or a UTF-8 TXT copy.",
      );
    }, 20000);
    task.signal.addEventListener("abort", () => clearTimeout(timeout), {
      once: true,
    });
    try {
      const source = await extract(file, task.signal, (msg) => {
        if (run.current === task) status(msg);
      });
      if (run.current !== task) return;
      checkSafeText(JSON.stringify(source));
      update({ source, text: source.original });
      status("Extraction complete. Review the text before analysis.");
    } catch (e) {
      if (run.current !== task) return;
      status("");
      fail(
        e instanceof Error
          ? e.message
          : "Could not read the document. Try another copy.",
      );
    } finally {
      clearTimeout(timeout);
      if (run.current === task) {
        run.current = null;
        setBusy(false);
      }
    }
  }
  function choose(files: FileList) {
    if (busy) return;
    const file = files[0];
    if (files.length !== 1) {
      status("");
      fail("Choose one file at a time.");
      return;
    }
    if (preview)
      confirm(
        "Replace this preview and its edits after the new file is read? Earlier analyses stay in history.",
        () => load(file),
      );
    else void load(file);
  }
  const source = preview?.source;
  const text = preview?.text ?? "";
  const edited = source && text !== source.original;
  const valid =
    text.trim().length >= 10 &&
    text.length <= 12000 &&
    plainText(text) &&
    draft.name.trim();
  return (
    <section className="document-input" aria-label={w("Document intake")}>
      <input
        ref={picker}
        hidden
        type="file"
        aria-label="Choose a source document"
        accept=".txt,.docx,.pdf"
        disabled={busy}
        onChange={(e) => {
          if (e.target.files?.length) choose(e.target.files);
          e.target.value = "";
        }}
      />
      <div
        className={
          "drop-zone" + (over ? " hovering" : "") + (preview ? " compact" : "")
        }
        onDragOver={(e) => {
          e.preventDefault();
          hover(true);
        }}
        onDragLeave={() => hover(false)}
        onDrop={(e) => {
          e.preventDefault();
          hover(false);
          choose(e.dataTransfer.files);
        }}
      >
        {!busy && (
          <>
            {source ? (
              <>
                <FileText aria-hidden="true" />
                <div>
                  <bdi>{source.filename}</bdi>
                  <p>
                    {Math.ceil(source.size / 1024)} KiB{" "}
                    {source.pages && " · " + source.pages + " PDF pages"}
                  </p>
                </div>
              </>
            ) : (
              <>
                <Upload aria-hidden="true" />
                <h2>Drop a document here</h2>
                <p>
                  PDF, DOCX or UTF-8 TXT · One file up to 3 MiB
                  <br />
                  Up to 25 PDF pages and 20,000 extracted characters
                </p>
              </>
            )}
            <button type="button" onClick={() => picker.current?.click()}>
              {source ? "Replace file" : "Choose file"}
            </button>
            {source && (
              <button
                type="button"
                onClick={() =>
                  confirm(
                    "Remove this document and its preview edits? Earlier analyses stay in history.",
                    () => {
                      update(null);
                      status("Document removed.");
                      fail("");
                    },
                  )
                }
              >
                <X aria-hidden="true" /> Remove
              </button>
            )}
          </>
        )}
        {busy && (
          <>
            <progress aria-label="Extracting document" />
            <button type="button" onClick={() => stop("Extraction cancelled.")}>
              Cancel extraction
            </button>
          </>
        )}
      </div>
      <p role="status">{message}</p>
      {error && (
        <div className="alert" role="alert">
          {error} {source && "Your previous preview is unchanged."}
        </div>
      )}
      {preview && source && (
        <>
          {!!source.blankPages.length && (
            <p role="alert">
              No selectable text on PDF pages {source.blankPages.join(", ")}.
              Check these pages manually.
            </p>
          )}
          <fieldset disabled={busy}>
            <label>
              Project name
              <input
                value={draft.name}
                maxLength={100}
                required
                placeholder="Name your project"
                onChange={(e) => set({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              {w("Extracted text · editable preview")}
              <textarea
                rows={10}
                aria-describedby="preview-limit"
                value={text}
                onChange={(e) => update({ ...preview, text: e.target.value })}
              />
            </label>
            <p id="preview-limit">
              {edited ? "Edited text" : "Original extraction"} ·{" "}
              {text.length.toLocaleString("en-US")} / 12,000 for analysis
            </p>
            {text.length > 12000 && (
              <p role="alert">
                Shorten the preview by {text.length - 12000} characters to
                analyze. The original stays in the project.
                {text.length > textLimit &&
                  " Reduce to 20,000 or fewer characters before saving."}
              </p>
            )}
            {text.trim().length < 10 && (
              <p>Enter at least 10 characters to analyze.</p>
            )}
            {!plainText(text) && text.length <= textLimit && (
              <p role="alert">
                Remove unsupported control characters before saving or
                analyzing.
              </p>
            )}
            <details>
              <summary>{w("View original extraction")}</summary>
              <pre>{source.original}</pre>
            </details>
            {modeSelector}
            <div className="actions">
              {edited && (
                <button
                  type="button"
                  onClick={() =>
                    confirm(
                      "Discard preview edits and restore the original extracted text?",
                      () => update({ source, text: source.original }),
                    )
                  }
                >
                  <RotateCcw /> Restore original
                </button>
              )}
              <button
                type="button"
                className="primary"
                disabled={!valid || !ready}
                onClick={() => {
                  try {
                    checkSafeText(text);
                    analyze(text);
                  } catch (e) {
                    fail((e as Error).message);
                  }
                }}
              >
                {w("Analyze Requirements")} <ArrowRight />
              </button>
            </div>
          </fieldset>
        </>
      )}
    </section>
  );
}
