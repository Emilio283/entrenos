import { Adding } from "@/components/groups/adding";

export default async function AddPeoplePage({ params }: PageProps<"/g/[group]/agregar">) {
  return <Adding id={(await params).group} member />;
}
