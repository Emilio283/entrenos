"use client";

import { typeName } from "@/lib/domain/group-types";
import type { Member, WorkoutType } from "@/lib/domain/types";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { byRecent, type BoardWorkout as Workout } from "@/lib/data";
import { dayLabel, localToday } from "./board-dates";
import { SignOut } from "./entry/sign-out";
import { useText } from "./language";
import { Standings } from "./standings";
import { send, useBoard } from "./use-board";
import { Avatar } from "./avatar";
import { TypeIcon } from "./type-icon";
import { WorkoutSheet } from "./workout-sheet";

const HISTORY_PAGE = 20;

type Sheet = { person: string; editing?: Workout };

export function Board({
  people,
  initialWorkouts,
  initialToday,
}: {
  people: Member[];
  initialWorkouts: Workout[];
  initialToday: string;
}) {
  const { t, locale } = useText();
  const member = (id: string) => people.find((person) => person.id === id)!;
  const { workouts, today, setToday, toast, commit, without, withWorkout } =
    useBoard(initialWorkouts, initialToday);
  const [year, setYear] = useState(initialToday.slice(0, 4));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [visible, setVisible] = useState(HISTORY_PAGE);

  function add(workout: Workout, text: string) {
    setYear(workout.date.slice(0, 4));
    return commit(
      withWorkout(workout),
      without(workout.id),
      () => send("/api/workouts", "POST", { ...workout, person: workout.people[0] }),
      { text, undo: () => remove(workout) },
    );
  }

  function remove(workout: Workout) {
    return commit(
      without(workout.id),
      withWorkout(workout),
      () => send(`/api/workouts/${workout.id}`, "DELETE"),
      {
        text: t.removed(typeName(workout.type, [], t.types), member(workout.people[0]).name),
        undo: () => add(workout, t.restored),
      },
    );
  }

  function edit(before: Workout, type: WorkoutType, date: string) {
    const after = { ...before, type, date };
    return commit(
      withWorkout(after),
      withWorkout(before),
      () => send(`/api/workouts/${before.id}`, "PATCH", { type, date }),
      { text: t.updated },
    );
  }

  function save(type: WorkoutType, date: string) {
    if (!sheet) return;
    setSheet(null);
    if (sheet.editing) return void edit(sheet.editing, type, date);
    void add(
      { id: crypto.randomUUID(), people: [sheet.person], type, date, createdAt: new Date().toISOString() },
      t.added(typeName(type, [], t.types), member(sheet.person).name),
    );
  }

  function openSheet(next: Sheet) {
    setToday(localToday());
    setSheet(next);
  }

  const loggedYears = workouts.map((workout) => workout.date.slice(0, 4));
  const years = [...new Set([today.slice(0, 4), year, ...loggedYears])]
    .sort()
    .reverse();
  const current = workouts.filter((workout) => workout.date.startsWith(year)).sort(byRecent);
  const days = new Map<string, Workout[]>();
  for (const workout of current.slice(0, visible)) {
    days.set(workout.date, [...(days.get(workout.date) ?? []), workout]);
  }

  return (
    <main className="page">
      <header className="hero">
        <div className="hero-top">
          <h1>{t.brand}</h1>
          <SignOut />
          {years.length > 1 ? (
            <select aria-label={t.year} value={year} onChange={(e) => setYear(e.target.value)}>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          ) : (
            <span className="year">{year}</span>
          )}
        </div>
        <p className="hero-total">
          <strong>{current.length.toLocaleString(locale)}</strong>
          <span>{t.tally(current.length, people.length)}</span>
        </p>
      </header>

      <Standings people={people} current={current} today={today} openSheet={openSheet} />

      <section className="history" aria-labelledby="history-title">
        <h2 id="history-title">{t.history}</h2>
        {current.length === 0 && (
          <p className="empty">{t.noWorkouts(year)}</p>
        )}
        {[...days].map(([date, items]) => (
          <div key={date} className="day">
            <h3>{dayLabel(date, today, t, locale)}</h3>
            <ul>
              {items.map((workout) => (
                <li key={workout.id}>
                  <button onClick={() => openSheet({ person: workout.people[0], editing: workout })}>
                    <Avatar person={member(workout.people[0])} size={36} />
                    <span className="name">
                      {workout.people.map((id) => member(id).name).join(" + ")}
                    </span>
                    <span className="kind">
                      <TypeIcon type={workout.type} size={18} />
                      {typeName(workout.type, [], t.types)}
                    </span>
                    <Pencil className="edit" aria-hidden size={18} />
                    <span className="sr-only">{t.edit}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {current.length > visible && (
          <button className="more" onClick={() => setVisible((v) => v + HISTORY_PAGE)}>
            {t.more}
          </button>
        )}
      </section>

      {sheet && (
        <WorkoutSheet
          key={sheet.editing?.id ?? sheet.person}
          person={member(sheet.person)}
          editing={sheet.editing}
          today={today}
          onSave={save}
          onDelete={() => {
            setSheet(null);
            if (sheet.editing) void remove(sheet.editing);
          }}
          onClose={() => setSheet(null)}
        />
      )}

      <div className="toast-region" role="status">
        {toast && (
          <div className="toast" key={toast.key}>
            {toast.text}
            {toast.undo && <button onClick={toast.undo}>{t.undo}</button>}
          </div>
        )}
      </div>
    </main>
  );
}
