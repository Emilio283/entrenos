import { Management } from "@/components/groups/management";
import { requireAdmin, requireMember } from "@/lib/access";
import { pageTitle } from "@/lib/page-title";

export async function generateMetadata({ params, searchParams }: PageProps<"/g/[group]/admin">) {
  const { group } = await requireMember((await params).group);
  if ((await searchParams).view !== "people") await requireAdmin(group.id);
  return pageTitle(t => t.groups.peopleAndTypes, group.name);
}

export default async function AdminPage({ params, searchParams }: PageProps<"/g/[group]/admin">) {
  const query = await searchParams;
  return <Management edit={typeof query.edit === "string" ? query.edit : undefined} leave={query.leave === "1"} id={(await params).group} view={query.view === "people"} />;
}
