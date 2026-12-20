import type { Discovery, DiscoveryAnswers } from "./projectTypes";

export type Topic = keyof DiscoveryAnswers;
type Prompt = {
  title: string;
  label: string;
  hint: string;
  options: string[];
};

export const prompts: Record<Topic, Prompt> = {
  kind: {
    title: "What are you building?",
    label: "Project type",
    hint: "Choose the closest match or describe your own idea, such as a neighbourhood tool library.",
    options: [
      "Booking service",
      "Online shop",
      "Learning space",
      "Team workspace",
    ],
  },
  purpose: {
    title: "What should it help people do?",
    label: "Purpose",
    hint: "Think of the problem people face today. For example, patients have to call to find an available appointment.",
    options: [
      "Save time",
      "Find information",
      "Coordinate work",
      "Reduce paperwork",
    ],
  },
  users: {
    title: "Who will use it?",
    label: "Intended users",
    hint: "Think about the people who use the service and those who manage it. For example, a school portal might serve parents and teachers.",
    options: ["Visitors", "Members", "Staff"],
  },
  features: {
    title: "What should people be able to do?",
    label: "Core features",
    hint: "Start with one important task. For example, a reader might search a catalogue and reserve a book.",
    options: ["Search records", "Save favourites", "Receive reminders"],
  },
  platforms: {
    title: "Where will people use it?",
    label: "Target platforms",
    hint: "A website opens in a browser. A phone or desktop app is installed on a device.",
    options: [
      "Website",
      "Android app",
      "iPhone app",
      "Desktop app",
      "Tablet app",
    ],
  },
  design: {
    title: "How should it look and feel?",
    label: "Design preferences",
    hint: "Consider how people read and move around. For example, large controls can help people use a phone outdoors.",
    options: [
      "Minimal layout",
      "Large text",
      "Strong contrast",
      "Dark theme",
      "Keyboard navigation",
    ],
  },
  performance: {
    title: "How fast should it feel?",
    label: "Performance",
    hint: "Name a task, a time or a busy period. For example, show search results within two seconds.",
    options: ["Fast page loads", "Quick search results", "Handle busy periods"],
  },
  security: {
    title: "What needs protection?",
    label: "Security",
    hint: "Think about who may see or change information. For example, only staff can edit booking details.",
    options: [
      "Require sign-in",
      "Limit access by role",
      "Keep personal details private",
    ],
  },
  operations: {
    title: "How should the service keep running?",
    label: "Operations",
    hint: "Consider support, outages and recovery. A backup is a spare copy of information that can be restored if something goes wrong.",
    options: [
      "Daily backups",
      "Notify staff of outages",
      "Work without internet",
      "Available around the clock",
    ],
  },
  constraints: {
    title: "What limits should we know about?",
    label: "Constraints",
    hint: "Include a budget, a deadline or a tool you already use. For example, launch before the next school term.",
    options: ["Fixed budget", "Launch deadline", "Use existing tools"],
  },
  additional: {
    title: "Anything else to include?",
    label: "Additional information",
    hint: "Mention special cases or things to leave out. For example, the first release will cover one location.",
    options: [],
  },
};

export const steps: { title: string; topics: Topic[] }[] = [
  { title: "Project idea", topics: ["kind", "purpose"] },
  { title: "People", topics: ["users"] },
  { title: "Features", topics: ["features"] },
  { title: "Platforms", topics: ["platforms"] },
  { title: "Design", topics: ["design"] },
  { title: "Expectations", topics: ["performance", "security", "operations"] },
  { title: "Other details", topics: ["constraints", "additional"] },
];
const topics = steps.flatMap((s) => s.topics);
const examples = new Map<string, { users: string[]; features: string[] }>([
  [
    "Booking service",
    {
      users: ["Customers", "Service providers"],
      features: [
        "Book appointments",
        "Reschedule visits",
        "Check availability",
      ],
    },
  ],
  [
    "Online shop",
    {
      users: ["Shoppers", "Sellers"],
      features: ["Browse products", "Manage a basket", "Track orders"],
    },
  ],
  [
    "Learning space",
    {
      users: ["Students", "Teachers"],
      features: ["Find courses", "Submit assignments", "Track progress"],
    },
  ],
  [
    "Team workspace",
    {
      users: ["Team leads", "Contributors"],
      features: ["Assign tasks", "Share files", "Track deadlines"],
    },
  ],
]);

export function suggestions(key: Topic, answers: DiscoveryAnswers) {
  const match = examples.get(answers.kind.selected[0]);
  const context =
    match && (key === "features" || key === "users") ? match[key] : [];
  // Preserve choices even when a different project type is selected later.
  return [
    ...new Set([...context, ...prompts[key].options, ...answers[key].selected]),
  ];
}

export function startDiscovery(): Discovery {
  return {
    active: true,
    step: 0,
    answers: Object.fromEntries(
      topics.map((key) => [key, { selected: [] as string[], custom: "" }]),
    ) as DiscoveryAnswers,
    edit: null,
  };
}

export function validAnswers(answers: DiscoveryAnswers) {
  return topics.every((key) => {
    const { selected } = answers[key];
    const known = new Set(prompts[key].options);
    if (key === "features" || key === "users")
      for (const group of examples.values())
        for (const option of group[key]) known.add(option);
    return (
      (key !== "kind" || selected.length <= 1) &&
      selected.length === new Set(selected).size &&
      selected.every((s) => known.has(s))
    );
  });
}

export function answerText(answers: DiscoveryAnswers, key: Topic) {
  const { selected, custom } = answers[key];
  return [...selected, custom.trim()].filter(Boolean).join(", ");
}

export function describe(answers: DiscoveryAnswers) {
  return topics
    .flatMap((key) => {
      const text = answerText(answers, key);
      return text
        ? [prompts[key].label + " — " + text + (/[.!?]$/.test(text) ? "" : ".")]
        : [];
    })
    .join("\n");
}

export function reviewText(d: Discovery) {
  return d.edit?.text ?? describe(d.answers);
}
export function needsReview(d: Discovery) {
  return !!d.edit && d.edit.generated !== describe(d.answers);
}
