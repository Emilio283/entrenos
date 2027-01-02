import { PhoneHeader } from "@/components/groups/home-header";
import home from "@/components/groups/home.module.css";
import { viewerOf } from "@/components/people/viewer";
import { AddPeople } from "@/components/groups/wizard";
import { currentAccount, requireAdmin } from "@/lib/access";
import { groupPicture } from "@/lib/domain/group-types";
import { invitesLeft } from "@/lib/domain/groups";
import { membersOf, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";

export default async function AddPeoplePage({ params }: PageProps<"/g/[group]/agregar">) {
  const { state, group, email } = await requireAdmin((await params).group);
  const account = (await currentAccount())!;
  const addresses = new Map(state.people.map(person => [person.id, person.email?.toLowerCase()]));
  const members = membersOf(state, group.id);
  const missing = members.filter(member => !addresses.get(member.id));
  const workouts = missing.length ? workoutsIn(state, group.id) : [];
  return <main className={home.home}>
    <PhoneHeader viewer={await viewerOf(account)} />
    <AddPeople id={group.id} name={group.name} photo={groupPicture(group)} left={invitesLeft(state, email)}
      emails={[...members.flatMap(member => addresses.get(member.id) ?? []), ...(group.invitations ?? []).map(invitation => invitation.email)]}
      missing={missing.map(({ id, name, photo }) => ({ id, name, photo, count: countFor(workouts, id) }))} />
  </main>;
}
