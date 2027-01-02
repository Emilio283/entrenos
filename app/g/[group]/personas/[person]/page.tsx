import { ProfileGroups, ProfileSettings } from "@/components/people/profile-groups";
import { countFor } from "@/lib/domain/workouts";
import { today } from "@/lib/today";
import { notFound } from "next/navigation";
import { Account } from "@/components/people/account";
import { profileAccount } from "@/components/people/profile-account";
import { Screen } from "@/components/gallery/screen";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import { membersOf, sharedGroups, workoutsIn } from "@/lib/domain/visibility";
import { pageTitle } from "@/lib/page-title";

type Props = { params: Promise<{ group: string; person: string }> };

async function profile(params: Props["params"]) {
  const { group, person } = await params;
  const { state, me, group: current } = await requireMember(group);
  const member = membersOf(state, group).find(m => m.id === person);
  if (!member) notFound();
  return { group, person, state, me, member, groupName: current.name };
}

export async function generateMetadata({ params }: Props) {
  const { member, groupName } = await profile(params);
  return pageTitle(() => member.name, groupName);
}

export default async function ProfilePage({ params }: Props) {
  const { group, person, state, me, member } = await profile(params);
  const viewer = state.people.find(p => p.id === me.id)!;
  const account = profileAccount(person, viewer);
  const shared = sharedGroups(state, viewer.email!, person);
  const year = (await today()).slice(0, 4);
  const groups = shared.map(g => ({
    ...g,
    faces: membersOf(state, g.id).filter(m => m.id !== person).slice(0, 2),
    count: countFor(workoutsIn(state, g.id).filter(w => w.date.startsWith(year)), person),
  }));
  // Only shared groups count: the empty text must not reveal workouts in a group the viewer cannot see.
  const trained = shared.some(g => countFor(workoutsIn(state, g.id), person) > 0);
  return <ProfileSettings key={group + "/" + person}>
    <Screen posts={postsIn(state, group, me.id)} member={member} trained={trained} title={<ProfileGroups person={person} groups={groups} />}>
      {account && <Account {...account} originalName={viewer.name} language={viewer.language} />}
    </Screen>
  </ProfileSettings>;
}
