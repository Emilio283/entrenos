import { validEmail } from "@/lib/domain/groups";
import type { groups } from "@/lib/text/groups";

export type Recipient = { email: string | null; invitation?: string | boolean };

export function emailWarning(list: string[], people: Recipient[], t: typeof groups.es) {
  for (const address of list) {
    const matches = people.filter(p => p.email?.toLowerCase() === address);
    if (matches.some(p => !p.invitation)) return t.duplicate(address);
    if (matches.length) return t.alreadyInvited(address);
    if (!validEmail(address)) return t.check(address);
  }
  return "";
}
