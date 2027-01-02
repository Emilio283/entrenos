"use client";

import { List } from "@/components/ui/list";
import { ChevronDown } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "./button";
import s from "./group-chooser.module.css";

type Props = {
  groups: readonly { id: string; name: string }[];
  selected: string;
  choose: (id: string) => void;
  expanded: boolean;
  onExpand: (open: boolean) => void;
  before?: ReactNode;
};

export function needsList(count: number, needed: number, available: number) {
  return count > 3 || needed > available;
}

export function GroupChooser({ groups, selected, choose, expanded, onExpand, before }: Props) {
  const current = groups.findIndex(g => g.id === selected);
  const name = groups[current]?.name ?? groups[0]?.name;
  const listId = useId();
  const row = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const wasExpanded = useRef(false);
  const [overflow, setOverflow] = useState(false);
  const folded = groups.length > 3 || (groups.length > 1 && overflow);

  useLayoutEffect(() => {
    const node = row.current;
    if (!node) return;
    const measure = () => setOverflow(needsList(groups.length, node.scrollWidth, node.clientWidth));
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    for (const button of node.children) observer.observe(button);
    measure();
    return () => observer.disconnect();
  }, [groups]);

  useLayoutEffect(() => {
    if (wasExpanded.current && !expanded) trigger.current?.focus({ preventScroll: true });
    wasExpanded.current = expanded;
    if (!expanded) return;
    if (!folded) onExpand(false);
    else list.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }, [expanded, folded, onExpand]);

  function pick(id: string) {
    if (expanded) onExpand(false);
    choose(id);
  }

  function navigate(event: KeyboardEvent) {
    if (groups.length < 2 || !["ArrowRight", "ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    const next = (current + groups.length + (event.key === "ArrowRight" ? 1 : -1)) % groups.length;
    pick(groups[next].id);
    if (!folded) row.current?.querySelectorAll("button")[next]?.focus({ preventScroll: true });
  }

  function keyDown(event: KeyboardEvent) {
    if (expanded && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onExpand(false);
    } else if (!(event.target instanceof HTMLInputElement)) navigate(event);
  }

  const options = groups.map(({ id, name }) => (
    <Button key={id} kind="choice" aria-pressed={id === selected} onClick={() => pick(id)}>
      {name}
    </Button>
  ));
  return <>
    <div className={s.toolbar}>
      {before}
      <div className={s.slot} onKeyDown={keyDown}>
        {groups.length === 1 && <b title={name}>{name}</b>}
        {groups.length > 1 && groups.length <= 3 &&
          <div ref={row} className={s.row} inert={folded}>{options}</div>}
        {folded && <button data-press="" ref={trigger} type="button" className={s.trigger}
          aria-controls={listId} aria-expanded={expanded} onClick={() => onExpand(!expanded)}>
          <span>{name}</span><ChevronDown size={22} strokeWidth={1.75} aria-hidden />
        </button>}
      </div>
    </div>
    {folded && expanded && <div ref={list} id={listId} className={s.list} onKeyDown={keyDown}>
      <List names={groups.map(group => group.name)} expanded>{options}</List>
    </div>}
  </>;
}
