import { checkMembership, memberRoute } from "@/lib/access";
import { messageGroups, saveStyle, ShareError } from "@/lib/domain/share";
import { preferences } from "@/lib/preferences";
import { updateState } from "@/lib/state";

type Context = { params: Promise<{ group: string; id: string }> };

async function handle(request: Request, context: Context) {
  const { group, id } = await context.params;
  return memberRoute(group, async ({ state, me }) => {
    try {
      if (request.method === "GET") {
        const { language } = await preferences();
        return Response.json(messageGroups(state, group, id, me.id, language), {
          headers: { "Cache-Control": "private, no-store" },
        });
      }
      const style = await request.json().catch(() => null);
      if (!style || typeof style !== "object" || !Object.keys(style).length ||
        Object.entries(style).some(([key, value]) => key === "line" ? typeof value !== "string"
          : !["photo", "list"].includes(key) || typeof value !== "boolean")) {
        return Response.json({ error: "invalid" }, { status: 400 });
      }
      const email = state.people.find(p => p.id === me.id)?.email;
      if (!email) throw new ShareError();
      await updateState(current => {
        checkMembership(current, group, email.toLowerCase(), me.id);
        return saveStyle(current, group, id, me.id, style);
      });
      return Response.json({ ok: true });
    } catch (error) {
      if (!(error instanceof ShareError)) throw error;
      return Response.json({ error: "forbidden" }, { status: 403 });
    }
  });
}

export { handle as GET, handle as PUT };
