export type Mode = "demo" | "ml_only" | "live";
export type Code =
  | "F"
  | "A"
  | "L"
  | "LF"
  | "MN"
  | "O"
  | "PE"
  | "SC"
  | "SE"
  | "US"
  | "FT"
  | "PO";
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
export interface Requirement {
  id: string;
  text: string;
  source_excerpt: string;
  ml_prediction: {
    predicted_label: Code;
    predicted_name: string;
    probabilities_available: false;
    classifier: string;
    calibration_note: string;
  };
  demo_suggested_category: Code | null;
  gemini_suggested_category: Code | null;
  user_corrected_category: Code | null;
  user_correction_reason: string | null;
  effective_category: Code;
  effective_category_name: string;
  agreement_status: "agree" | "disagree" | "ml_only" | "user_override";
  needs_review: boolean;
  review_reason: string | null;
  status: "confirmed" | "tentative" | "needs_clarification";
  extraction_rationale: string;
}
interface Answer {
  question_id: string;
  answer: string;
}
export interface Correction {
  requirement_id: string;
  corrected_category: Code;
  reason?: string | null;
}
interface State {
  brief_id: string;
  requirements: Requirement[];
  gaps: {
    id: string;
    description: string;
    severity: string;
    related_requirement_ids: string[];
  }[];
  clarification_questions: {
    id: string;
    question: string;
    reason: string;
    related_requirement_ids: string[];
    related_gap_ids: string[];
    status: "open" | "answered";
    user_answer: string | null;
  }[];
}
export interface Brief extends State {
  original_description: string;
  mode: "offline_demo" | "ml_only" | "live_gemini";
  confirmed_answers: Answer[];
  user_corrections: Correction[];
  simulation_notice: string | null;
  model_disclaimer: string;
  unresolved_questions_count: number;
  summary: {
    total_requirements: number;
    by_effective_category: Partial<Record<Code, number>>;
    needs_review_count: number;
    answered_questions_count: number;
  };
}
export interface Analyze {
  project_description: string;
  mode: Mode;
}
export interface Clarify extends Analyze, State {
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
): Clarify {
  const { brief_id, requirements, gaps, clarification_questions } = b;
  return {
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
  data?: Analyze | Clarify,
): Promise<T> {
  const res = await fetch(base + path, {
    redirect: "error",
    credentials: "omit",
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
  health: (s: AbortSignal) => request<Health>("/health", s),
  model: (s: AbortSignal) => request<Model>("/api/model-info", s),
  submit: (s: AbortSignal, data: Analyze | Clarify) =>
    request<Brief>(
      "brief_id" in data ? "/api/clarify" : "/api/analyze",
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
