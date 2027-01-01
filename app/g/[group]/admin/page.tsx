import { Management } from "@/components/groups/management";

export default async function AdminPage({ params, searchParams }: PageProps<"/g/[group]/admin">) {
  return <Management id={(await params).group} view={(await searchParams).view === "people"} />;
}
