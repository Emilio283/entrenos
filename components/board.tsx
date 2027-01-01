"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  addDays,
  byRecent,
  PEOPLE,
  personName,
  TYPES,
  typeName,
  type PersonId,
  type TypeId,
  type Workout,
} from "@/lib/data";
import { Avatar } from "./avatar";
import { TypeIcon } from "./type-icon";
import { WorkoutSheet } from "./workout-sheet";

const HISTORY_PAGE = 20;

type Sheet = { person: PersonId; editing?: Workout };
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
  // The PIN changed: reload to ask for the new one.
  if (res.status === 401) window.location.reload();
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status}`);
}

export function Board({
  initialWorkouts,
  initialToday,
}: {
  initialWorkouts: Workout[];
  initialToday: string;
}) {
  const [workouts, setWorkouts] = useState(initialWorkouts);
  const [today, setToday] = useState(initialToday);
  const [year, setYear] = useState(initialToday.slice(0, 4));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [visible, setVisible] = useState(HISTORY_PAGE);
  const pending = useRef(0);
  // Every local change bumps the version: a read that started earlier is discarded.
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

  // Coming back to the app fetches the workouts logged by others.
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

  /** Shows the change instantly; if it can't be saved, reverts it and tells the user. */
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

  const without = (id: string) => (all: Workout[]) => all.filter((w) => w.id !== id);
  const withWorkout = (workout: Workout) => (all: Workout[]) => [...without(workout.id)(all), workout];

  function add(workout: Workout, text: string) {
    setYear(workout.date.slice(0, 4));
    return commit(
      withWorkout(workout),
      without(workout.id),
      () => send("/api/workouts", "POST", workout),
      { text, undo: () => remove(workout) },
    );
  }

  function remove(workout: Workout) {
    return commit(
      without(workout.id),
      withWorkout(workout),
      () => send(`/api/workouts/${workout.id}`, "DELETE"),
      {
        text: `Se borró ${typeName(workout.type)} de ${personName(workout.person)}`,
        undo: () => add(workout, "Entreno recuperado"),
      },
    );
  }

  function edit(before: Workout, type: TypeId, date: string) {
    const after = { ...before, type, date };
    return commit(
      withWorkout(after),
      withWorkout(before),
      () => send(`/api/workouts/${before.id}`, "PATCH", { type, date }),
      { text: "Entreno actualizado" },
    );
  }

  function save(type: TypeId, date: string) {
    if (!sheet) return;
    setSheet(null);
    if (sheet.editing) return void edit(sheet.editing, type, date);
    void add(
      { id: crypto.randomUUID(), person: sheet.person, type, date, createdAt: new Date().toISOString() },
      `${typeName(type)} sumado a ${personName(sheet.person)}`,
    );
  }

  function openSheet(next: Sheet) {
    setToday(localToday());
    setSheet(next);
  }

  const years = [...new Set([today.slice(0, 4), year, ...workouts.map((w) => w.date.slice(0, 4))])]
    .sort()
    .reverse();
  const current = workouts.filter((w) => w.date.startsWith(year)).sort(byRecent);
  const ranking = PEOPLE.map((p) => {
    const own = current.filter((w) => w.person === p.id);
    return { ...p, count: own.length, last: own[0] };
  }).sort((a, b) => b.count - a.count);
  const top = ranking[0].count;

  const count = (type: TypeId, person?: PersonId) =>
    current.filter((w) => w.type === type && (!person || w.person === person)).length;
  const maxCell = Math.max(1, ...TYPES.flatMap((t) => PEOPLE.map((p) => count(t.id, p.id))));

  const days = new Map<string, Workout[]>();
  for (const w of current.slice(0, visible)) days.set(w.date, [...(days.get(w.date) ?? []), w]);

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
          <span>{current.length === 1 ? "entreno" : "entrenos"} entre los cuatro</span>
        </p>
      </header>

      <section className="ranking" aria-labelledby="ranking-title">
        <h2 id="ranking-title">Cómo vamos</h2>
        <ol>
          {ranking.map((p) => (
            <li key={p.id} className={top > 0 && p.count === top ? "leader" : undefined}>
              <Avatar person={p.id} size={64} />
              <div className="who">
                <span className="name">{p.name}</span>
                <span className="last">
                  {p.last
                    ? `${typeName(p.last.type)}, ${dayLabel(p.last.date, today).toLowerCase()}`
                    : "Todavía no arrancó"}
                </span>
                <span className="bar" aria-hidden>
                  <span style={{ width: `${top ? (p.count / top) * 100 : 0}%` }} />
                </span>
              </div>
              <span className="count" key={p.count}>
                {p.count}
              </span>
              <button
                className="add"
                aria-label={`Sumar entreno a ${p.name}`}
                onClick={() => openSheet({ person: p.id })}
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
              {PEOPLE.map((p) => (
                <th scope="col" key={p.id}>
                  <Avatar person={p.id} size={32} />
                  {p.name}
                </th>
              ))}
              <th scope="col" className="total">
                <Avatar person="grupo" size={32} />
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {TYPES.map((t) => (
              <tr key={t.id}>
                <th scope="row">
                  <span>
                    <TypeIcon type={t.id} size={18} />
                    {t.name}
                  </span>
                </th>
                {PEOPLE.map((p) => {
                  const n = count(t.id, p.id);
                  return (
                    <td key={p.id}>
                      <span
                        className={n ? "cell" : "cell zero"}
                        style={n ? { "--heat": `${20 + (n / maxCell) * 65}%` } as React.CSSProperties : undefined}
                      >
                        {n}
                      </span>
                    </td>
                  );
                })}
                <td className="total">{count(t.id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="history" aria-labelledby="history-title">
        <h2 id="history-title">Historial</h2>
        {current.length === 0 && (
          <p className="empty">Todavía no hay entrenos en {year}. Tocá el + de alguien para anotar el primero.</p>
        )}
        {[...days].map(([date, items]) => (
          <div key={date} className="day">
            <h3>{dayLabel(date, today)}</h3>
            <ul>
              {items.map((w) => (
                <li key={w.id}>
                  <button onClick={() => openSheet({ person: w.person, editing: w })}>
                    <Avatar person={w.person} size={36} />
                    <span className="name">{personName(w.person)}</span>
                    <span className="kind">
                      <TypeIcon type={w.type} size={18} />
                      {typeName(w.type)}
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
          person={sheet.person}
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
