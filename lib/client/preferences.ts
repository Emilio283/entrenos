import type { Language, Theme } from "@/lib/domain/types";
import { RequestError } from "./workouts";

export async function setPreferences(changes: { name?: string; group?: string; muted?: boolean; line?: string; undo?: string; language?: Language | null; theme?: Theme | null }): Promise<void> {
  const response = await fetch("/api/me/preferences", {
    method: "PATCH",
    keepalive: changes.name !== undefined || changes.line !== undefined,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new RequestError(result?.error ?? "failed");
  }
}
