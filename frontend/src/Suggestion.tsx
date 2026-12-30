import type { ReactNode } from "react";

export function Suggestion({
  children,
  use,
  label = "Prepared example",
  disabled = false,
}: {
  children: ReactNode;
  use: () => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <details className="insert-idea">
      <summary>{label} · View suggestion</summary>
      <div>{children}</div>
      <button type="button" disabled={disabled} onClick={use}>
        Use suggestion
      </button>
    </details>
  );
}

const answers = new Map([
  ["How fast should submission confirmation be?", "Within two seconds."],
  [
    "Who can access confidential project submissions?",
    "Only assigned judges and authorized organizers.",
  ],
  ["When should reminders be sent?", "30 minutes before submissions close."],
  ["When does submission close?", "At the end of the 24-hour hackathon."],
]);
export const preparedAnswer = (question: string) => answers.get(question);
