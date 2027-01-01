import type { Person } from "@/lib/domain/types";

export function profileAccount(person: string, viewer?: Pick<Person, "id" | "email" | "theme">) {
  if (viewer?.id !== person || !viewer.email) return;
  return { email: viewer.email, theme: viewer.theme };
}
