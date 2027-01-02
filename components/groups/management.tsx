import { canUndoEmail } from "@/lib/domain/people";
import { after } from "next/server";
import { updateState } from "@/lib/state";
import { bootstrapAdmin, creation, currentAccount, requireAdmin, requireMember } from "@/lib/access";
import { administers, enter, hasEntered, pending } from "@/lib/domain/groups";
import { countFor } from "@/lib/domain/workouts";
import { groupsOf, membersOf, workoutsIn } from "@/lib/domain/visibility";
import { typesIn } from "@/lib/domain/group-types";
import type { Row } from "./person-menu";
import { Admin } from "./admin";

export async function Management({ id, view = false, leave, edit, link }: {
  id: string; leave?: boolean; view?: boolean; edit?: string; link?: boolean;
}) {
  const access = view ? await requireMember(id) : await requireAdmin(id);
  const { state, group } = access;
  const account = "email" in access ? access.email : (await currentAccount())?.email;
  if (account && "me" in access && pending(access.me)) after(() => updateState(current => enter(current, id, account)));
  const email = account && administers(state, group, account, bootstrapAdmin(id, account))
    ? account : undefined;
  const members = membersOf(state, id);
  const workouts = email && members.some(m => !state.people.find(p => p.id === m.id)?.email) ? workoutsIn(state, id) : [];
  const people: Row[] = members.map(member => {
    const profile = email ? state.people.find(person => person.id === member.id) : undefined;
    const address = profile?.email ?? null;
    const c = profile?.correction;
    const undo = c?.group === id && canUndoEmail(c.at) ? c.id : undefined;
    const self = "me" in access ? member.id === access.me.id : address?.toLowerCase() === email;
    const admin = group.admins.includes(member.id) || (!group.admins.length && self && !!email);
    const count = email && !address ? countFor(workouts, member.id) : undefined;
    return { ...member, count, undo, joined: self || hasEntered(state, group, member.id), email: address, admin, self,
      fixed: !!group.creator && !!address };
  }).sort((a, b) => Number(b.self) - Number(a.self));
  if (email) {
    for (const invite of group.invitations ?? []) {
      const person = state.people.find(p => p.id === invite.person);
      if (!person || person.email?.toLowerCase() !== invite.email) continue;
      people.push({ id: person.id, invitation: invite.id, name: invite.name, photo: null,
        email: invite.email, joined: false, admin: false, self: false });
    }
  }
  const types = !email ? undefined : typesIn(state, group).filter(type => type.own);
  const names = email ? groupsOf(state, email).map(item => item.name) : [];
  const self = people.find(member => member.self);
  const viewer = self && state.people.find(person => person.id === self.id);
  return <Admin link={link} leave={leave} edit={edit} creation={view && account ? creation(state, account) : undefined} id={id} name={group.name} people={people} types={types} names={names}
    line={viewer?.messages[id]?.line} muted={viewer?.muted?.includes(id)} />;
}
