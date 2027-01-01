import { unshareWorkout } from "@/lib/domain/workouts";
import { HOME_GROUP } from "@/lib/state";
import { memberRoute } from "@/lib/access";
import { isType, isWorkoutDate } from "@/lib/data";
import { updateBoard } from "@/lib/board";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  return memberRoute(HOME_GROUP, async (access) => {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!isType(body?.type) || !isWorkoutDate(body?.date)) {
      return Response.json({ error: "invalid_data" }, { status: 400 });
    }
    const { type, date } = body;
    const workout = await updateBoard(access, id, (current, exists) =>
      exists
        ? current.map((workout) => (workout.id === id ? { ...workout, type, date } : workout))
        : current,
    );
    return workout
      ? Response.json(workout)
      : Response.json({ error: "not_found" }, { status: 404 });
  });
}

export async function DELETE(_request: Request, { params }: Context) {
  return memberRoute(HOME_GROUP, async (access) => {
    const { id } = await params;
    await updateBoard(access, id, (all) => unshareWorkout(all, id, HOME_GROUP));
    return new Response(null, { status: 204 });
  });
}
