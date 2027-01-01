"use client";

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
  return visible && <output style={{ position: "fixed", zIndex: 30, top: 64, left: "50%", transform: "translateX(-50%)",
    padding: "12px 20px", borderRadius: 20, background: "var(--primary-text)", color: "var(--paper)" }}>
    {t.person.welcome(name)}
  </output>;
}
