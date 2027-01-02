import { createHash } from "node:crypto";
import { checkMembership, memberRoute } from "@/lib/access";
import { feedSummaries, respond, ResponseError, type Summary } from "@/lib/domain/responses";
import { updateState } from "@/lib/state";
import type { State } from "@/lib/domain/types";

type Context = { params: Promise<{ group: string; id: string }> };

export function handler(action: string) {
  return async (request: Request, context: Context) => {
    const { group, id } = await context.params;
    return memberRoute(group, async ({ state, me }) => {
      const headers = { "Cache-Control": "private, no-store" };
      if (action === "read") {
        const ids = new Set(new URL(request.url).searchParams.getAll("post"));
        if (ids.size) return Response.json(feedSummaries(state, group, me.id, ids), { headers });
      }
      const body = action === "read" ? {} : await request.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) return new Response(null, { status: 400 });
      const email = state.people.find(p => p.id === me.id)!.email!.toLowerCase();
      let result: Summary;
      function apply(current: State) {
        checkMembership(current, group, email, me.id);
        const response = respond(current, group, id, me.id, action, body, new Date().toISOString(),
          text => createHash("sha256").update(text).digest("hex"));
        result = response.view;
        return response.state;
      }
      try {
        if (action === "read") apply(state);
        else await updateState(apply);
        return Response.json(result!, { headers });
      } catch (error) {
        if (error instanceof ResponseError && error.status === 404 && (action === "add" || action === "react"))
          return Response.json({ error: "unavailable" }, { status: 404 });
        if (error instanceof ResponseError) return new Response(null, { status: error.status });
        throw error;
      }
    });
  };
}
