import { useText } from "@/components/language";
import { useRefresh } from "@/components/ui/use-refresh";
import { RequestError } from "@/lib/client/workouts";

export function refusal(error: unknown) {
  if (!(error instanceof RequestError)) return;
  switch (error.code) {
    case "unavailable": return "workoutGone";
    case "left_group": return "leftGroup";
    case "type_removed": return "typeRemoved";
    case "network":
    case "failed": return;
    default: return "saveRefused";
  }
}

export function useRefusal() {
  const refresh = useRefresh();
  const { t } = useText();
  return (error: unknown) => {
    const reason = refusal(error);
    if (!reason) return;
    if (reason !== "saveRefused") void refresh({ afterDraft: reason !== "typeRemoved" });
    return t[reason];
  };
}
