import { Management } from "@/components/groups/management";

export default async function AdminPage({ params }: PageProps<"/g/[group]/admin">) {
  return <Management id={(await params).group} />;
}
