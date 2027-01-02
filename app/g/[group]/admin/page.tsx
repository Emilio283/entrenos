import { Management } from "@/components/groups/management";
import { pageTitle } from "@/lib/page-title";

export async function generateMetadata({ searchParams }: PageProps<"/g/[group]/admin">) {
  const people = (await searchParams).view === "people";
  return pageTitle(t => people ? t.groups.people : t.groups.manage);
}

export default async function AdminPage({ params, searchParams }: PageProps<"/g/[group]/admin">) {
  const query = await searchParams;
  return <Management leave={query.leave === "1"} id={(await params).group} view={query.view === "people"} />;
}
