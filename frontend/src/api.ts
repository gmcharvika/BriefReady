import type { MLPrediction, BriefResponse as Brief, CategoryCorrection as Correction, ConfirmedAnswer as Answer,
  VerifiedRequirement as Requirement } from "./projectTypes";
export type { Brief, Correction, Requirement };
export type Code = Requirement["effective_category"];
export type Mode = "demo" | "ml_only" | "live";
export interface Health {
  status: "ok" | "degraded";
  model_loaded: boolean;
  live_gemini_enabled: boolean;
  gemini_configured: boolean;
  gemini_model: string;
  demo_mode_default: boolean;
  version: string;
}
export interface Model {
  class_labels: Code[];
  class_names: Record<Code, string>;
  classifier_class: string;
  dataset: {
    raw_record_count: number;
    processed_record_count: number;
    processed_csv_sha256: string;
  };
  evaluation_results: {
    held_out_test_metrics: { accuracy: number; macro_f1: number };
  };
  probability_disclaimer: string;
}
type State = Pick<Brief, "brief_id" | "requirements" | "gaps" | "clarification_questions">;
export interface Analyze {
  project_description: string;
  mode: Mode;
}
export interface Clarify extends Analyze, State {
  source_model?: string;
  answers: Answer[];
  corrections: Correction[];
  confirmed_answers_history: Answer[];
}
export const modes = {
  demo: "Offline Demo",
  ml_only: "ML Only",
  live: "Live AI",
};
export function modeOf(b: Brief): Mode {
  return b.mode === "offline_demo"
    ? "demo"
    : b.mode === "live_gemini"
      ? "live"
      : "ml_only";
}
export function clarification(
  b: Brief,
  answers: Answer[],
  corrections: Correction[],
  regenerate = false,
): Clarify {
  const { brief_id, requirements, gaps, clarification_questions } = b;
  const record = b.mode==="live_gemini" && !regenerate;
  return {
    ...(record ? {source_model: b.ai_provider_model!} : {}),
    brief_id,
    requirements,
    gaps,
    clarification_questions,
    answers,
    corrections,
    project_description: b.original_description,
    confirmed_answers_history: b.confirmed_answers,
    mode: modeOf(b),
  };
}
let demoCode = "";
export function containsDemoCode(text: string) {
  return demoCode.length === 43 && text.includes(demoCode);
}
export function setDemoCode(code: string) {
  demoCode = code;
}
export class AccessRequired extends Error {}
const base = import.meta.env.PROD ? "" : (
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/$/, "");
async function request<T>(
  path: string,
  signal: AbortSignal,
  data?: Analyze | Clarify | { statements: string[] },
): Promise<T> {
  const res = await fetch(base + path, {
    redirect: "error",
    credentials: base ? "omit" : "same-origin",
    headers: {
      ...(data ? { "Content-Type": "application/json" } : {}),
      ...(!base && demoCode ? { Authorization: "Bearer " + demoCode } : {}),
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(135000)]),
    ...(data
      ? {
          method: "POST",
          body: JSON.stringify(data),
        }
      : {}),
  });
  const body = await res.json().catch(() => null);
  if (!base && res.status === 401 && body?.error_code === "DEMO_ACCESS_REQUIRED") {
    demoCode = "";
    throw new AccessRequired("Enter a valid demo code.");
  }
  if (!res.ok || !body)
    throw Error(
      body?.message ||
        (res.status === 413
          ? "Brief exceeds the server size limit."
          : "Unexpected server response. Check the API address."),
    );
  return body;
}
export const api = {
  classify: (signal: AbortSignal, statements: string[]) =>
    request<MLPrediction[]>("/api/classify", signal, { statements }),
  health: (s: AbortSignal) => request<Health>("/health", s),
  model: (s: AbortSignal) => request<Model>("/api/model-info", s),
  submit: (s: AbortSignal, data: Analyze | Clarify) =>
    request<Brief>(
      "source_model" in data ? "/api/clarify/record" : "brief_id" in data ? "/api/clarify" : "/api/analyze",
      s,
      data,
    ),
};
export const conflict = (r: Requirement) =>
  !!r.gemini_suggested_category &&
  r.gemini_suggested_category !== r.ml_prediction.predicted_label;
export const comparison = (r: Requirement) =>
  r.gemini_suggested_category
    ? conflict(r)
      ? "Models disagree"
      : "Models agree"
    : r.demo_suggested_category
      ? "Simulated suggestion"
      : "ML only";
