import { Welcome } from "@/components/people/welcome";
import { linkMetadata } from "@/lib/preview";
import { Camera } from "@/components/camera/screen";
import { Dashboard } from "@/components/dashboard/screen";
import { GroupHome } from "@/components/group/phone-only";
import { PeopleBlock } from "@/components/groups/people-block";
import { bootstrapAdmin, requireMember } from "@/lib/access";
import { administers } from "@/lib/domain/groups";
import { membersOf } from "@/lib/domain/visibility";
import { postsIn } from "@/lib/domain/posts";
import styles from "./page.module.css";

export const metadata = linkMetadata("group");

export default async function GroupPage({ params, searchParams }: PageProps<"/g/[group]">) {
  const { state, group, me } = await requireMember((await params).group);
  const accepted = group.people.find(m => m.id === me.id)?.accepted;
  const entry = group.entries?.find(e => e.id === accepted);
  const inviter = entry?.inviter ?? entry?.by;
  const by = state.people.find(p => p.id === inviter)?.name ?? group.people.find(m => m.id === inviter)?.name;
  const posts = postsIn(state, group.id, me.id);
  const welcome = (await searchParams).welcome === "1" && <Welcome by={by} />;
  const email = state.people.find(p => p.id === me.id)?.email?.toLowerCase();
  const admin = !!email && administers(state, group, email, bootstrapAdmin(group.id, email));
  const invitations = admin ? (group.invitations ?? []).map(({ id, email }) => ({ id, email })) : [];
  const people = <PeopleBlock id={group.id} name={group.name} count={membersOf(state, group.id).length} admin={admin} invitations={invitations} />;
  return <GroupHome
    phone={<Camera posts={posts} welcome={welcome} people={(!posts.length || invitations.length > 0) && people} />}
    wide={<div className={styles.wide}><Dashboard posts={posts} welcome={welcome} people={people} /></div>}
  />;
}
