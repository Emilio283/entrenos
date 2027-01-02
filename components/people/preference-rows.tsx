"use client";

import { useText } from "@/components/language";
import type { Language, Theme } from "@/lib/domain/types";
import type { usePreferences } from "./use-preferences";
import s from "./account.module.css";

export function PreferenceRows({ language, theme, busy, save }: {
  language: Language | null; theme: Theme | null;
} & Pick<ReturnType<typeof usePreferences>, "busy" | "save">) {
  const { t } = useText();
  return <>
    <label className={s.row}>{t.gallery.language}
      <select disabled={busy} value={language ?? ""} onChange={e =>
        save({ language: e.target.value as Language || null }, { language })}>
        <option value="">{t.person.device}</option>
        <option lang="es" value="es">{t.gallery.spanish}</option>
        <option lang="en" value="en">{t.gallery.english}</option>
      </select>
    </label>
    <label className={s.row}>{t.gallery.theme}
      <select disabled={busy} value={theme ?? ""} onChange={e =>
        save({ theme: e.target.value as Theme || null }, { theme })}>
        <option value="">{t.person.device}</option>
        <option value="light">{t.gallery.light}</option>
        <option value="dark">{t.gallery.dark}</option>
      </select>
    </label>
  </>;
}
