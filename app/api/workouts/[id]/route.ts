import { hasAccess, unauthorized } from "@/lib/auth";
import { isType, isWorkoutDate } from "@/lib/data";
import { updateWorkouts } from "@/lib/store";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  if (!(await hasAccess())) return unauthorized();
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isType(body?.type) || !isWorkoutDate(body?.date)) {
    return Response.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { type, date } = body;
  const all = await updateWorkouts((current) =>
    current.some((w) => w.id === id)
      ? current.map((w) => (w.id === id ? { ...w, type, date } : w))
      : current,
  );
  const workout = all.find((w) => w.id === id);
  return workout
    ? Response.json(workout)
    : Response.json({ error: "Ese entreno ya no existe" }, { status: 404 });
}

export async function DELETE(_request: Request, { params }: Context) {
  if (!(await hasAccess())) return unauthorized();
  const { id } = await params;
  await updateWorkouts((all) => (all.some((w) => w.id === id) ? all.filter((w) => w.id !== id) : all));
  return new Response(null, { status: 204 });
}
