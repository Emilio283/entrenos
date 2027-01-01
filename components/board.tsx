"use client";

import type { Member, WorkoutType } from "@/lib/domain/types";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  addDays,
  byRecent,
  TYPES,
  typeName,
  type BoardWorkout as Workout,
} from "@/lib/data";
import { Avatar } from "./avatar";
import { TypeIcon } from "./type-icon";
import { WorkoutSheet } from "./workout-sheet";

const HISTORY_PAGE = 20;

type Sheet = { person: string; editing?: Workout };
type Toast = { key: number; text: string; undo?: () => void };

function localToday() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayLabel(date: string, today: string) {
  if (date === today) return "Hoy";
  if (date === addDays(today, -1)) return "Ayer";
  const text = new Intl.DateTimeFormat("es-UY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
  return text[0].toUpperCase() + text.slice(1);
}

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) window.location.reload();
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status}`);
}

function Standings({ people, current, today, openSheet }: {
  people: Member[];
  current: Workout[];
  today: string;
  openSheet: (sheet: Sheet) => void;
}) {
  const ranking = people.map((person) => {
    const own = current.filter((workout) => workout.people.includes(person.id));
    return { ...person, count: own.length, last: own[0] };
  }).sort((a, b) => b.count - a.count);
  const top = ranking[0]?.count ?? 0;

  const count = (type: WorkoutType, person?: string) =>
    current.filter(
      (workout) => workout.type === type && (!person || workout.people.includes(person)),
    ).length;
  const maxCell = Math.max(
    1,
    ...TYPES.flatMap((type) => people.map((person) => count(type.id, person.id))),
  );

  return (
    <>
      <section className="ranking" aria-labelledby="ranking-title">
        <h2 id="ranking-title">Cómo vamos</h2>
        <ol>
          {ranking.map((person) => (
            <li key={person.id} className={top > 0 && person.count === top ? "leader" : undefined}>
              <Avatar person={person} size={64} />
              <div className="who">
                <span className="name">{person.name}</span>
                <span className="last">
                  {person.last
                    ? `${typeName(person.last.type)}, ${dayLabel(person.last.date, today).toLowerCase()}`
                    : "Todavía no arrancó"}
                </span>
                <span className="bar" aria-hidden>
                  <span style={{ width: `${top ? (person.count / top) * 100 : 0}%` }} />
                </span>
              </div>
              <span className="count" key={person.count}>
                {person.count}
              </span>
              <button
                className="add"
                aria-label={`Sumar entreno a ${person.name}`}
                onClick={() => openSheet({ person: person.id })}
              >
                <Plus size={26} strokeWidth={2.5} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="by-type" aria-labelledby="types-title">
        <h2 id="types-title">Por tipo</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Tipo</span>
              </th>
              {people.map((person) => (
                <th scope="col" key={person.id}>
                  <Avatar person={person} size={32} />
                  {person.name}
                </th>
              ))}
              <th scope="col" className="total">
                <Avatar person={{ name: "Total", photo: "/fotos/grupo.jpg" }} size={32} />
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {TYPES.map((type) => (
              <tr key={type.id}>
                <th scope="row">
                  <span>
                    <TypeIcon type={type.id} size={18} />
                    {type.name}
                  </span>
                </th>
                {people.map((person) => {
                  const n = count(type.id, person.id);
                  return (
                    <td key={person.id}>
                      <span
                        className={n ? "cell" : "cell zero"}
                        style={
                          n
                            ? ({ "--heat": `${20 + (n / maxCell) * 65}%` } as React.CSSProperties)
                            : undefined
                        }
                      >
                        {n}
                      </span>
                    </td>
                  );
                })}
                <td className="total">{count(type.id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

    </>
  );
}

function useBoard(initialWorkouts: Workout[], initialToday: string) {
  const [workouts, setWorkouts] = useState(initialWorkouts);
  const [today, setToday] = useState(initialToday);
  const [toast, setToast] = useState<Toast | null>(null);
  const pending = useRef(0);
  const version = useRef(0);

  const refresh = useCallback(async () => {
    setToday(localToday());
    if (pending.current > 0) return;
    const startedAt = version.current;
    const res = await fetch("/api/workouts").catch(() => null);
    if (res?.status === 401) return window.location.reload();
    if (!res?.ok) return;
    const fresh: Workout[] = await res.json();
    if (startedAt === version.current) setWorkouts(fresh);
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function commit(
    apply: (all: Workout[]) => Workout[],
    revert: (all: Workout[]) => Workout[],
    request: () => Promise<void>,
    done: Omit<Toast, "key">,
  ) {
    version.current++;
    pending.current++;
    setWorkouts(apply);
    setToast({ ...done, key: version.current });
    try {
      await request();
    } catch {
      version.current++;
      setWorkouts(revert);
      setToast({ key: version.current, text: "No se pudo guardar. Revisá la conexión y probá de nuevo." });
    } finally {
      pending.current--;
    }
  }

  const without = (id: string) => (all: Workout[]) => all.filter((workout) => workout.id !== id);
  const withWorkout = (workout: Workout) => (all: Workout[]) => [...without(workout.id)(all), workout];

  return { workouts, today, setToday, toast, commit, without, withWorkout };
}

export function Board({
  people,
  initialWorkouts,
  initialToday,
}: {
  people: Member[];
  initialWorkouts: Workout[];
  initialToday: string;
}) {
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
        text: `Se borró ${typeName(workout.type)} de ${member(workout.people[0]).name}`,
        undo: () => add(workout, "Entreno recuperado"),
      },
    );
  }

  function edit(before: Workout, type: WorkoutType, date: string) {
    const after = { ...before, type, date };
    return commit(
      withWorkout(after),
      withWorkout(before),
      () => send(`/api/workouts/${before.id}`, "PATCH", { type, date }),
      { text: "Entreno actualizado" },
    );
  }

  function save(type: WorkoutType, date: string) {
    if (!sheet) return;
    setSheet(null);
    if (sheet.editing) return void edit(sheet.editing, type, date);
    void add(
      { id: crypto.randomUUID(), people: [sheet.person], type, date, createdAt: new Date().toISOString() },
      `${typeName(type)} sumado a ${member(sheet.person).name}`,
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
          <h1>Entrenos</h1>
          {years.length > 1 ? (
            <select aria-label="Año" value={year} onChange={(e) => setYear(e.target.value)}>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          ) : (
            <span className="year">{year}</span>
          )}
        </div>
        <p className="hero-total">
          <strong>{current.length}</strong>
          <span>
            {current.length === 1 ? "entreno" : "entrenos"} entre los{" "}
            {people.length === 4 ? "cuatro" : people.length}
          </span>
        </p>
      </header>

      <Standings people={people} current={current} today={today} openSheet={openSheet} />

      <section className="history" aria-labelledby="history-title">
        <h2 id="history-title">Historial</h2>
        {current.length === 0 && (
          <p className="empty">Todavía no hay entrenos en {year}. Tocá el + de alguien para anotar el primero.</p>
        )}
        {[...days].map(([date, items]) => (
          <div key={date} className="day">
            <h3>{dayLabel(date, today)}</h3>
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
                      {typeName(workout.type)}
                    </span>
                    <span className="edit">Editar</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {current.length > visible && (
          <button className="more" onClick={() => setVisible((v) => v + HISTORY_PAGE)}>
            Ver más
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
            {toast.undo && <button onClick={toast.undo}>Deshacer</button>}
          </div>
        )}
      </div>
    </main>
  );
}
