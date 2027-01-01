import { hasAccess, unauthorized } from "@/lib/auth";
import { isPerson, isType, isWorkoutDate, type Workout } from "@/lib/data";
import { listWorkouts, updateWorkouts } from "@/lib/store";

export async function GET() {
  if (!(await hasAccess())) return unauthorized();
  return Response.json(await listWorkouts(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!(await hasAccess())) return unauthorized();
  const body = await request.json().catch(() => null);
  if (
    typeof body?.id !== "string" ||
    !/^[0-9a-f-]{36}$/.test(body.id) ||
    !isPerson(body.person) ||
    !isType(body.type) ||
    !isWorkoutDate(body.date)
  ) {
    return Response.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const workout: Workout = {
    id: body.id,
    person: body.person,
    type: body.type,
    date: body.date,
    createdAt: new Date().toISOString(),
  };
  // The client generates the id, so retrying on a bad connection never creates a duplicate.
  await updateWorkouts((all) => (all.some((w) => w.id === workout.id) ? all : [...all, workout]));
  return Response.json(workout, { status: 201 });
}
