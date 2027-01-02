"use client";

import Link from "next/link";
import { Layers, Plus, RotateCw, Settings } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "../avatar";
import { Bell, useBellOpen } from "../bell/bell";
import { useGroup } from "../group/context";
import { useGroupMenu } from "../group/header";
import { useDesktop } from "../group/phone-only";
import { useRouter, useSelectedLayoutSegments } from "next/navigation";
import layout from "./dashboard.module.css";
import { Panel } from "../groups/panel";
import { useText } from "../language";
import { Logo } from "../logo";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { closeForLink } from "../ui/track-back";
import s from "./sidebar.module.css";

type Place = "home" | "settings" | "people" | "profile" | "other" | "create";
type Groups = { creator: boolean; groups: { id: string; name: string }[] };

export function currentPlace([section, person]: string[], me: string): Place {
  switch (section) {
    case undefined: return "home";
    case "ajustes": return "settings";
    case "nuevo": return "create";
    case "personas": return person === me ? "profile" : "other";
    default: return "people";
  }
}

export function GroupShell({ children, initial }: { children: ReactNode; initial?: Groups }) {
  const { me, id } = useGroup();
  const segments = useSelectedLayoutSegments();
  const wide = useDesktop();
  return <div className={layout.shell}>
    {wide && <Sidebar key={me.id + ":" + id} initial={initial} place={currentPlace(segments, me.id)} />}
    <div className={layout.content}>{children}</div>
  </div>;
}

export function GroupList({ menu, limit, place }: {
  menu: Groups; limit: number; place: Place | "bell";
}) {
  const { id } = useGroup();
  const { t } = useText();
  const [expanded, expand] = useState(false);
  const more = menu.groups.length > limit;
  const visible = menu.groups.slice(0, more && !expanded ? Math.max(1, limit - 1) : undefined);
  const current = menu.groups.find(group => group.id === id);
  if (current && !visible.includes(current)) visible[visible.length - 1] = current;

  return <>
    <small>{t.post.groups}</small>
    <div className={s.list}>
      {visible.map(group => {
        const content = <>
          <Avatar person={{ name: group.name, photo: null }} size={24} />
          <span>{group.name}</span>
        </>;
        return group.id === id && place === "home"
          ? <div key={id} title={group.name} className={s.row} aria-current="page">{content}</div>
          : <Link key={group.id} title={group.name} className={s.row}
              aria-current={group.id === id && place === "people" ? "page" : undefined}
              href={"/g/" + encodeURIComponent(group.id)} prefetch={false}>{content}</Link>;
      })}
    </div>
    {more && <Button kind="quiet" className={s.row} aria-expanded={expanded} onClick={() => expand(!expanded)}>
      {expanded ? t.dashboard.collapse : t.dashboard.all(menu.groups.length)}
    </Button>}
    {menu.creator && <Link className={s.row} href={"/g/" + encodeURIComponent(id) + "/nuevo"}
      aria-current={place === "create" ? "page" : undefined}>
      <Plus size={22} strokeWidth={1.75} aria-hidden />{t.dashboard.create}
    </Link>}
  </>;
}

export function Sidebar({ place = "home", initial }: { place?: Place; initial?: Groups }) {
  const router = useRouter();
  const { id, me, name } = useGroup();
  const { t } = useText();
  const { menu, retry } = useGroupMenu();
  const [open, setOpen] = useState(false);
  const notifying = useBellOpen();
  const active = notifying ? "bell" : place;
  const [limit, setLimit] = useState(groupLimit);
  const home = "/g/" + encodeURIComponent(id);
  const profile = home + "/personas/" + encodeURIComponent(me.id);
  const close = () => setOpen(false);

  useEffect(() => {
    function measure() {
      setLimit(groupLimit());
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  return <nav className={s.bar}>
    <Link href={home} className={s.brand} aria-label="Entrenos"><Logo size={26} /><span>Entrenos</span></Link>
    <div className={s.full}>
      <GroupList menu={menu ?? initial ?? { creator: false, groups: [{ id, name }] }} place={active} limit={limit} />
    </div>
    {menu === null ? <IconButton className={s.compact} icon={RotateCw} label={t.retry} onClick={retry} /> :
      <IconButton className={s.compact} icon={Layers} label={t.post.groups} disabled={!menu} aria-haspopup="dialog"
        aria-expanded={open} onClick={event => { event.currentTarget.focus(); setOpen(true); }} />}
    {menu && open && <Panel menu={menu} close={close} create={() => {
      closeForLink(close);
      router.replace(home + "/nuevo");
    }} />}
    <hr />
    <Bell label className={s.row} />
    <Link href={home + "/ajustes"} className={s.row} aria-label={t.person.settings}
      aria-current={active === "settings" ? "page" : undefined}>
      <Settings size={22} strokeWidth={1.75} aria-hidden /><span>{t.person.settings}</span>
    </Link>
    <div className={s.account}>
      <Link href={profile} className={s.row} aria-label={me.name} title={me.name}
        aria-current={active === "profile" ? "page" : undefined}>
        <Avatar person={me} size={30} /><span>{me.name}</span>
      </Link>
    </div>
  </nav>;
}

function groupLimit() {
  return typeof window === "undefined" ? 12 : Math.max(1, Math.min(12, Math.floor((window.innerHeight - 365) / 46)));
}
