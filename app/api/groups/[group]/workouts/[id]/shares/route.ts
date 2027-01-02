import { checkMembership, memberRoute } from "@/lib/access";
import { toggleShare } from "./toggle";
import { destinations, postGroup, ShareError } from "@/lib/domain/share";
import { syncResponses } from "@/lib/domain/responses";
import { updateState } from "@/lib/state";

type Context = { params: Promise<{ group: string; id: string }> };

async function handle(request: Request, context: Context) {
  const { group, id } = await context.params;
  return memberRoute(group, async ({ state, me }) => {
    let source = group;
    try {
      if (request.method === "PUT") {
        const body = await request.json().catch(() => null);
        if (typeof body?.target !== "string" || typeof body.on !== "boolean") {
          return Response.json({ error: "invalid" }, { status: 400 });
        }
        const email = state.people.find(p => p.id === me.id)?.email;
        if (!email) throw new ShareError();
        state = await updateState(current => {
          checkMembership(current, group, email.toLowerCase(), me.id);
          const next = toggleShare(current, group, id, me.id, body.target, body.on);
          return syncResponses(current, next, me.id, new Date().toISOString());
        });
        if (body.on && body.target === body.origin) source = body.target;
        if (!body.on && body.target === group) {
          source = postGroup(state, email, id) ?? group;
        }
      }
      return Response.json({ source, rows: destinations(state, source, id, me.id) });
    } catch (error) {
      if (!(error instanceof ShareError)) throw error;
      return Response.json({ error: "forbidden" }, { status: 403 });
    }
  });
}

export { handle as GET, handle as PUT };
