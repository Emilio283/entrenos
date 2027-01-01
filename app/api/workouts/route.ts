import { hasAccess, unauthorized } from "@/lib/auth";
import { isType, isWorkoutDate, type LegacyWorkout } from "@/lib/data";
import { readBoard, updateBoard } from "@/lib/board";
import { toWorkout } from "@/lib/state";
import { logWorkout } from "@/lib/domain/workouts";

export async function GET() {
  if (!(await hasAccess())) return unauthorized();
  return Response.json((await readBoard()).workouts, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!(await hasAccess())) return unauthorized();
  const body = await request.json().catch(() => null);
  if (
    typeof body?.id !== "string" ||
    !/^[0-9a-f-]{36}$/.test(body.id) ||
    typeof body.person !== "string" ||
    !isType(body.type) ||
    !isWorkoutDate(body.date)
  ) {
    return Response.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const draft: LegacyWorkout = {
    id: body.id,
    person: body.person,
    type: body.type,
    date: body.date,
    createdAt: new Date().toISOString(),
  };
  const workout = await updateBoard(draft.id, (all) => logWorkout(all, toWorkout(draft)));
  return workout ? Response.json(workout, { status: 201 })
    : Response.json({ error: "Datos inválidos" }, { status: 400 });
}
