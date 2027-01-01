"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useText } from "@/components/language";
import { setPreferences } from "@/lib/client/preferences";
import type { Theme } from "@/lib/domain/types";
import s from "./account.module.css";

export function Account({ email, theme }: { email: string; theme: Theme | null }) {
  const { t, locale } = useText();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [failed, fail] = useState(false);

  function save(changes: Parameters<typeof setPreferences>[0]) {
    fail(false);
    start(async () => {
      try {
        await setPreferences(changes);
        router.refresh();
      } catch {
        fail(true);
      }
    });
  }

  return <section className={s.account}>
    <h2>{t.gallery.account}</h2>
    <label>
      {t.gallery.language}
      <select disabled={busy} value={locale.slice(0,2)}
        onChange={e => save({ language: e.target.value === "es" ? "es" : "en" })}>
        <option lang="es" value="es">{t.gallery.spanish}</option>
        <option lang="en" value="en">{t.gallery.english}</option>
      </select>
    </label>
    <label>
      {t.gallery.theme}
      <select disabled={busy} value={theme ?? ""} onChange={e => {
        const value = e.target.value;
        save({ theme: value === "light" || value === "dark" ? value : null });
      }}>
        <option value="">{t.gallery.system}</option>
        <option value="light">{t.gallery.light}</option>
        <option value="dark">{t.gallery.dark}</option>
      </select>
    </label>
    {failed && <p role="alert">{t.saveFailed}</p>}
    <footer>
      <span>{email}</span>
      <form action="/api/auth/logout" method="post">
        <Button kind="quiet" type="submit">
          <LogOut aria-hidden size={22} strokeWidth={1.75} />{t.logout}
        </Button>
      </form>
    </footer>
  </section>;
}
