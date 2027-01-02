import { EscapePage } from "@/components/ui/leave";
import { notFound } from "next/navigation";
import { Account } from "@/components/people/account";
import { ProfileSettings } from "@/components/people/profile-groups";
import { profileAccount } from "@/components/people/profile-account";
import { requireMember } from "@/lib/access";
import { pageTitle } from "@/lib/page-title";

export function generateMetadata() {
  return pageTitle(t => t.person.settings);
}

export default async function SettingsPage({ params }: PageProps<"/g/[group]/ajustes">) {
  const { group } = await params;
  const { state, me } = await requireMember(group);
  const viewer = state.people.find(person => person.id === me.id);
  const account = profileAccount(me.id, viewer);
  if (!viewer || !account) notFound();
  return <ProfileSettings key={group}>
    <EscapePage>
      <Account page {...account} originalName={viewer.name} language={viewer.language} />
    </EscapePage>
  </ProfileSettings>;
}
