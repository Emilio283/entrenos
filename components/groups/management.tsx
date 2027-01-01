import { currentAccount, requireAdmin, requireMember } from "@/lib/access";
import { administers, canCreate } from "@/lib/domain/groups";
import { HOME_GROUP } from "@/lib/state";
import { groupsOf, membersOf } from "@/lib/domain/visibility";
import { typesIn } from "@/lib/domain/group-types";
import { Admin } from "./admin";

export async function Management({ id, view = false }: { id: string; view?: boolean }) {
  const access = view ? await requireMember(id) : await requireAdmin(id);
  const { state, group } = access;
  const account = "email" in access ? access.email : (await currentAccount())?.email;
  const email = account && administers(state, group, account, id === HOME_GROUP && canCreate(account, process.env.GROUP_CREATORS))
    ? account : undefined;
  const people = membersOf(state, id).map(member => {
    const address = email ? state.people.find(person => person.id === member.id)?.email ?? null : null;
    const self = "me" in access ? member.id === access.me.id : address?.toLowerCase() === email;
    const admin = group.admins.includes(member.id) || (!group.admins.length && self && !!email);
    return { ...member, joined: self || member.joined, email: address, admin, self };
  }).sort((a, b) => Number(b.self) - Number(a.self));
  const types = !email ? undefined : typesIn(state, group).filter(type => type.own);
  const names = email ? groupsOf(state, email).map(item => item.name) : [];
  return <Admin id={id} name={group.name} people={people} types={types} names={names} />;
}
