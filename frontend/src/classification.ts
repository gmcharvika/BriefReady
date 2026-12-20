import type { Code } from "./api";
import { names, type MLPrediction } from "./projectTypes";

export const explanations: Record<Code, string> = {
  F: "A task or action the software must perform.",
  A: "When people need the service to be up and running.",
  L: "Laws, regulations or contracts the software must follow.",
  LF: "How the interface looks, including layout and colours.",
  MN: "How easily the software can be corrected or updated.",
  O: "The environment or conditions needed to run the software.",
  PE: "How quickly the software responds or how many tasks it handles.",
  SC: "How the system handles increases in users, data or work.",
  SE: "How access and information are protected.",
  US: "How easily people can learn and use the software.",
  FT: "How the service keeps working when something fails.",
  PO: "How easily the software can move to a different platform.",
};
export type Item = { line: number; text: string };
export type Result = Item & { code: Code };
export type Scratchpad = { input: string; results: Result[] };

export function parseStatements(input: string) {
  const items: Item[] = [];
  let total = 0;
  for (const [i, raw] of input.split(/\r\n?|\n/).entries()) {
    const text = raw.trim();
    if (!text) continue;
    const line = i + 1;
    if (/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(raw))
      return {
        items,
        error: "Remove tabs or control characters on line " + line + ".",
      };
    const n = Array.from(text).length;
    if (n > 1000)
      return {
        items,
        error: "Shorten line " + line + " to 1,000 characters or fewer.",
      };
    total += n;
    if (total > 12000)
      return {
        items,
        error: "Split this batch into groups of up to 12,000 characters.",
      };
    if (items.length === 50)
      return {
        items,
        error:
          "Use up to 50 statements per batch. No statements were submitted.",
      };
    items.push({ line, text });
  }
  return { items, error: "" };
}

export function matchResults(
  items: Item[],
  predictions: MLPrediction[],
): Result[] {
  const invalid =
    "The model returned incomplete or inconsistent results. Try again.";
  if (!Array.isArray(predictions) || predictions.length !== items.length)
    throw Error(invalid);
  return items.map((item, i) => {
    const p = predictions[i];
    if (
      !p ||
      typeof p.predicted_label !== "string" ||
      !Object.hasOwn(names, p.predicted_label) ||
      names[p.predicted_label] !== p.predicted_name ||
      p.probabilities_available !== false
    )
      throw Error(invalid);
    return { ...item, code: p.predicted_label };
  });
}

export const group = (code: Code) =>
  code === "F" ? "Functional" : "Non-functional";

// Treat even quoted cells as potentially executable in spreadsheet apps.
export function safeCell(value: string) {
  return /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(value) ? "'" + value : value;
}
export function exportRows(rows: Result[], format: "csv" | "clipboard") {
  const fields = [
    ["Line", "Statement", "Type", "Category", "Code", "Meaning"],
    ...rows.map((r) => [
      String(r.line),
      r.text,
      group(r.code),
      names[r.code],
      r.code,
      explanations[r.code],
    ]),
  ];
  return fields
    .map((row) =>
      row
        .map((value) => {
          const safe = safeCell(value);
          return format === "csv"
            ? '"' + safe.replaceAll('"', '""') + '"'
            : safe;
        })
        .join(format === "csv" ? "," : "\t"),
    )
    .join("\r\n");
}
