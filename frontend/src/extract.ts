import {
  documentBytes,
  formatOf,
  pageLimit,
  textLimit,
  validDocument,
} from "./documentSource";
import type { DocumentSource } from "./projectTypes";

type Report = (message: string) => void;
const oversized =
  "More than 20,000 characters were extracted. Split the document and try again. Nothing was imported.";
const locked =
  "This document is encrypted. Save an unlocked copy and try again.";
const invalidPdf =
  "This PDF is damaged or unsupported. Export a new text-based PDF or use UTF-8 TXT.";
const invalidDoc =
  "This is not a supported Word document. Export a new DOCX or use UTF-8 TXT.";
class IntakeError extends Error {}
function requireValid(ok: unknown, message: string): asserts ok {
  if (!ok) throw new IntakeError(message);
}

function xml(text: string, root: string) {
  requireValid(
    !/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(text) &&
      !text.includes("\0") &&
      text.split("<", 30001).length <= 30000,
    invalidDoc,
  );
  const doc = new DOMParser().parseFromString(text, "application/xml");
  requireValid(
    doc.documentElement.localName === root &&
      !doc.getElementsByTagName("parsererror").length,
    invalidDoc,
  );
  return doc.documentElement;
}

function wordText([types, relationships, body]: string[]) {
  const manifest = xml(types, "Types");
  const links = xml(relationships, "Relationships");
  requireValid(
    [...manifest.children].some(
      (e) =>
        e.localName === "Override" &&
        e.getAttribute("PartName") === "/word/document.xml" &&
        e.getAttribute("ContentType") ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
    ) &&
      [...links.children].some(
        (e) =>
          e.localName === "Relationship" &&
          e.getAttribute("Type")?.endsWith("/officeDocument") &&
          /^\/?word\/document\.xml$/.test(e.getAttribute("Target") ?? "") &&
          e.getAttribute("TargetMode") !== "External",
      ),
    invalidDoc,
  );
  requireValid(
    manifest.namespaceURI ===
      "http://schemas.openxmlformats.org/package/2006/content-types" &&
      links.namespaceURI ===
        "http://schemas.openxmlformats.org/package/2006/relationships",
    invalidDoc,
  );
  const doc = xml(body, "document");
  const ns = doc.namespaceURI;
  requireValid(
    ns === "http://schemas.openxmlformats.org/wordprocessingml/2006/main" ||
      ns === "http://purl.oclc.org/ooxml/wordprocessingml/main",
    invalidDoc,
  );
  const main = doc.getElementsByTagNameNS(ns, "body");
  requireValid(main.length === 1 && main[0].parentElement === doc, invalidDoc);
  let result = "";
  function read(el: Element, depth: number) {
    requireValid(depth <= 80, invalidDoc);
    if (el.namespaceURI === ns) {
      if (el.localName === "del" || el.localName === "moveFrom") return;
      requireValid(el.localName !== "altChunk", invalidDoc);
      if (el.localName === "t") {
        requireValid(!el.childElementCount, invalidDoc);
        result += el.textContent ?? "";
      }
      if (el.localName === "tab") result += "\t";
      if (el.localName === "br" || el.localName === "cr") result += "\n";
    }
    for (const child of el.children) read(child, depth + 1);
    if (el.namespaceURI === ns && el.localName === "p") result += "\n";
    requireValid(result.length <= textLimit + 1, oversized);
  }
  read(main[0], 0);
  return result.replace(/\n$/, "");
}

function docx(bytes: Uint8Array, signal: AbortSignal, report: Report) {
  return new Promise<string>((resolve, reject) => {
    const worker = new Worker(new URL("./archive.worker.ts", import.meta.url), {
      type: "module",
    });
    signal.addEventListener(
      "abort",
      () => {
        worker.terminate();
        reject(signal.reason);
      },
      { once: true },
    );
    worker.onerror = () => {
      worker.terminate();
      reject(new Error(invalidDoc));
    };
    worker.onmessage = ({ data }) => {
      if (data.progress) {
        report(data.progress);
        return;
      }
      worker.terminate();
      if (data.error) {
        reject(new Error(data.error));
        return;
      }
      report("Reading paragraphs and tables");
      try {
        resolve(wordText(data.xml));
      } catch (err) {
        reject(err instanceof IntakeError ? err : new Error(invalidDoc));
      }
    };
    worker.postMessage(bytes, [bytes.buffer]);
  });
}

async function pdf(bytes: Uint8Array, signal: AbortSignal, report: Report) {
  report("Opening PDF and checking pages");
  const [lib, { default: url }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  signal.throwIfAborted();
  const port = new Worker(url, { type: "module" });
  const worker = lib.PDFWorker.create({ port });
  const loading = lib.getDocument({
    data: bytes,
    worker,
    stopAtErrors: true,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    enableXfa: false,
    verbosity: 0,
  });
  const shutdown = () => {
    port.terminate();
    worker.destroy();
  };
  signal.addEventListener("abort", shutdown, { once: true });
  try {
    const doc = await loading.promise;
    requireValid(
      doc.numPages > 0 && doc.numPages <= pageLimit,
      "PDFs can have up to 25 pages. Split the file and try again.",
    );
    const { info } = await doc.getMetadata();
    requireValid(
      !(info as { EncryptFilterName?: string }).EncryptFilterName,
      locked,
    );
    const blankPages: number[] = [];
    const pages = doc.numPages;
    let original = "";
    for (let i = 1; i <= pages; i++) {
      report("Reading PDF page " + i + " of " + pages);
      const page = await doc.getPage(i);
      const reader = page.streamTextContent().getReader();
      let text = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if (typeof item.str !== "string") continue;
          if (text && !/\s$/.test(text) && item.str && !/^\s/.test(item.str))
            text += " ";
          text += item.str;
          if (item.hasEOL) text += "\n";
          requireValid(original.length + text.length <= textLimit, oversized);
        }
      }
      if (!text.trim()) blankPages.push(i);
      original += (i > 1 ? "\n\n" : "") + text;
      requireValid(original.length <= textLimit, oversized);
      page.cleanup();
    }
    requireValid(
      !!original.trim(),
      "No selectable text was found. This PDF may be scanned. Use a text-based copy or type the description directly. Image recognition is unavailable.",
    );
    return { pages, blankPages, original };
  } catch (e) {
    if (e instanceof IntakeError) throw e;
    throw new IntakeError(
      e instanceof Error && e.name === "PasswordException"
        ? locked
        : invalidPdf,
    );
  } finally {
    signal.removeEventListener("abort", shutdown);
    shutdown();
  }
}

export async function extract(
  file: File,
  signal: AbortSignal,
  report: Report,
): Promise<DocumentSource> {
  const format = formatOf(file.name);
  requireValid(
    format,
    "Choose a PDF, DOCX or UTF-8 TXT file with a simple filename up to 200 characters.",
  );
  requireValid(
    file.size > 0 && file.size <= documentBytes,
    "Choose a nonempty file up to 3 MiB.",
  );
  report("Checking file type and size");
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw Error(
      "The file could not be read. Check access or select a local copy.",
    );
  }
  signal.throwIfAborted();
  const header = new TextDecoder().decode(bytes.subarray(0, 12));
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf)
    throw Error(
      "This file may be encrypted or in an older Word format. Save an unlocked DOCX copy.",
    );
  const isZip = header.startsWith("PK\x03\x04");
  const isPdf = header.startsWith("%PDF-");
  const base: Omit<DocumentSource, "original"> = {
    filename: file.name,
    format,
    size: file.size,
    pages: null,
    blankPages: [],
  };
  let source: DocumentSource;
  if (format === "pdf") {
    // Avoid accepting damaged files via PDF.js cross-reference recovery.
    const trailer = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(
      new TextDecoder().decode(bytes.slice(-1024)),
    );
    requireValid(
      /^%PDF-(?:1\.[0-7]|2\.0)\s/.test(header) && trailer,
      invalidPdf,
    );
    const offset = Number(trailer[1]);
    requireValid(
      offset > 0 &&
        offset < bytes.length &&
        /^(?:xref\s|\d+\s+\d+\s+obj\b)/.test(
          new TextDecoder().decode(bytes.subarray(offset, offset + 64)),
        ),
      invalidPdf,
    );
    try {
      source = { ...base, ...(await pdf(bytes, signal, report)) };
    } catch (e) {
      if (e instanceof IntakeError) throw e;
      throw Error(
        "The PDF reader could not start. Reload or use a UTF-8 TXT copy.",
      );
    }
  } else if (format === "docx") {
    requireValid(isZip, invalidDoc);
    report("Checking the DOCX archive");
    source = { ...base, original: await docx(bytes, signal, report) };
  } else {
    requireValid(
      !isPdf && !isZip,
      "The content does not match TXT. Choose the original PDF or DOCX.",
    );
    report("Decoding UTF-8 text");
    let original;
    try {
      original = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw Error(
        "Invalid text encoding. Save a UTF-8 TXT copy and try again.",
      );
    }
    source = { ...base, original };
  }
  requireValid(source.original.length <= textLimit, oversized);
  requireValid(
    validDocument(source),
    "No usable plain text was found. Check for binary data or empty content and export a UTF-8 TXT copy.",
  );
  return source;
}
