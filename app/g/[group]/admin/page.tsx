import { Management } from "@/components/groups/management";

export default async function AdminPage({ params, searchParams }: PageProps<"/g/[group]/admin">) {
  const query = await searchParams;
  return <Management edit={typeof query.edit === "string" ? query.edit : undefined} leave={query.leave === "1"} id={(await params).group} view={query.view === "people"} />;
}
