import type { Workout } from "@/lib/domain/types";
import { leaveWorkout, logWorkout } from "@/lib/domain/workouts";

export function personalType(list: Workout[], old: Workout, by: string, type: string, id: string) {
  if (old.people.length === 1) return list.map(w => w === old ? { ...w, type } : w);
  return logWorkout(leaveWorkout(list, old.id, by), {
    ...old, id, type, createdBy: by, people: [by],
    photos: old.photos.filter(p => p.by === by), notes: old.notes.filter(n => n.by === by),
  });
}
