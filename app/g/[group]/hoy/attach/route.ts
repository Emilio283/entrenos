import { currentAccount, withRouteAccount } from "@/lib/access";
import { mutate } from "@/app/api/groups/[group]/workouts/mutate";

export async function POST(request: Request, { params }: { params: Promise<{ group: string }> }) {
  return withRouteAccount(() => attach(request, params));
}

async function attach(request: Request, params: Promise<{ group: string }>) {
  const account = await currentAccount();
  const query = new URL(request.url).searchParams;
  if (!account) return Response.json({ error: "signed_out" }, { status: 401 });
  if (!account.person || query.get("person") !== account.person.id) {
    return Response.json({ error: "account_changed" }, { status: 403 });
  }
  const post = query.get("post");
  if (!post) return Response.json({ error: "invalid" }, { status: 400 });
  return mutate(request, (await params).group, "join", post);
}
