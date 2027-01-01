"use client";

import s from "./account.module.css";
import { useEffect, useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";

export function Welcome() {
  const [visible, show] = useState(true);
  const { name } = useGroup();
  const { t } = useText();
  useEffect(() => {
    const timer = setTimeout(() => show(false), 3500);
    return () => clearTimeout(timer);
  }, []);
  return visible && <output className={s.notice}>
    {t.person.welcome(name)}
  </output>;
}
