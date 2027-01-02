import { mutate } from "./mutate";

export async function POST(request: Request, context: { params: Promise<{ group: string }> }) {
  return mutate(request, (await context.params).group, "save");
}
