import { headers } from "next/headers";
import { Day } from "@/components/day/screen";
import { requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";

export default async function TodayPage({ params }: { params: Promise<{ group: string }> }) {
  const { state, group, me } = await requireMember((await params).group);
  const timeZone = (await headers()).get("x-vercel-ip-timezone") ?? "America/Montevideo";
  return <Day timeZone={timeZone} posts={postsIn(state, group.id, me.id)} />;
}
