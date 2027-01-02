"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, useInvitations } from "../bell/bell";
import { useDesktop } from "../group/phone-only";
import { useText } from "../language";
import { Logo } from "../logo";
import { AccountMenu, type Viewer } from "../people/account-menu";
import styles from "./home.module.css";

export function HomeHeader({ viewer, leave, camera }: { viewer: Viewer; leave?: () => void; camera?: string }) {
  const { t } = useText();
  const desktop = useDesktop();
  const inbox = useInvitations();
  const [menu, showMenu] = useState(false);
  return <header>
    <Link href={camera ? "/g/" + encodeURIComponent(camera) : "/?groups=1"} aria-label={t.brand} className={styles.brand} onNavigate={event => {
      if (!leave) return;
      event.preventDefault();
      leave();
    }}><Logo size={desktop ? 26 : 28} />{desktop && t.brand}</Link>
    {inbox && <Bell />}
    <AccountMenu viewer={viewer} open={menu} show={showMenu} />
  </header>;
}

export function PhoneHeader({ viewer }: { viewer: Viewer }) {
  return useDesktop(true) ? null : <HomeHeader viewer={viewer} />;
}
