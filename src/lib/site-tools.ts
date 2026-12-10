/**
 * The study tools on /learn («ادرس ونظّم وقتك بمادتك الخاصة» and «ادرس مع غيرك»): their names,
 * one line each and where they open. /learn's own view (LearnHomeView) decides their order.
 */

export type Bi = { en: string; ar: string };

export type ToolDef = {
  key: string;
  /** "ai": the tool uses Uzywa's AI (its card says so). */
  column: "no-ai" | "ai" | "together";
  to: string;
  params?: Record<string, string>;
  name: Bi;
  line: Bi;
};

export const TOOLS: ToolDef[] = [
  {
    key: "flashcards",
    column: "no-ai",
    to: "/study",
    name: { en: "My flashcards", ar: "بطاقاتي" },
    line: {
      en: "Build subjects, fill them with cards and study the combo you pick.",
      ar: "أنشئ المواد، املأها ببطاقات، وادرس ما تختاره منها.",
    },
  },
  {
    key: "todo",
    column: "no-ai",
    to: "/study/todo",
    name: { en: "To-do list", ar: "قائمة المهام" },
    line: {
      en: "Plan the day, set priorities and keep your revision streak alive.",
      ar: "خطّط يومك، رتّب الأولويات، وحافظ على سلسلة مراجعتك.",
    },
  },
  {
    key: "exams",
    column: "no-ai",
    to: "/study/exams",
    name: { en: "Exam schedule", ar: "جدول الامتحانات" },
    line: {
      en: "Drop every exam onto a clean month calendar and see what is next.",
      ar: "ضع كل امتحان على تقويم شهري واضح واعرف ما القادم.",
    },
  },
  {
    key: "lecture-lab",
    column: "ai",
    to: "/study/lectures",
    name: { en: "Lecture Lab", ar: "مختبر المحاضرات" },
    line: {
      en: "Drop today's lecture in and get short questions with two-line notes.",
      ar: "ارفع محاضرة اليوم واحصل على أسئلة قصيرة مع ملاحظات مختصرة.",
    },
  },
  {
    key: "shared-decks",
    column: "together",
    to: "/share",
    name: { en: "Shared flashcards", ar: "بطاقات مشتركة" },
    line: {
      en: "Publish your decks and save the ones other students made.",
      ar: "انشر مجموعاتك واحفظ ما نشره غيرك.",
    },
  },
  {
    key: "spaces",
    column: "together",
    to: "/spaces",
    name: { en: "Classrooms & groups", ar: "الصفوف والمجموعات" },
    line: {
      en: "Shared deck folders, members and announcements in one place.",
      ar: "مجلدات مشتركة وأعضاء وإعلانات في مكان واحد.",
    },
  },
];
