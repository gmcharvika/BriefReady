import type { DocumentSource } from "./projectTypes";

export const documentBytes = 3 * 1024 * 1024;
export const textLimit = 20000;
export const pageLimit = 25;

export function formatOf(filename: string) {
  if (
    filename.length > 200 ||
    /[/\\:\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(filename)
  )
    return;
  const ext = filename.toLowerCase().match(/^.+\.(pdf|docx|txt)$/)?.[1];
  if (ext === "txt" || ext === "docx" || ext === "pdf") return ext;
}

export function plainText(text: string) {
  return text.length <= textLimit && !/[^\P{Cc}\n\t\r]|\p{Cs}/u.test(text);
}

export function validDocument(s: DocumentSource) {
  const pages = s.pages;
  return (
    formatOf(s.filename) === s.format &&
    s.size > 0 &&
    s.size <= documentBytes &&
    plainText(s.original) &&
    !!s.original.trim() &&
    (s.format === "pdf"
      ? pages !== null &&
        pages > 0 &&
        pages <= pageLimit &&
        s.blankPages.length < pages &&
        s.blankPages.every(
          (n, i) => n > (s.blankPages[i - 1] ?? 0) && n <= pages,
        )
      : pages === null && !s.blankPages.length)
  );
}
