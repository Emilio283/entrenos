import { PhoneHeader, HomeHeader } from "@/components/groups/home-header";
import home from "@/components/groups/home.module.css";
import { AddPeople } from "@/components/groups/wizard";
import { viewerOf } from "@/components/people/viewer";
import { currentAccount, requireAdmin } from "@/lib/access";
import { groupPicture } from "@/lib/domain/group-types";
import { invitesLeft } from "@/lib/domain/groups";
import { membersOf, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";

export async function Adding({ id, member }: { id: string; member: boolean }) {
  const { state, group, email } = await requireAdmin(id);
  const account = (await currentAccount())!;
  const addresses = new Map(state.people.map(person => [person.id, person.email?.toLowerCase()]));
  const members = membersOf(state, id);
  const missing = members.filter(person => !addresses.get(person.id));
  const workouts = missing.length ? workoutsIn(state, id) : [];
  const Header = member ? PhoneHeader : HomeHeader;
  return <main className={home.home}>
    <Header viewer={await viewerOf(account)} />
    <AddPeople id={id} member={member} name={group.name} photo={groupPicture(group)} left={invitesLeft(state, email)}
      people={[...members.map(person => ({ email: addresses.get(person.id) ?? null })),
        ...(group.invitations ?? []).map(({ email }) => ({ email, invitation: true }))]}
      missing={missing.map(({ id, name, photo }) => ({ id, name, photo, count: countFor(workouts, id) }))} />
  </main>;
}
