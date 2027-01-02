"use client";

import { Feedback } from "@/components/ui/feedback";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useRefresh } from "@/components/ui/use-refresh";
import { useText } from "@/components/language";
import { setPreferences } from "@/lib/client/preferences";
import { RequestError } from "@/lib/client/workouts";

export function EmailUndo({ id, mine, done }: { id: string; mine?: boolean; done?: () => void }) {
  const refresh = useRefresh();
  const router = useRouter();
  const { t } = useText();
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  return <>
    <button disabled={busy} onClick={async () => {
      wait(true);
      try {
        await setPreferences({ undo: id });
        if (mine) router.replace("/");
        else done?.();
        refresh();
      } catch (error) {
        const code = error instanceof RequestError ? error.code : "";
        report(code === "anotherGroup" || code === "isAdmin" ? t.person[code] :
          code === "duplicateEmail" ? t.person.taken : t.saveFailed);
        wait(false);
      }
    }}>{t.ui.undo}</button>
    {error && <Feedback>{error}</Feedback>}
  </>;
}
