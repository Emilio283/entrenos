export function pageFetch(send: typeof fetch, account: string, stale: (probe: boolean) => boolean): typeof fetch {
  return async (input, init) => {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), location.href);
    if (!account || url.origin !== location.origin || url.pathname.startsWith("/api/auth/")) return send(input, init);
    const headers = new Headers(init?.headers ?? request?.headers);
    if (!url.pathname.startsWith("/api/") && !url.pathname.endsWith("/hoy/attach") && !headers.has("Next-Action")) {
      return send(input, init);
    }
    headers.set("X-Page-Account", account);
    const response = await send(input, { ...init, headers });
    if (response.status === 401 && stale(init?.cache === "no-store") &&
        (init?.method ?? request?.method ?? "GET") === "GET") throw new Error("signed_out");
    return response;
  };
}
