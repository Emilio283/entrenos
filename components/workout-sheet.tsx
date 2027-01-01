"use client";

import type { Member, WorkoutType } from "@/lib/domain/types";
import { Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { addDays, TYPES, type BoardWorkout as Workout } from "@/lib/data";
import { useText } from "./language";
import { Avatar } from "./avatar";
import { TypeIcon } from "./type-icon";

type Props = {
  person: Member;
  today: string;
  editing?: Workout;
  onSave: (type: WorkoutType, date: string) => void;
  onDelete: () => void;
  onClose: () => void;
};

export function WorkoutSheet({ person, today, editing, onSave, onDelete, onClose }: Props) {
  const { t } = useText();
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
            {editing ? t.workout(person.name) : t.question(person.name)}
          </h2>
          <button className="icon-button" onClick={onClose} aria-label={t.close}>
            <X size={22} aria-hidden />
          </button>
        </header>

        <div className="dates" role="group" aria-label={t.date}>
          <button aria-pressed={date === today} onClick={() => setDate(today)}>
            {t.today}
          </button>
          <button aria-pressed={date === yesterday} onClick={() => setDate(yesterday)}>
            {t.yesterday}
          </button>
          <input
            type="date"
            aria-label={t.otherDate}
            value={date}
            min="2026-01-01"
            max={today}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        {!validDate && <p className="hint">{t.invalidDate}</p>}

        <div className="types" role="group" aria-label={t.workoutType}>
          {TYPES.map((kind) => (
            <button
              key={kind}
              disabled={!validDate}
              aria-pressed={editing ? type === kind : undefined}
              onClick={() => (editing ? setType(kind) : onSave(kind, date))}
            >
              <TypeIcon type={kind} size={24} />
              {t.types[kind]}
            </button>
          ))}
        </div>

        {editing && (
          <div className="sheet-actions">
            <button className="danger" aria-label={t.delete} onClick={onDelete}>
              <Trash2 size={18} aria-hidden />
            </button>
            <button
              className="primary"
              disabled={!validDate || !type}
              onClick={() => type && onSave(type, date)}
            >
              {t.save}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
