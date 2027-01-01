import { notFound } from "next/navigation";
import { Destination } from "@/components/dashboard/sidebar";
import { Account } from "@/components/people/account";
import { ProfileSettings } from "@/components/people/profile-groups";
import { profileAccount } from "@/components/people/profile-account";
import { requireMember } from "@/lib/access";

export default async function SettingsPage({ params }: PageProps<"/g/[group]/ajustes">) {
  const { group } = await params;
  const { state, me } = await requireMember(group);
  const viewer = state.people.find(person => person.id === me.id);
  const account = profileAccount(me.id, viewer);
  if (!viewer || !account) notFound();
  return <Destination place="settings">
    <ProfileSettings key={group}>
      <Account page {...account} originalName={viewer.name} language={viewer.language}
        line={viewer.messages[group]?.line ?? ""} muted={!!viewer.muted?.includes(group)} />
    </ProfileSettings>
  </Destination>;
}
