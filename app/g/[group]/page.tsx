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
  const posts = postsIn(state, group.id, me.id);
  return (
    <>
      {(await searchParams).welcome === "1" && <Welcome />}
      <GroupHome
        phone={<Camera posts={posts} />}
        wide={<div className={styles.wide}><Dashboard posts={posts} /></div>}
      />
    </>
  );
}
