import { useEffect, useEffectEvent, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { workoutTime } from "./dates";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useGroup, watchDay } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { reducedMotion } from "@/components/ui/motion";
import { addDays, selectedDay } from "@/lib/data";
import styles from "./day.module.css";

export function FreshDot() {
  const { t } = useText();
  return <span className={styles.dot}><span className="sr-only">{t.day.fresh} </span></span>;
}

const subscribe = () => () => {};
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function useDates(timeZone?: string) {
  const { today, timeZone: groupZone } = useGroup();
  const { t, locale } = useText();
  const zone = useSyncExternalStore(subscribe, browserZone, () => timeZone ?? groupZone);
  const clock = workoutTime(locale, zone);
  const calendar = new Intl.DateTimeFormat("en-CA", { timeZone: zone });
  const localClock = groupZone && zone !== groupZone;
  const localToday = useSyncExternalStore(localClock ? watchDay : subscribe,
    () => localClock ? calendar.format(Date.now()) : today, () => today);
  const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  return {
    time: (at: string) => clock.format(new Date(at)),
    stamp(at: string) {
      const day = at.length === 10 ? at : calendar.format(new Date(at));
      return day === localToday ? t.today : day === addDays(localToday, -1) ? t.yesterday
        : short.format(new Date(day));
    },
  };
}

function lastDay(today: string, latest?: string) {
  return latest && latest > today ? latest : today;
}

export function feedDay(value: string | null, today: string, latest?: string) {
  return selectedDay(value, lastDay(today, latest)) === value ? value : today;
}

export function dayStep(date: string, step: number, today: string, latest?: string) {
  const next = addDays(date, step);
  return next < "2026-01-01" || next > lastDay(today, latest) ? date : next;
}

export function swipeAxis(x: number, y: number) {
  if (Math.max(Math.abs(x), Math.abs(y)) < 9) return;
  return Math.abs(y) * 1.25 > Math.abs(x) ? "y" : "x";
}

export function swipeOffset(x: number, blocked: boolean, reduce = false) {
  if (reduce) return;
  return blocked ? x * .16 : x;
}

export function swipeStep(x: number, width: number) {
  return Math.abs(x) > Math.min(96, width * .27) ? -Math.sign(x) : 0;
}

type Props = { date: string; latest?: string; select: (day: string) => void; compact?: boolean };

// Taking over a touch makes the touched element lose it first; that event bubbles up to the page.
export function endsDrag(event: Pick<Event, "type" | "target">, page: EventTarget) {
  return event.type !== "lostpointercapture" || event.target === page;
}

export function DayNavigation({ date, latest, select, compact }: Props) {
  const { today, id } = useGroup();
  const { t, locale } = useText();
  const bar = useRef<HTMLDivElement>(null);
  const intended = useRef(date);
  useLayoutEffect(() => { intended.current = date; }, [date]);

  function move(step: number) {
    const next = dayStep(intended.current, step, today, latest);
    if (next === intended.current) return;
    intended.current = next;
    bar.current!.dataset.from = step < 0 ? "left" : "right";
    select(next);
  }

  const swipe = useEffectEvent(move);
  useEffect(() => {
    if (compact) return;
    const node = bar.current!;
    const page = node.parentElement!;
    const controller = new AbortController();
    const { signal } = controller;
    let drag: { id: number; x: number; y: number; dx?: number } | undefined;
    let suppress = false;
    let reduce = false;
    function start(event: PointerEvent) {
      suppress = false;
      if (event.target instanceof Element && event.target.closest("a, input, textarea, select, dialog, [role=menu], [role=group], [data-no-swipe]")) return;
      if (!event.isPrimary || event.button || event.clientX < 24 || event.clientX > innerWidth - 24 ||
        innerWidth >= 900) return;
      reduce = reducedMotion();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
    function follow(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      if (drag.dx === undefined) {
        const axis = swipeAxis(dx, event.clientY - drag.y);
        if (!axis) return;
        if (axis === "y") { drag = undefined; return; }
        page.setPointerCapture(event.pointerId);
        if (!reduce) node.dataset.drag = "";
      }
      drag.dx = dx;
      const blocked = dayStep(date, -Math.sign(dx), today, latest) === date;
      const offset = swipeOffset(dx, blocked, reduce);
      if (offset !== undefined) page.style.setProperty("--day-offset", "translateX(" + offset + "px)");
    }
    function end(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id || !endsDrag(event, page)) return;
      const dx = drag.dx;
      drag = undefined;
      if (dx === undefined) return;
      suppress = true;
      const step = swipeStep(dx, page.clientWidth);
      delete node.dataset.drag;
      page.style.removeProperty("--day-offset");
      if (event.type === "pointerup" && step) swipe(step);
    }
    function click(event: MouseEvent) {
      if (!suppress || !event.detail) return;
      event.stopPropagation();
      event.preventDefault();
      suppress = false;
    }
    page.addEventListener("pointerdown", start, { signal });
    page.addEventListener("pointermove", follow, { signal });
    page.addEventListener("pointerup", end, { signal });
    page.addEventListener("pointercancel", end, { signal });
    page.addEventListener("lostpointercapture", end, { signal });
    page.addEventListener("click", click, { capture: true, signal });
    return () => {
      controller.abort();
      page.style.removeProperty("--day-offset");
      delete node.dataset.drag;
    };
  }, [compact, today, date, latest]);
  const heading = new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "long", timeZone: "UTC",
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  }).format(new Date(date));
  const label = <>{date === today && <>{t.today} · </>}{heading}</>;
  return (
    <div ref={bar} className={styles.date}>
      <IconButton icon={ChevronLeft} label={t.day.previous} disabled={date <= "2026-01-01"}
        onClick={() => move(-1)} />
      <h2 aria-live="polite"><span key={date}>
        {compact ? <Link href={`/g/${encodeURIComponent(id)}/hoy?date=${date}`}>
          <span className="sr-only">{t.day.title} · </span>{label}
        </Link> : label}
      </span></h2>
      <IconButton icon={ChevronRight} label={t.day.next} disabled={date >= lastDay(today, latest)}
        onClick={() => move(1)} />
    </div>
  );
}
