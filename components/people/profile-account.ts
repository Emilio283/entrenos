import type { Person } from "@/lib/domain/types";

export function profileAccount(person: string, viewer?: Pick<Person, "id" | "email" | "theme">) {
  if (viewer?.id !== person || !viewer.email) return;
  return { email: viewer.email, theme: viewer.theme };
}

export function finishField(event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>, clearError: () => void) {
  if (event.nativeEvent.isComposing || !["Enter", "Escape"].includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "Escape") {
    event.currentTarget.value = event.currentTarget.defaultValue;
    if (event.currentTarget.required) clearError();
  }
  event.currentTarget.blur();
}
