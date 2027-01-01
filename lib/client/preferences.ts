import type { Language, Theme } from "@/lib/domain/types";
import { RequestError } from "./workouts";

export async function setPreferences(changes: { language?: Language; theme?: Theme | null }): Promise<void> {
  const response = await fetch("/api/me/preferences", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new RequestError(result?.error ?? "failed");
  }
}
