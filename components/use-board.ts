import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardWorkout as Workout } from "@/lib/data";
import { localToday } from "./board-dates";
import { useText } from "./language";

type Toast = { key: number; text: string; undo?: () => void };

export async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 || res.status === 403) window.location.reload();
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status}`);
}

export function useBoard(initialWorkouts: Workout[], initialToday: string) {
  const { t } = useText();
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
    if (res?.status === 401 || res?.status === 403) return window.location.reload();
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
      setToast({ key: version.current, text: t.saveFailed });
    } finally {
      pending.current--;
    }
  }

  const without = (id: string) => (all: Workout[]) => all.filter((workout) => workout.id !== id);
  const withWorkout = (workout: Workout) => (all: Workout[]) => [...without(workout.id)(all), workout];

  return { workouts, today, setToday, toast, commit, without, withWorkout };
}
