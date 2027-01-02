type Answer = { pending?: boolean; group?: string; relinked?: boolean; profile?: boolean; inactive?: boolean };

type Action = "accept" | "decline" | "defer" | "link";
const url = "/api/me/invitations";

export async function answerInvitation(id: string, action: Action,
  person?: string, signal?: AbortSignal): Promise<Answer> {
  try {
    const response = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({ id, action }),
    });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (action === "accept" && !result.group) throw new Error();
    return result;
  } catch (error) {
    if (signal?.aborted) throw error;
    return checkInvitation(id, action, person, signal);
  }
}

export async function checkInvitation(id: string, action: Action, person?: string, signal?: AbortSignal): Promise<Answer> {
  const check = await fetch(url + "?id=" + encodeURIComponent(id), { cache: "no-store", signal });
  if (!check.ok) throw new Error();
  const status = await check.json();
  if (action === "accept" && status.group) return { group: status.group, relinked: !!person && status.person !== person };
  if (action === "link" && status.profile) return { profile: true };
  if (action === "defer" && status.deferred) return {};
  if (action === "accept" && status.pending === true) return { pending: true };
  if (status.pending !== false) throw new Error();
  return { inactive: action !== "decline" };
}
