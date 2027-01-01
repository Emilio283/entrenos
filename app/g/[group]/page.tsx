import { Welcome } from "@/components/people/welcome";
import { linkMetadata } from "@/lib/preview";
import { Camera } from "@/components/camera/screen";
import { Dashboard } from "@/components/dashboard/screen";
import { GroupHome } from "@/components/group/phone-only";
import { requireMember } from "@/lib/access";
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
  return <GroupHome
    phone={<Camera posts={posts} welcome={welcome} />}
    wide={<div className={styles.wide}><Dashboard posts={posts} welcome={welcome} /></div>}
  />;
}
