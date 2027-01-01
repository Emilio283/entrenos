import { unshareWorkout } from "@/lib/domain/workouts";
import { HOME_GROUP } from "@/lib/state";
import { hasAccess, unauthorized } from "@/lib/auth";
import { isType, isWorkoutDate } from "@/lib/data";
import { updateBoard } from "@/lib/board";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  if (!(await hasAccess())) return unauthorized();
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isType(body?.type) || !isWorkoutDate(body?.date)) {
    return Response.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { type, date } = body;
  const workout = await updateBoard(id, (current, exists) =>
    exists
      ? current.map((workout) => (workout.id === id ? { ...workout, type, date } : workout))
      : current,
  );
  return workout
    ? Response.json(workout)
    : Response.json({ error: "Ese entreno ya no existe" }, { status: 404 });
}

export async function DELETE(_request: Request, { params }: Context) {
  if (!(await hasAccess())) return unauthorized();
  const { id } = await params;
  await updateBoard(id, (all) => unshareWorkout(all, id, HOME_GROUP));
  return new Response(null, { status: 204 });
}
