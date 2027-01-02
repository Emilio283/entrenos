let pending: string | undefined;

export function createdGroup(id: string) {
  pending = id;
}

export function focusCreatedGroup(id: string, link: Pick<HTMLAnchorElement, "focus"> | null) {
  if (!link || pending !== id) return;
  const frame = requestAnimationFrame(() => {
    if (pending !== id) return;
    pending = undefined;
    link.focus({ preventScroll: true });
  });
  return () => cancelAnimationFrame(frame);
}
