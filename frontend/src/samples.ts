import hackhub from "../../examples/hackhub.briefready.json?raw";
import library from "../../examples/library.briefready.json?raw";
import type { Mode } from "./api";

export type Example = {
  id: string;
  name: string;
  description: string;
  text: string;
  mode?: Mode;
};

export const samples = {
  editable: [
    {
      id: "little-oven",
      name: "Little Oven",
      description:
        "Take custom cake orders and notify customers at pickup time.",
      mode: "demo",
      text: "My aunt runs a small home bakery and wants some kind of website because customers keep messaging her on WhatsApp and she sometimes forgets their orders. People should be able to see what cakes she makes and order customized birthday cakes. Sometimes she's too busy and needs to stop accepting orders. She wants customers to know when their cakes are ready. Prices might change depending on the size and design. It should look pretty, be simple to use and work well on phones. She doesn't know what else she needs and doesn't want anything too complicated.",
    },
    {
      name: "Campus library",
      id: "campus-library",
      description: "Search for books, reserve a copy and manage returns.",
      text: "Students should be able to search the library catalogue and reserve available books. Librarians must be able to manage returns. The search should be fast. Student records must be secure. The service must handle 500 concurrent users during exams.",
    },
    {
      name: "Clinic scheduler",
      id: "clinic-scheduler",
      description: "Book visits, send reminders and protect patient notes.",
      text: "Patients can book or reschedule appointments with a doctor. Send a reminder 24 hours before each visit. Access to patient notes must be secure. The booking page should be easy to use on mobile devices.",
    },
    {
      name: "Local marketplace",
      id: "local-marketplace",
      description: "List products, track orders and confirm payments.",
      text: "Local makers can publish products and track orders. Buyers must receive an email after payment. The store should be scalable and reliable. Pages must load in under two seconds on a mobile connection.",
    },
  ] satisfies Example[],
  worked: [
    {
      id: "northbridge-library",
      name: "Northbridge Library",
      description:
        "Explore reviewed requirements, acceptance criteria and test cases.",
      contents: library,
    },
    {
      id: "hackhub",
      name: "HackHub — College Hackathon Management",
      description:
        "Open or reset the worked example. Eight local predictions, prepared questions and simulated reviews.",
      contents: hackhub,
    },
  ],
};

export const littleOven = samples.editable.find(
  (item) => item.id === "little-oven",
)!;
