"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { isDesktop } from "../group/phone-only";
import { useText } from "../language";
import { Button } from "./button";
import { Empty } from "./feedback";
import field from "./field.module.css";
import s from "./list.module.css";

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function matches(names: (string | undefined)[], query: string, selected?: boolean[]) {
  const term = normalize(query);
  return names.flatMap((name, i) => (!selected || selected[i]) && (name === undefined || normalize(name).includes(term)) ? [i] : []);
}

export function Search({ id, query, search }: {
  id: string; query: string; search: (text: string) => void;
}) {
  const { t } = useText();
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    function align() {
      if (input.current === document.activeElement && !isDesktop()) input.current?.scrollIntoView({ block: "start" });
    }
    viewport.addEventListener("resize", align);
    return () => viewport.removeEventListener("resize", align);
  }, []);
  return <div className={field.row}>
    <input ref={input} className={field.field} type="search" placeholder={t.ui.search} aria-label={t.ui.search}
      onFocus={event => { if (!isDesktop()) event.currentTarget.scrollIntoView({ block: "start" }); }}
      aria-controls={id} value={query} onChange={event => search(event.target.value)}
      onKeyDown={event => {
        if (event.key === "Enter") event.preventDefault();
        if (event.key === "Escape" && query) {
          event.preventDefault();
          event.stopPropagation();
          search("");
        }
      }} />
  </div>;
}

export function List({ names, children, selected, preview = 4, className, page, expanded = false }: {
  names: (string | undefined)[];
  children: ReactNode[];
  selected?: boolean[];
  preview?: number;
  className?: string;
  page?: boolean;
  expanded?: boolean;
}) {
  const { t } = useText();
  const id = useId();
  const [open, show] = useState(expanded);
  const [query, search] = useState("");
  const [allView, setAllView] = useState<{ query: string; top: number }>();
  const count = selected?.filter(Boolean).length;
  const Chevron = allView ? ChevronLeft : ChevronRight;
  const scroll = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const long = names.length > preview;
  useLayoutEffect(() => {
    if (open && scroll.current) scroll.current.scrollTop = position.current;
  }, [open, long, allView]);
  const rows = (content: ReactNode) => className ? <div className={className}>{content}</div> : content;
  if (!long) return rows(children);
  const found = open ? matches(names, query, allView && selected) : [];
  return <div className={s.list}>
    {open && <Search id={id} query={query} search={value => {
      if (scroll.current) scroll.current.scrollTop = 0;
      search(value);
    }} />}
    <div id={id} className={open && !page ? s.scroll : undefined} ref={scroll}>
      {open && !found.length ? <Empty>{t.ui.none}</Empty> :
        rows(open ? found.map(i => children[i]) : children.slice(0, preview))}
    </div>
    <div className={s.actions}>
      {count !== undefined && (open ? <Button className={s.selection} kind="quiet" aria-controls={id}
        disabled={!allView && !count} onClick={() => {
          setAllView(allView ? undefined : { query, top: scroll.current?.scrollTop ?? 0 });
          position.current = allView?.top ?? 0;
          search(allView?.query ?? "");
        }}>
        {allView ? t.ui.viewAll : t.ui.viewSelected} · {allView ? names.length : count}
        <Chevron size={16} strokeWidth={1.75} aria-hidden />
      </Button> : <small aria-live="polite">{t.ui.selectedCount(count)}</small>)}
      {!expanded && <Button kind={open ? "primary" : "quiet"} aria-controls={id} aria-expanded={open} onClick={() => {
        if (open) position.current = scroll.current?.scrollTop ?? 0;
        show(!open);
      }}>{open ? t.camera.done : t.ui.all(names.length)}</Button>}
    </div>
  </div>;
}
