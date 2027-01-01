import { savePreferences } from "@/lib/domain/groups";
import { write } from "../../groups/[group]/people/write";

export function PATCH(request: Request) {
  return write(request, savePreferences);
}
