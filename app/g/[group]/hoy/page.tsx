import { Day } from "@/components/day/screen";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";

export default async function TodayPage({ params }: { params: Promise<{ group: string }> }) {
  const { state, group, me } = await requireMember((await params).group);
  return <Day posts={postsIn(state, group.id, me.id)} />;
}
