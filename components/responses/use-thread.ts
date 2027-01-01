import { useEffect, useRef, useState } from "react";
import { useGroup } from "@/components/group/context";
import type { Summary } from "@/lib/domain/responses";

export function useThread(post: string, full: boolean) {
  const { id, me } = useGroup();
  const key = JSON.stringify([id, me.id, post]);
  const url = `/api/groups/${encodeURIComponent(id)}/workouts/${encodeURIComponent(post)}/`;
  const [data, setData] = useState<Summary>();
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const version = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function refresh() {
      window.clearTimeout(timer);
      const current = ++version.current;
      try {
        const result = await fetch(url + "comments", { signal: controller.signal });
        if (!result.ok) throw new Error();
        const summary = await result.json();
        if (current === version.current) {
          setData(summary);
          if (full && !summary.comments) timer = window.setTimeout(refresh, 3000);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted && current === version.current) {
          setData(undefined);
          setFailed(true);
        }
      }
    }
    function receive(event: Event) {
      const change = (event as CustomEvent).detail;
      if (change.key === key) {
        version.current++;
        setData(change.summary);
        setFailed(false);
      }
    }
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("responses", receive);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("responses", receive);
    };
  }, [key, url, full]);

  async function write(method: string, body: object) {
    setPending(true);
    try {
      const result = await fetch(url + (method === "PUT" ? "reaction" : "comments"), {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      if (!result.ok) throw new Error();
      const summary = await result.json();
      window.dispatchEvent(new CustomEvent("responses", { detail: { key, summary } }));
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setPending(false);
    }
  }
  return { data, failed, pending, write, key };
}
