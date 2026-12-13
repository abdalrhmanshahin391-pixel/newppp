// Where a free conversation's cards go (Dec 2026): a subject and a sub-subject on the flashcards
// board of the language being learned. Before a new conversation it is chosen above the start
// circle (the circle waits for it); the sentence panel shows the same picker for an older
// conversation that has none. A new subject or sub-subject is made on the board at once.
import { useMemo, useState } from "react";
import { FolderOpen } from "lucide-react";
import { Picker } from "@/components/rita-study/SavePicker";
import { useStudySubjects } from "@/lib/use-study-subjects";
import type { CardPlace } from "@/lib/free-talk-cards";
import "@/components/rita-study/study-practice.css";
import "./card-place.css";

export function CardPlacePicker({
  value,
  onChange,
  title = "وين بدك تنحفظ جمل هالمحادثة؟",
  hint = "من مواضيع الفلاش كاردز تبعتك. البطاقات اللي بتحفظها من جملك بتروح هون.",
  dark = false,
  chosenLabel = "الجمل بتنحفظ في",
}: {
  value: CardPlace | null;
  onChange: (place: CardPlace) => void;
  /** Empty: no heading (the call window has its own). */
  title?: string;
  hint?: string;
  /** White on the call window's black. */
  dark?: boolean;
  /** The words before the chosen place ("the sentences go to"). */
  chosenLabel?: string;
}) {
  const board = useStudySubjects();
  const [editing, setEditing] = useState(!value);
  const [subject, setSubject] = useState(value?.subject ?? "");
  const [sub, setSub] = useState(value?.sub ?? "");

  const subjects = useMemo(
    () => board.subjects.map((row) => ({ id: row.name, name: row.name })),
    [board.subjects],
  );
  const subs = useMemo(
    () =>
      (board.subjects.find((row) => row.name === subject)?.subs ?? []).map((row) => ({
        id: row.name,
        name: row.name,
      })),
    [board.subjects, subject],
  );

  const choose = (nextSubject: string, nextSub: string) => {
    setSubject(nextSubject);
    setSub(nextSub);
    if (nextSubject && nextSub) {
      onChange({ subject: nextSubject, sub: nextSub });
      setEditing(false);
    }
  };

  if (value && !editing) {
    return (
      <div className="ft-place is-chosen" dir="rtl">
        <FolderOpen size={15} aria-hidden="true" />
        <span className="ft-place-where">
          {chosenLabel}{" "}
          <b dir="auto">
            {value.subject} / {value.sub}
          </b>
        </span>
        <button
          type="button"
          className="ft-place-change"
          onClick={() => {
            setSubject(value.subject);
            setSub(value.sub);
            setEditing(true);
          }}
        >
          غيّر
        </button>
      </div>
    );
  }

  return (
    <section
      className={dark ? "ft-place is-dark" : "ft-place"}
      dir="rtl"
      aria-label={title || "مكان حفظ الجمل"}
    >
      {title && <p className="ft-place-title">{title}</p>}
      {hint && <p className="ft-place-hint">{hint}</p>}
      <div className="ft-place-grid">
        <Picker
          label="الموضوع"
          value={subject}
          options={subjects}
          newLabel="جديد"
          placeholder="اسم الموضوع"
          onChoose={(id) => choose(id, "")}
          onCreate={(name) => {
            board.ensureDestination(name);
            choose(name, "");
          }}
        />
        <Picker
          label="الموضوع الفرعي"
          value={sub}
          options={subs}
          disabled={!subject}
          newLabel="جديد"
          placeholder="اسم الموضوع الفرعي"
          onChoose={(id) => choose(subject, id)}
          onCreate={(name) => {
            board.ensureDestination(subject, name);
            choose(subject, name);
          }}
        />
      </div>
      {value && (
        <button type="button" className="ft-place-change" onClick={() => setEditing(false)}>
          خلّيه {value.subject} / {value.sub}
        </button>
      )}
    </section>
  );
}
