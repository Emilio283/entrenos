"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, useInvitations } from "../bell/bell";
import { HeaderVariants } from "../group/phone-only";
import { useText } from "../language";
import { Logo } from "../logo";
import { AccountMenu, type Viewer } from "../people/account-menu";
import styles from "./home.module.css";

export function HomeHeader({ viewer, leave, camera, phone }: { phone?: boolean; viewer: Viewer; leave?: () => void; camera?: string }) {
  const { t } = useText();
  const inbox = useInvitations();
  const [menu, showMenu] = useState(false);
  return <header className={phone ? styles.phone : undefined}>
    <Link href={camera ? "/g/" + encodeURIComponent(camera) : "/?groups=1"} aria-label={t.brand} className={styles.brand} onNavigate={event => {
      if (!leave) return;
      event.preventDefault();
      leave();
    }}><Logo size={28} /></Link>
    {inbox && <Bell />}
    <AccountMenu viewer={viewer} open={menu} show={showMenu} />
  </header>;
}

export function PhoneHeader({ viewer }: { viewer: Viewer }) {
  return <HeaderVariants phone={<HomeHeader viewer={viewer} phone />} />;
}
