import { mutate } from "../mutate";

type Context = { params: Promise<{ group: string; id: string }> };

export async function POST(request: Request, context: Context) {
  const { group, id } = await context.params;
  const query = new URL(request.url).searchParams;
  for (const action of ["join", "leave", "rejoin"] as const) {
    if (query.has(action)) return mutate(request, group, action, id);
  }
  return Response.json({ error: "invalid" }, { status: 400 });
}

export async function PATCH(request: Request, context: Context) {
  const { group, id } = await context.params;
  return mutate(request, group, "edit", id);
}

export async function DELETE(request: Request, context: Context) {
  const { group, id } = await context.params;
  return mutate(request, group, "remove", id);
}
