import { bootstrapAdmin, currentAccount, homeAwaitingLink } from "@/lib/access";
import { addPeople, administers, canCreate, createGroup, GroupError } from "@/lib/domain/groups";
import { groupsOf, membersOf } from "@/lib/domain/visibility";
import { write } from "./[group]/people/write";

export async function GET() {
  const account = await currentAccount();
  if (!account) return Response.json({ error: "signed_out" }, { status: 401 });
  const { state, email } = account;
  const groups = groupsOf(state, email);
  if (!groups.length) return Response.json({ error: "forbidden" }, { status: 403 });
  const creator = canCreate(email, process.env.GROUP_CREATORS);
  return Response.json({
    creator,
    groups: groups.map(group => ({
      id: group.id, name: group.name, members: membersOf(state, group.id),
      admin: administers(state, group, email, bootstrapAdmin(group.id, email)),
    })),
  });
}

export function POST(request: Request) {
  const create = crypto.randomUUID();
  const person = crypto.randomUUID();
  return write(request, (state, email, fields) => {
    if (homeAwaitingLink(state, email)) throw new GroupError("forbidden", 403);
    const next = createGroup(state, email, fields.name, create, person);
    return fields.emails ? addPeople(next, next.groups.at(-1)!, email, fields.emails, person) : next;
  }, { create });
}
