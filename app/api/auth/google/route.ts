import { findInvitation } from "@/lib/domain/invitations";
import { readState } from "@/lib/state";
import { beginGoogle } from "@/lib/google";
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
  return Response.redirect(await beginGoogle(origin, "/", {
    id: account.person.id, email: account.email, step: "current",
  }), 303);
}
