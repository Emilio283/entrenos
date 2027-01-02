import { memberRoute } from "@/lib/access";
import { formOrigin } from "@/lib/login";
import { changePhoto, Forbidden, jpeg, portraitKey, portraitUndo, readBytes } from "./photos";

async function update(request: Request) {
  if (!formOrigin(request)) return new Response(null, { status: 403 });
  const params = new URL(request.url).searchParams;
  return memberRoute(params.get("group") ?? "", async ({ me, state, group }) => {
    const email = state.people.find(person => person.id === me.id)?.email?.toLowerCase();
    if (!email || params.get("person") !== me.id) return new Response(null, { status: 403 });
    const onlyEmpty = request.headers.get("if-none-match") === "*";
    let bytes = null;
    if (request.method === "PUT") {
      if (request.headers.get("content-type") !== "image/jpeg")
        return new Response(null, { status: 415 });
      const input = await readBytes(request);
      if (!input) return new Response(null, { status: 413 });
      const restore = onlyEmpty && await portraitUndo.read() === portraitKey(me.id, input);
      bytes = await jpeg(input, false, restore);
      if (!bytes) return new Response(null, { status: 400 });
    }
    try {
      const photo = await changePhoto(email, me.id, bytes, group.id, false, onlyEmpty);
      if (onlyEmpty && photo) await portraitUndo.clear();
      return Response.json({ photo });
    } catch (error) {
      return new Response(null, { status: error instanceof Forbidden ? 403 : 500 });
    }
  });
}

export { update as PUT, update as DELETE };
