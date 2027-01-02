import { after } from "next/server";
import { expireRemovals, removeOrRestore } from "./removal";
import { memberRoute } from "@/lib/access";
import { formOrigin } from "@/lib/login";
import { changePhoto, Forbidden, jpeg, readBytes } from "./photos";

async function update(request: Request) {
  if (!formOrigin(request)) return new Response(null, { status: 403 });
  const params = new URL(request.url).searchParams;
  return memberRoute(params.get("group") ?? "", async ({ me, state, group }) => {
    const email = state.people.find(person => person.id === me.id)?.email?.toLowerCase();
    if (!email || params.get("person") !== me.id) return new Response(null, { status: 403 });
    let bytes = null;
    if (request.method === "PUT") {
      if (request.headers.get("content-type") !== "image/jpeg")
        return new Response(null, { status: 415 });
      const input = await readBytes(request);
      if (!input) return new Response(null, { status: 413 });
      bytes = await jpeg(input);
      if (!bytes) return new Response(null, { status: 400 });
    }
    try {
      if (request.method !== "PUT") {
        const undo = request.method === "PATCH" ? params.get("undo") ?? "" : undefined;
        const removal = await removeOrRestore(email, me.id, group.id, undo);
        if (removal) after(async () => {
          await new Promise(resolve => setTimeout(resolve, Math.max(0, removal.expires - Date.now())));
          await expireRemovals();
        });
        return Response.json({ undo: removal?.key });
      }
      return Response.json({ photo: await changePhoto(email, me.id, bytes, group.id) });
    } catch (error) {
      return new Response(null, { status: error instanceof Forbidden ? 403 : 500 });
    }
  });
}

export { update as PUT, update as DELETE, update as PATCH };
