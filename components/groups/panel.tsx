"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Settings } from "lucide-react";
import type { Theme } from "@/lib/domain/types";
import { useText } from "../language";
import { useGroup } from "../group/context";
import { Sheet } from "../ui/sheet";
import { Button } from "../ui/button";
import styles from "./groups.module.css";

type Account = {
  groups: { name: string; id: string; admin: boolean }[];
  email: string;
  creator: boolean;
  theme: Theme | null;
};

export function Panel({ close }: { close: () => void }) {
  const { t: labels, locale } = useText();
  const t = labels.groups;
  const { id } = useGroup();
  const router = useRouter();
  const [account, setAccount] = useState<Account>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/groups", { signal: controller.signal })
      .then(response => response.ok ? response.json() : Promise.reject())
      .then(setAccount)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);

  async function save(key: "theme" | "language", value: string) {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch("/api/me/preferences", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value === "auto" ? null : value }),
      });
      if (!response.ok) throw new Error();
      router.refresh();
      close();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  const many = account && account.groups.length > 1;
  return <Sheet open title={many ? t.switch : t.group} kind="panel" onClose={close}>
    {account && <div className={styles.stack}>
      {many && account.groups.map(group =>
        <Link className={styles.row} key={group.id} href={"/g/" + group.id} onClick={close}
          aria-current={group.id === id ? "page" : undefined}>
          {group.name}{group.id === id && <Check aria-hidden />}
        </Link>)}
      {account.groups.find(group => group.id === id)?.admin &&
        <Link className={styles.row} href={"/g/" + id + "/admin"} onClick={close}>
          {t.manage}<Settings aria-hidden />
        </Link>}
      {account.creator && <Link className={styles.action} href="/?groups=1" onClick={close}>{t.title}</Link>}
      <div role="group" aria-label={t.language} className={styles.options}>
        {(["es", "en"] as const).map(key => <button key={key} disabled={busy}
          aria-pressed={locale.startsWith(key)} onClick={() => save("language", key)}>{t[key]}</button>)}
      </div>
      <div role="group" aria-label={t.theme} className={styles.options}>
        {(["light", "dark", "auto"] as const).map(key => <button key={key} disabled={busy}
          aria-pressed={(account.theme ?? "auto") === key} onClick={() => save("theme", key)}>{t[key]}</button>)}
      </div>
      <p>{account.email}</p>
      <form action="/api/auth/logout" method="post"><Button type="submit" kind="quiet">{labels.logout}</Button></form>
    </div>}
    {failed && <p role="alert">{account ? t.failed : labels.failed}</p>}
  </Sheet>;
}
