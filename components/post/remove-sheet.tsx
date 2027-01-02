import { useLayoutEffect, useRef } from "react";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import styles from "./post-menu.module.css";

type Props = {
  mine: boolean;
  busy: boolean;
  failed: boolean;
  refusal?: string;
  onClose: () => void;
  onRemove: () => void;
};

export function RemoveSheet({ mine, busy, failed, refusal, onClose, onRemove }: Props) {
  const { t } = useText();
  const cancel = useRef<HTMLButtonElement>(null);
  const title = mine ? t.post.confirm : t.post.leave;
  useLayoutEffect(() => { cancel.current?.focus(); }, []);

  return (
    <Sheet open kind="bottom" title={title} onClose={onClose}>
      <div className={styles.confirm} data-delete={mine}>
        <h2>{title}</h2>
        {mine && <p>{t.post.consequences}</p>}
        {failed && <p role="alert" data-draft={!!refusal || undefined}>{refusal ?? (mine ? t.camera.eraseFailed : t.saveFailed)}</p>}
        {!refusal && <Button disabled={busy} onClick={onRemove}>{mine ? t.post.deleteAll : t.retry}</Button>}
        <Button kind="quiet" autoFocus ref={cancel} disabled={busy} onClick={onClose}>{refusal ? t.close : t.post.cancel}</Button>
      </div>
    </Sheet>
  );
}
