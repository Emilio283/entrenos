import { findInvitation } from "@/lib/domain/invitations";
import { readState } from "@/lib/state";
import { beginGoogle, verifiedChange } from "@/lib/google";
import { currentAccount } from "@/lib/access";
import { formOrigin, loginError } from "@/lib/login";

export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  try {
    const id = searchParams.get("invite");
    const invite = id ? findInvitation(await readState(), id)?.invite.id : undefined;
    if (id && !invite) return Response.redirect(new URL("/?invite=" + encodeURIComponent(id), origin), 303);
    return Response.redirect(await beginGoogle(origin, searchParams.get("returnTo"), undefined, invite), 303);
  } catch (error) {
    return loginError(origin, error);
  }
}

export async function POST(request: Request) {
  const origin = formOrigin(request);
  const account = await currentAccount();
  if (!origin || !account?.person) return new Response(null, { status: 403 });
  const fields = await request.formData();
  const verified = await verifiedChange.read();
  await verifiedChange.clear();
  if (fields.has("new")) {
    if (!verified || verified.id !== account.person.id || verified.email !== account.email ||
      verified.version !== account.person.version) return new Response(null, { status: 403 });
    return Response.redirect(await beginGoogle(origin, verified.path, {
      id: verified.id, email: verified.email, step: "new",
    }), 303);
  }
  const group = account.state.groups.find(g => !g.deleted && g.id === fields.get("group") &&
    g.people.some(m => m.id === account.person?.id && !m.left));
  if (!group) return new Response(null, { status: 403 });
  return Response.redirect(await beginGoogle(origin, "/g/" + group.id + "/personas/" + account.person.id, {
    id: account.person.id, email: account.email, step: "current",
  }), 303);
}
