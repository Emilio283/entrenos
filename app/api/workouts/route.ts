import { memberRoute } from "@/lib/access";
import { isType, isWorkoutDate, type LegacyWorkout } from "@/lib/data";
import { boardRows, updateBoard } from "@/lib/board";
import { HOME_GROUP, toWorkout } from "@/lib/state";
import { logWorkout } from "@/lib/domain/workouts";

export async function GET() {
  return memberRoute(HOME_GROUP, async (access) => {
    return Response.json(boardRows(access), { headers: { "Cache-Control": "no-store" } });
  });
}

export async function POST(request: Request) {
  return memberRoute(HOME_GROUP, async (access) => {
    const body = await request.json().catch(() => null);
    if (
      typeof body?.id !== "string" ||
      !/^[0-9a-f-]{36}$/.test(body.id) ||
      typeof body.person !== "string" ||
      !isType(body.type) ||
      !isWorkoutDate(body.date)
    ) {
      return Response.json({ error: "invalid_data" }, { status: 400 });
    }
    const draft: LegacyWorkout = {
      id: body.id,
      person: body.person,
      type: body.type,
      date: body.date,
      createdAt: new Date().toISOString(),
    };
    const workout = await updateBoard(access, draft.id, (all) => logWorkout(all, toWorkout(draft)));
    return workout ? Response.json(workout, { status: 201 })
      : Response.json({ error: "invalid_data" }, { status: 400 });
  });
}
