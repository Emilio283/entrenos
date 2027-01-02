"use client";

import { LogOut } from "lucide-react";
import { useText } from "../language";

export function SignOut() {
  const { t } = useText();
  return (
    <form action="/api/auth/logout" method="post">
      <button className="entry-icon" aria-label={t.logout} title={t.logout}>
        <LogOut size={22} aria-hidden />
      </button>
    </form>
  );
}
