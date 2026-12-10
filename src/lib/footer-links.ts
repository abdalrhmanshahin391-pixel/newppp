export type FooterColumn = { heading: string; links: { label: string; to: string }[] };

/** The footer's columns: the same places the header and /learn lead to, nothing retired. */
export function footerColumns(ar: boolean, offersEnabled: boolean): FooterColumn[] {
  return [
    {
      heading: ar ? "يوزيوا" : "Uzywa",
      links: [
        { label: ar ? "محادثة حرة" : "Free conversation", to: "/rita-conversations" },
        { label: ar ? "محادثة حيّة" : "Live conversation", to: "/rita-live" },
        { label: ar ? "دروس يوزيوا" : "Uzywa's lessons", to: "/rita-lessons" },
      ],
    },
    {
      heading: ar ? "اقرأ والعب" : "Read and play",
      links: [
        { label: ar ? "المكتبة" : "Library", to: "/books" },
        { label: ar ? "دفتري" : "Notebook", to: "/books/notebook" },
        { label: ar ? "الألعاب" : "Games", to: "/games" },
      ],
    },
    {
      heading: ar ? "أدوات الدراسة" : "Study tools",
      links: [
        { label: ar ? "البطاقات" : "Flashcards", to: "/study" },
        { label: ar ? "مختبر المحاضرات" : "Lecture Lab", to: "/study/lectures" },
        { label: ar ? "قائمة المهام" : "To-do list", to: "/study/todo" },
        { label: ar ? "جدول الامتحانات" : "Exam schedule", to: "/study/exams" },
      ],
    },
    {
      heading: ar ? "المجتمع" : "Community",
      links: [
        { label: ar ? "بطاقات مشتركة" : "Shared flashcards", to: "/share" },
        { label: ar ? "شارك مجموعة" : "Share a deck", to: "/share/new" },
        { label: ar ? "الصفوف والمجموعات" : "Classrooms & groups", to: "/spaces" },
      ],
    },
    {
      heading: ar ? "الحساب" : "Account",
      links: [
        { label: ar ? "الخطط والأسعار" : "Plans & pricing", to: "/pricing" },
        ...(offersEnabled ? [{ label: ar ? "عروض خاصة" : "Special offers", to: "/offers" }] : []),
      ],
    },
  ];
}
