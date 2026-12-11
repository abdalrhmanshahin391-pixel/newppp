import { useId, useState } from "react";
import { Loader2, Plus } from "lucide-react";

function errorText(cause: unknown) {
  return cause instanceof Error && cause.message ? cause.message : "ما زبط الحفظ. جرّب مرة ثانية.";
}

/**
 * A picker with "+ new" beside it: choosing «جديدة» turns it into a name field. Also used by the
 * free conversation's card place (CardPlacePicker).
 */
export function Picker({
  label,
  value,
  options,
  disabled,
  newLabel,
  placeholder,
  onChoose,
  onCreate,
}: {
  label: string;
  value: string;
  options: { id: string; name: string }[];
  disabled?: boolean;
  newLabel: string;
  placeholder: string;
  onChoose: (id: string) => void;
  onCreate: (name: string) => Promise<void> | void;
}) {
  const id = useId();
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function create() {
    const clean = name.trim();
    if (!clean || busy) return;
    setBusy(true);
    setProblem("");
    try {
      await onCreate(clean);
      setName("");
      setMaking(false);
    } catch (cause) {
      setProblem(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="st-save-field">
      <label htmlFor={id} className="st-save-label">
        {label}
      </label>
      {making ? (
        <div className="st-save-new">
          {problem && <p role="alert">{problem}</p>}
          <input
            id={id}
            value={name}
            autoFocus
            maxLength={120}
            dir="auto"
            placeholder={placeholder}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void create();
              }
              if (event.key === "Escape") setMaking(false);
            }}
          />
          <button
            type="button"
            className="rita-btn rita-btn-primary rita-btn-sm"
            disabled={!name.trim() || busy}
            onClick={() => void create()}
          >
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : "أضف"}
          </button>
          <button
            type="button"
            className="rita-btn rita-btn-quiet rita-btn-sm"
            onClick={() => setMaking(false)}
          >
            إلغاء
          </button>
        </div>
      ) : (
        <div className="st-save-row">
          <select
            id={id}
            value={value}
            disabled={disabled}
            onChange={(event) => onChoose(event.target.value)}
          >
            <option value="">{options.length ? "اختار…" : "ما في لسا"}</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="st-save-plus"
            disabled={disabled}
            onClick={() => setMaking(true)}
          >
            <Plus size={15} aria-hidden="true" />
            {newLabel}
          </button>
        </div>
      )}
    </div>
  );
}
