import { Management } from "@/components/groups/management";
import { Destination } from "@/components/dashboard/sidebar";

export default async function AdminPage({ params, searchParams }: PageProps<"/g/[group]/admin">) {
  const query = await searchParams;
  return <Destination place="people">
    <Management leave={query.leave === "1"} id={(await params).group} view={query.view === "people"} />
  </Destination>;
}
