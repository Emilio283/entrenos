import { createContext, useContext } from "react";
import { useText } from "../language";
import { Retry, useOffline } from "../ui/feedback";

export const LeaveNetworkError = createContext<readonly [boolean, (failed: boolean) => void] | null>(null);

export function ActivityRetry({ action, retry, server }: {
  action: "leave" | "comments"; retry: () => void; server?: boolean;
}) {
  const { t } = useText();
  const activity = useContext(LeaveNetworkError);
  const offline = useOffline();
  const comments = action === "comments";
  const error = comments ? t.responses.readFailed : t.saveFailed;
  if (!activity) return <Retry retry={retry}>{error}</Retry>;
  const [leaveFailed] = activity;
  const disconnected = offline && (comments ? !server : leaveFailed);
  const message = disconnected ? (comments && leaveFailed ? "" : t.responses.offlineLabel) : error;
  return <Retry quiet={comments} retry={retry} message={message}
    label={comments ? t.responses.loadComments : t.responses.retryLeaving} />;
}
