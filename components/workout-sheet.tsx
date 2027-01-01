"use client";

import { Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { addDays, personName, TYPES, type PersonId, type TypeId, type Workout } from "@/lib/data";
import { Avatar } from "./avatar";
import { TypeIcon } from "./type-icon";

type Props = {
  person: PersonId;
  today: string;
  /** When set, the sheet edits this workout instead of creating one. */
  editing?: Workout;
  onSave: (type: TypeId, date: string) => void;
  onDelete: () => void;
  onClose: () => void;
};

export function WorkoutSheet({ person, today, editing, onSave, onDelete, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(editing?.date ?? today);
  const [type, setType] = useState(editing?.type);
  const yesterday = addDays(today, -1);
  const validDate = date >= "2026-01-01" && date <= today;

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet-body">
        <header className="sheet-head">
          <Avatar person={person} size={48} />
          <h2 id="sheet-title" tabIndex={-1} autoFocus>
            {editing ? `Entreno de ${personName(person)}` : `¿Qué entrenó ${personName(person)}?`}
          </h2>
          <button className="icon-button" onClick={onClose} aria-label="Cerrar">
            <X size={22} aria-hidden />
          </button>
        </header>

        <div className="dates" role="group" aria-label="Día del entreno">
          <button aria-pressed={date === today} onClick={() => setDate(today)}>
            Hoy
          </button>
          <button aria-pressed={date === yesterday} onClick={() => setDate(yesterday)}>
            Ayer
          </button>
          <input
            type="date"
            aria-label="Otro día"
            value={date}
            min="2026-01-01"
            max={today}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        {!validDate && <p className="hint">Elegí un día que no sea futuro.</p>}

        <div className="types" role="group" aria-label="Tipo de entrenamiento">
          {TYPES.map((t) => (
            <button
              key={t.id}
              disabled={!validDate}
              aria-pressed={editing ? type === t.id : undefined}
              onClick={() => (editing ? setType(t.id) : onSave(t.id, date))}
            >
              <TypeIcon type={t.id} size={24} />
              {t.name}
            </button>
          ))}
        </div>

        {editing ? (
          <div className="sheet-actions">
            <button className="danger" onClick={onDelete}>
              <Trash2 size={18} aria-hidden /> Eliminar
            </button>
            <button
              className="primary"
              disabled={!validDate || !type}
              onClick={() => type && onSave(type, date)}
            >
              Guardar
            </button>
          </div>
        ) : (
          <p className="hint">Tocá el tipo y queda anotado.</p>
        )}
      </div>
    </dialog>
  );
}
