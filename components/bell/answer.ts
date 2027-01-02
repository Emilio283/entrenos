type Answer = { group?: string; relinked?: boolean; profile?: boolean; inactive?: boolean };

export async function answerInvitation(id: string, action: "accept" | "decline" | "defer" | "link",
  person?: string, signal?: AbortSignal): Promise<Answer> {
  const url = "/api/me/invitations";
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
    const check = await fetch(url + "?id=" + encodeURIComponent(id), { cache: "no-store", signal });
    if (!check.ok) throw error;
    const status = await check.json();
    if (action === "accept" && status.group) return { group: status.group, relinked: !!person && status.person !== person };
    if (action === "link" && status.profile) return { profile: true };
    if (action === "defer" && status.deferred) return {};
    if (status.pending !== false) throw error;
    return { inactive: action !== "decline" };
  }
}
