import { Day } from "@/components/day/screen";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import { pageTitle } from "@/lib/page-title";

export async function generateMetadata({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await requireMember((await params).group);
  return pageTitle(t => t.day.title, group.name);
}

export default async function ActivityPage({ params }: { params: Promise<{ group: string }> }) {
  const { state, group, me } = await requireMember((await params).group);
  return <Day posts={postsIn(state, group.id, me.id)} />;
}
