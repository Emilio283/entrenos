"use client";

import s from "./account.module.css";
import { useEffect, useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";

export function Welcome({ by }: { by?: string }) {
  const [visible, show] = useState(true);
  const { name } = useGroup();
  const { t } = useText();
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.delete("welcome");
    window.history.replaceState(window.history.state, "", url);
    const timer = setTimeout(() => show(false), 3500);
    return () => clearTimeout(timer);
  }, []);
  return visible && <output className={s.notice}>
    {by ? t.groups.added(by.split(" ")[0], name) : t.person.welcome(name)}
  </output>;
}
