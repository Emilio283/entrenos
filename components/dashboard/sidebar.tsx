"use client";

import Link from "next/link";
import { Layers, Plus, RotateCw, Settings } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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

// A group change replaces the dynamic layout. Carry only navigation coordinates
// across that boundary, never the outgoing page or its contents.
let previousPath = "";
let previousIndex: number | undefined;
let sequence = 0;

function entryIndex(): number | undefined {
  const browser = window as Window & { navigation?: { currentEntry?: { index: number } } };
  return browser.navigation?.currentEntry?.index ?? history.state?.placeIndex;
}
let previousMark: number | undefined;

export function travelDirection(from: string, to: string, fromIndex: number | undefined, toIndex: number) {
  if (!from || from === to) return 0;
  if (fromIndex !== undefined && fromIndex !== toIndex) return toIndex < fromIndex ? -1 : 1;
  return from.startsWith(to + "/") && /^\/g\/[^/]+$/.test(to) ? -1 : 1;
}

function usePageMotion(route: string) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const page = content.current!;
    const path = location.pathname;
    const current = entryIndex();
    const index = current ?? ++sequence;
    if (current === undefined) history.replaceState({ ...history.state, placeIndex: index }, "");
    sequence = Math.max(sequence, index);
    const direction = travelDirection(previousPath, path, previousIndex, index);
    previousPath = path;
    previousIndex = index;
    if (direction) {
      page.style.setProperty("--step", direction * 18 + "px");
      page.dataset.arrival = page.dataset.arrival === "a" ? "b" : "a";
    }
  }, [route]);
  return content;
}

export function GroupShell({ children, initial }: { children: ReactNode; initial?: Groups }) {
  const { me, id } = useGroup();
  const segments = useSelectedLayoutSegments();
  const wide = useDesktop();
  const content = usePageMotion([id, ...segments].join("/"));
  return <div className={layout.shell}>
    {wide && <Sidebar key={me.id + ":" + id} initial={initial} place={currentPlace(segments, me.id)} />}
    <div ref={content} className={layout.content + " " + s.content}>{children}</div>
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
          : <Link data-press="" key={group.id} title={group.name} className={s.row}
              aria-current={group.id === id && place === "people" ? "page" : undefined}
              href={"/g/" + encodeURIComponent(group.id)} prefetch={false}>{content}</Link>;
      })}
    </div>
    {more && <Button kind="quiet" className={s.row} aria-expanded={expanded} onClick={() => expand(!expanded)}>
      {expanded ? t.dashboard.collapse : t.dashboard.all(menu.groups.length)}
    </Button>}
    {menu.creator && <Link data-press="" className={s.row} href={"/g/" + encodeURIComponent(id) + "/nuevo"}
      aria-current={place === "create" ? "page" : undefined}>
      <Plus size={22} strokeWidth={1.75} aria-hidden />{t.dashboard.create}
    </Link>}
  </>;
}

type Edges = Pick<DOMRect, "top" | "bottom">;

export function positionMark(mark: Pick<HTMLElement, "hidden" | "style">, y: number,
  row: Edges, bounds: Edges | null, scrolling: boolean) {
  const top = bounds ? Math.max(0, bounds.top - row.top) : 0;
  const bottom = bounds ? Math.max(0, row.bottom - bounds.bottom) : 0;
  mark.style.transition = scrolling ? "none" : "";
  mark.style.clipPath = top || bottom ? "inset(" + top + "px 0 " + bottom + "px)" : "";
  mark.style.setProperty("--position", y + "px");
  mark.hidden = false;
}

export function Sidebar({ place = "home", initial }: { place?: Place; initial?: Groups }) {
  const router = useRouter();
  const { id, me, name } = useGroup();
  const { t } = useText();
  const { menu, retry } = useGroupMenu();
  const [open, setOpen] = useState(false);
  const notifying = useBellOpen();
  const active = notifying ? "bell" : place === "other" ? "people" : place;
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

  const bar = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const marker = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const mark = marker.current!;
    if (previousMark === undefined) return;
    // Activity restores an already styled element. Commit the last visible
    // position before enabling the transition to the newly measured row.
    mark.style.transition = "none";
    mark.style.setProperty("--position", previousMark + "px");
    mark.hidden = false;
    void mark.offsetHeight;
  }, []);
  useLayoutEffect(() => {
    const node = bar.current!;
    const mark = marker.current!;
    const list = node.querySelector<HTMLElement>("." + s.list);
    function align(scrolling = false) {
      const row = Array.from(node.querySelectorAll<HTMLElement>(
        '[data-group-active], [aria-current="page"], button[aria-haspopup="dialog"][aria-expanded="true"]'
      )).find(item => item.offsetHeight && !item.closest("dialog") && (!open || item === trigger.current));
      if (!row) {
        mark.hidden = true;
        return;
      }
      const rect = row.getBoundingClientRect();
      const bounds = list?.contains(row) ? list.getBoundingClientRect() : null;
      if (bounds && (rect.bottom <= bounds.top || rect.top >= bounds.bottom)) {
        mark.hidden = true;
        return;
      }
      const y = rect.top - node.getBoundingClientRect().top + node.scrollTop;
      positionMark(mark, y, rect, bounds, scrolling);
      previousMark = y;
    }
    align();
    const observer = new ResizeObserver(() => align());
    observer.observe(node);
    node.querySelectorAll("small, ." + s.list).forEach(el => observer.observe(el));
    const changes = new MutationObserver(() => align());
    if (list) changes.observe(list, { childList: true });
    const follow = () => align(true);
    list?.addEventListener("scroll", follow);
    return () => {
      list?.removeEventListener("scroll", follow);
      observer.disconnect();
      changes.disconnect();
    };
  }, [active, menu, limit, open]);

  return <nav ref={bar} className={s.bar}>
    <i ref={marker} aria-hidden className={s.mark} hidden />
    <Link data-press="" href={home} className={s.brand} aria-label="Entrenos"><Logo size={26} /><span>Entrenos</span></Link>
    <div className={s.full}>
      <GroupList menu={menu ?? initial ?? { creator: false, groups: [{ id, name }] }} place={active} limit={limit} />
    </div>
    {menu === null ? <IconButton className={s.compact} icon={RotateCw} label={t.retry} onClick={retry} /> :
      <IconButton ref={trigger} className={s.compact} icon={Layers}
        data-group-active={!open && ["home", "people", "create"].includes(active) ? "page" : undefined} label={t.post.groups} disabled={!menu} aria-haspopup="dialog"
        aria-expanded={open} onClick={event => { event.currentTarget.focus(); setOpen(true); }} />}
    {menu && <Panel open={open} anchor={trigger} menu={menu} close={close} create={() => {
      closeForLink(close);
      router.replace(home + "/nuevo");
    }} />}
    <hr />
    <Bell label className={s.row} />
    <Link data-press="" href={home + "/ajustes"} className={s.row} aria-label={t.person.settings}
      aria-current={active === "settings" ? "page" : undefined}>
      <Settings size={22} strokeWidth={1.75} aria-hidden /><span>{t.person.settings}</span>
    </Link>
    <div className={s.account}>
      <Link data-press="" href={profile} className={s.row} aria-label={me.name} title={me.name}
        aria-current={active === "profile" ? "page" : undefined}>
        <Avatar person={me} size={30} /><span>{me.name}</span>
      </Link>
    </div>
  </nav>;
}

function groupLimit() {
  return typeof window === "undefined" ? 12 : Math.max(1, Math.min(12, Math.floor((window.innerHeight - 365) / 46)));
}
