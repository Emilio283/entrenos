import { checkMembership, memberRoute } from "@/lib/access";
import { respond, ResponseError, type Summary } from "@/lib/domain/responses";
import { updateState } from "@/lib/state";
import type { State } from "@/lib/domain/types";

type Context = { params: Promise<{ group: string; id: string }> };

export function handler(action: string) {
  return async (request: Request, context: Context) => {
    const { group, id } = await context.params;
    return memberRoute(group, async ({ state, me }) => {
      const body = action === "read" ? {} : await request.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) return new Response(null, { status: 400 });
      const email = state.people.find(p => p.id === me.id)!.email!.toLowerCase();
      const newId = crypto.randomUUID();
      let result: Summary;
      function apply(current: State) {
        checkMembership(current, group, email, me.id);
        const response = respond(current, group, id, me.id, action, body, new Date().toISOString(), newId);
        result = response.view;
        return response.state;
      }
      try {
        if (action === "read") apply(state);
        else await updateState(apply);
        return Response.json(result!, { headers: { "Cache-Control": "private, no-store" } });
      } catch (error) {
        if (error instanceof ResponseError) return new Response(null, { status: error.status });
        throw error;
      }
    });
  };
}
